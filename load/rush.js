// One iteration is one student: join the queue, wait for the permit, make the planned attempts, and leave.
// The plan comes from the same code as the other tests, so a seed always means the same requests.
import http from 'k6/http';
import exec from 'k6/execution';
import { sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Counter, Trend } from 'k6/metrics';

const api = `${__ENV.BASE_URL}/api/v1/runs/${__ENV.RUN}`;
const thinkingSeconds = Number(__ENV.THINKING_MS) / 1000;
const arrivalSeconds = Number(__ENV.ARRIVAL_SECONDS);

// Each student is { student, steps }. A step is a list of [section, key] that are sent at the same moment.
const students = new SharedArray('plan', () => JSON.parse(open('/plan/plan.json')));

export const options = {
  scenarios: {
    rush: {
      executor: 'constant-arrival-rate',
      rate: students.length,
      timeUnit: `${arrivalSeconds}s`,
      // A busy computer can delay the arrivals. k6 would silently leave out whoever is late at the end.
      duration: `${arrivalSeconds + 15}s`,
      preAllocatedVUs: Number(__ENV.VUS),
      // A student who has joined may finish. 3 minutes are far more than the queue should need.
      gracefulStop: '180s',
    },
  },
  systemTags: ['status', 'name', 'error_code'],
  summaryTrendStats: ['count', 'min', 'avg', 'med', 'p(95)', 'p(99)', 'max'],
};

const enrollment = new Trend('enrollment_duration', true);
const queueRequest = new Trend('queue_request_duration', true);
const queueTime = new Trend('queue_time', true);
const arrivalDelay = new Trend('arrival_delay', true);
const started = new Counter('students_started');
const finished = new Counter('students_finished');
const withoutPermit = new Counter('students_without_permit');
const waited = new Counter('students_waited');
const accepted = new Counter('accepted_enrollments');
const changedRepeats = new Counter('changed_repeats');
const queueBusy = new Counter('queue_busy');
const queueUnanswered = new Counter('queue_unanswered');
const queueErrors = new Counter('queue_errors');

// The summary has no numbers per tag, so every answer has a counter of its own.
const ANSWERS = [
  'ACCEPTED', 'SECTION_FULL', 'COURSE_ALREADY_TAKEN', 'SCHEDULE_CONFLICT', 'CREDIT_LIMIT_EXCEEDED',
  'KEY_REUSED', 'INVALID_REQUEST', 'TERM_CLOSED', 'PERMIT_INVALID', 'NOT_FOUND', 'BUSY', 'ERROR', 'NO_RESPONSE',
];
const answers = Object.fromEntries(ANSWERS.map((name) => [name, new Counter(`answer_${name}`)]));

const json = { 'Content-Type': 'application/json' };

export default function () {
  const arrival = exec.scenario.iterationInTest;
  // The executor goes on after the last student.
  if (arrival >= students.length) return;
  const plan = students[arrival];
  started.add(1);
  arrivalDelay.add(Math.max(0, now() - (arrival * arrivalSeconds * 1000) / students.length));

  const permit = enterQueue(plan.student);
  if (!permit) {
    withoutPermit.add(1);
    return;
  }
  const enrollments = new Set();
  plan.steps.forEach((step, index) => {
    if (index > 0) sleep(thinkingSeconds);
    send(step, permit, enrollments);
  });
  accepted.add(enrollments.size);
  // The report compares these lines with the table.
  if (enrollments.size > 0) console.log(`accepted ${[...enrollments].join(' ')}`);
  countQueue(http.del(`${api}/queue/${plan.student}`, null, { tags: { name: 'leave' } }));
  finished.add(1);
}

/** Milliseconds since the test started. Unlike Date.now(), it does not jump when the clock of the computer is set. */
const now = () => exec.instance.currentTestRunDuration;

/** Asks once per second. A student without a definite answer tries again after a second, too. */
function enterQueue(student) {
  const start = now();
  let joined = false;
  let hasWaited = false;
  // A test that is far too slow must end. Such students are counted, not hidden.
  while (now() - start < 170000) {
    const response = joined
      ? http.get(`${api}/queue/${student}`, { tags: { name: 'position' } })
      : http.post(`${api}/queue`, JSON.stringify({ studentId: student }), { headers: json, tags: { name: 'join' } });
    countQueue(response);
    if (response.status === 200 || response.status === 202) {
      const place = response.json();
      if (place.status === 'ADMITTED') {
        queueTime.add(now() - start);
        return place.permit;
      }
      joined = true;
      if (!hasWaited) waited.add(1);
      hasWaited = true;
    } else if (response.status === 404) {
      joined = false;
    }
    sleep(1);
  }
  return null;
}

function countQueue(response) {
  if (response.status === 0) queueUnanswered.add(1);
  else {
    queueRequest.add(response.timings.duration);
    if (response.status === 503) queueBusy.add(1);
    else if (response.status >= 500) queueErrors.add(1);
  }
}

function send(step, permit, enrollments) {
  const responses = http.batch(
    step.map(([section, key]) => ({
      method: 'POST',
      url: `${api}/enrollments`,
      body: JSON.stringify({ sectionId: section }),
      params: { headers: { ...json, 'X-Queue-Permit': permit, 'Idempotency-Key': key }, tags: { name: 'enroll' } },
    })),
  );
  const byKey = {};
  responses.forEach((response, index) => {
    const answer = nameOf(response);
    answers[answer].add(1);
    if (response.status !== 0) enrollment.add(response.timings.duration);
    if (answer === 'ACCEPTED') enrollments.add(response.json('enrollmentId'));
    // Only definite answers can be compared.
    if (response.status > 0 && response.status < 500) {
      const key = step[index][1];
      const definite = comparable(response);
      if (byKey[key] !== undefined && byKey[key] !== definite) changedRepeats.add(1);
      byKey[key] = definite;
    }
  });
}

/** PostgreSQL does not keep the order of the fields in a stored answer, so the text itself may differ. */
function comparable(response) {
  return `${response.status} ${JSON.stringify(Object.entries(response.json()).sort())}`;
}

function nameOf(response) {
  if (response.status === 0) return 'NO_RESPONSE';
  if (response.status === 201) return 'ACCEPTED';
  const code = response.headers['Content-Type']?.includes('json') ? response.json('code') : undefined;
  return code in answers ? code : 'ERROR';
}

/** Only the numbers, for the report. */
export function handleSummary(data) {
  const metrics = Object.fromEntries(Object.entries(data.metrics).map(([name, metric]) => [name, metric.values]));
  return { stdout: JSON.stringify(metrics) };
}
