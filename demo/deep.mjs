// The second page, for technical readers: how it works, why, and what the tests measured.
import { each, repository, source } from './page.mjs';
import { race, twice } from './race.mjs';
import { replay } from './replay.mjs';

/** The background of every part, so that neighbors differ. */
const looks = { race: 'alt', twice: 'light', replay: 'alt', performance: 'light' };

/** The place of a response time on a logarithmic scale from 1 ms to 10 seconds, in percent. */
const place = (ms) => ((Math.log10(ms) / 4) * 100).toFixed(2);

const responseTimes = (t, data, format) => `
<div class="times" role="img" aria-label="${t.latency.alt}">${each(data.latency, (row, i) => `
<div class="row${data.latency[i - 1]?.engine === row.engine ? '' : ' first'} ${row.engine}"><span>${t.script[row.engine]} ${row.run}</span><div><s style="left:${place(data.latencyTarget)}%"></s><u style="left:${place(row.p50)}%;right:${(100 - place(row.max)).toFixed(2)}%"></u>${each(['p50', 'p99', 'max', 'p95'], (key) => `<i class="${key}" style="left:${place(row[key])}%"></i>`)}</div></div>`)}
<div class="axis"><span></span><div>${each([1, 10, 100, 1000, 10000], (ms) => `<span style="left:${place(ms)}%">${ms < 1000 ? `${ms} ms` : `${ms / 1000} ${t.script.short}`}</span>`)}</div></div></div>
<p class="cap">${t.latency.range} ${t.latency.dashed}</p>
<details><summary>${t.latency.table}</summary><div class="wrap" tabindex="0" role="region" aria-label="${t.latency.alt}"><table><thead><tr>${each([t.latency.run, 'p50', 'p95', 'p99', t.latency.slowest], (name) => `<th scope="col">${name}</th>`)}</tr></thead><tbody>${each(data.latency, (row) => `<tr><th scope="row">${t.script[row.engine]} ${row.run}</th>${each(['p50', 'p95', 'p99', 'max'], (key) => `<td>${format(row[key])} ms</td>`)}</tr>`)}</tbody></table></div></details>`;

const way = (t) => `<h2>${t.way.title}</h2><p class="lead">${t.way.lead}</p>
<svg id="map" class="script" role="img" aria-label="${t.way.alt}"></svg>
<div id="steps" class="script" role="group" aria-label="${t.way.title}">${each(t.way.steps, (name, i) => `<button type="button" aria-pressed="${i === 2}">${i + 1}. ${name}</button>`)}</div>
<p id="explain" class="script" aria-live="polite">${t.script.steps[2]}</p>
<noscript><ol>${each(t.script.steps, (step, i) => `<li><b>${t.way.steps[i]}.</b> ${step}</li>`)}</ol></noscript>`;

/** What the checker counted after the 6 runs, and the smaller rushes in which every student too many is a different one. */
function violations(t, data, format) {
  const { rushes } = data;
  const highest = Math.max(...data.violations.rules.map((rule) => rule.count));
  const over = (values) => format(values.filter((value) => value > 0).length);
  const fact = (name, value, all, bad) => `<div${bad ? ' class="bad"' : ''}><dt>${name}</dt><dd>${value}<small>${t.proof.of} ${format(all)}</small></dd></div>`;
  return `
<div class="again"><h3>${t.proof.rules}</h3><div class="rules">${each(data.violations.rules, ({ rule, count }) => `<div><span>${t.proof.names[rule]}</span><span class="v">${count ? `<i style="width:${((count / highest) * 84).toFixed(2)}%"></i>` : ''}<b>${format(count)}</b></span></div>`)}</div>${source(t, 'phase-7b-load')}</div>
<div class="again" id="${t.deep.rushes}"><h3>${t.proof.rushes}</h3><p class="cap">${t.proof.rushesLead}</p>
<dl class="facts">${fact(`${t.proof.naive}: ${t.proof.naiveOver}`, over(rushes.naiveOver), rushes.count, true)}${fact(`${t.proof.safe}: ${t.proof.safeOver}`, over(rushes.safeOver), rushes.count)}${fact(t.proof.fullest, format(Math.max(...rushes.naiveFullest)), data.capacity, true)}</dl>
<div class="rushes" role="img" aria-label="${t.proof.rushesAlt}">${each([[t.proof.naive, rushes.naiveOver], [t.proof.safe, rushes.safeOver]], ([name, values]) => `<div><span>${name}</span><div class="sticks">${each(values, (value) => `<i style="height:${((value / Math.max(...rushes.naiveOver)) * 100).toFixed(1)}%"></i>`)}</div></div>`)}</div>
<p class="cap"><a href="${repository}/blob/main/docs/results/phase-7b-rushes.md">${t.proof.report}</a></p></div>`;
}

/** What a unique index stops, and what it does not. */
function uniqueIndex(t, data, format) {
  const { columns, doubled, single, broken } = t.index;
  const row = (name, values) => `<tr><th scope="row">${name}</th>${each(values, (value) => `<td>${format(value)}</td>`)}</tr>`;
  const group = (name, { rules, broken: runs }) => `<tbody><tr><th colspan="4" scope="rowgroup">${name}</th></tr>${each(rules, ({ rule, counts }) => row(t.proof.names[rule], counts))}${row(broken, runs)}</tbody>`;
  return `
<div class="again"><h3>${t.index.title}</h3><p class="cap">${t.index.lead}</p>
<div class="wrap" tabindex="0" role="region" aria-label="${t.index.title}"><table class="index"><thead><tr>${each(columns, (name) => `<th scope="col">${name}</th>`)}</tr></thead>${group(doubled, data.index.doubled)}${group(single, data.index.single)}</table></div>
<p class="cap">${t.index.after}</p>${source(t, 'phase-9b-rushes')}</div>`;
}

export function deep({ text: t, data, format }) {
  const { slowest } = data;
  const parts = {
    architecture: way(t),
    race: race(t, data, format),
    twice: twice(t),
    replay: replay(t, data, format),

    decisions: `<h2>${t.deep.decisions}</h2>
<ul class="choices">${each(t.about.choices, ([name, reason]) => `<li><h3>${name}</h3><p>${reason}</p></li>`)}</ul>`,

    performance: `<h2>${t.latency.title}</h2><p class="lead">${t.latency.lead}</p>${responseTimes(t, data, format)}${source(t, 'phase-7b-load')}
<div class="fix"><div><h3>${t.found.title}</h3>${each(t.found.text, (line) => `<p>${line}</p>`)}</div>
<div><div class="bars">${each([[t.found.before, slowest.before, 'before'], [t.found.after, slowest.after, '']], ([name, value, kind]) => `<div><span>${name}</span><i class="${kind}" style="width:${((value / slowest.before) * 100).toFixed(1)}%"></i><b>${format(value / 1000, 1)} ${t.found.seconds}</b></div>`)}</div>${source(t, 'phase-5b-before', 'phase-7b-load')}</div></div>`,

    reliability: `<h2>${t.crash.title}</h2><p class="lead">${t.crash.lead}</p>
<div class="kills">${each(data.kills, ({ component, kills, lost }) => `<div><div><strong>${t.crash.names[component][0]}</strong><p>${t.crash.names[component][1]}</p></div><div class="dots" role="img" aria-label="${kills} ${t.crash.times}">${'<i></i>'.repeat(kills)}</div><span>${format(lost)} ${t.crash.lost}</span></div>`)}</div>${source(t, 'phase-4-crashes', 'phase-5a-queue')}${violations(t, data, format)}${uniqueIndex(t, data, format)}`,
  };

  return `
<div class="in opening"><h1>${t.deep.title}</h1><p class="lead">${t.deep.lead}</p>
<div class="big">${each(t.deep.big, ([value, about]) => `<div><b>${value}</b><span>${about}</span></div>`)}</div></div>
<div class="contents"><nav class="in" aria-label="${t.deep.contents}"><button type="button" id="contents-open" aria-expanded="false" aria-controls="contents-list" hidden><span>${t.deep.contents}</span></button>
<div id="contents-list">${each(t.deep.items, ([, id, name]) => `<a href="#${id}">${name}</a>`)}</div><a class="up" href="#main">${t.deep.up}</a></nav></div>${each(t.deep.items, ([part, id]) => `
<section class="${looks[part] ? `${looks[part]} ` : ''}band" id="${id}"><div class="in">${parts[part]}</div></section>`)}`;
}
