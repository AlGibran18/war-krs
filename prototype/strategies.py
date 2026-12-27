"""Prototype of the enrollment transaction strategies.

Usage:  python strategies.py DSN MODE RUNS
MODE:   naive | safe | no_student_lock (the safe strategy without the student row lock)

NEEDS A THROWAWAY DATABASE: the public schema of the DSN is DROPPED before every run.

  pip install "psycopg[binary]"
  python strategies.py "host=localhost dbname=krs_scratch user=postgres" safe 100
"""
import sys, random, uuid, threading, time, json, collections, psycopg
SCHEMA = open(__file__.rsplit('/',1)[0] + '/schema.sql').read()
STUDENTS, SECTIONS, CAPACITY, THREADS = 300, 12, 20, 32

def prepare(dsn, naive, seed):
    r = random.Random(seed)
    with psycopg.connect(dsn, autocommit=True) as c:
        c.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public"); c.execute(SCHEMA)
        if naive:  # the naive pattern has no database guards
            c.execute("ALTER TABLE sections DROP CONSTRAINT capacity_guard; DROP INDEX one_active_course")
        c.execute("INSERT INTO terms(name,opens_at,closes_at,max_credits) VALUES('G',now()-interval '1h',now()+interval '1h',8)")
        c.execute("INSERT INTO students(student_number,name) SELECT 'S'||g,'Student '||g FROM generate_series(1,%s) g", (STUDENTS,))
        c.execute("INSERT INTO courses(code,name,credits) SELECT 'C'||g,'Course '||g,4 FROM generate_series(1,8) g")
        for k in range(SECTIONS):
            c.execute("INSERT INTO sections(term_id,course_id,name,capacity) VALUES(1,%s,%s,%s)", (k%8+1, chr(65+k//8), CAPACITY))
            j = 7 + (k % 5) * 2
            c.execute("INSERT INTO section_meetings(section_id,day_of_week,starts_at,ends_at) VALUES(%s,%s,%s,%s)", (k+1, r.randint(1,2), f"{j}:00", f"{j+2}:00"))

SQL_COURSE = "SELECT 1 FROM enrollments WHERE student_id=%s AND term_id=%s AND course_id=%s AND cancelled_at IS NULL"
SQL_CREDITS = "SELECT coalesce(sum(course.credits),0) FROM enrollments p JOIN courses course ON course.id=p.course_id WHERE p.student_id=%s AND p.term_id=%s AND p.cancelled_at IS NULL"
SQL_CONFLICT = """SELECT 1 FROM enrollments p JOIN section_meetings a ON a.section_id=p.section_id
 JOIN section_meetings b ON b.section_id=%s AND b.day_of_week=a.day_of_week AND a.starts_at<b.ends_at AND b.starts_at<a.ends_at
 WHERE p.student_id=%s AND p.term_id=%s AND p.cancelled_at IS NULL LIMIT 1"""
SQL_SECTION = "SELECT k.term_id,k.course_id,m.credits,p.max_credits,clock_timestamp()>=p.opens_at AND clock_timestamp()<p.closes_at,k.capacity FROM sections k JOIN courses m ON m.id=k.course_id JOIN terms p ON p.id=k.term_id WHERE k.id=%s"
SQL_INSERT = "INSERT INTO enrollments(student_id,section_id,term_id,course_id) VALUES(%s,%s,%s,%s) RETURNING id"

def enroll(c, mode, m, k, idempotency_key):
    q = c.execute
    if mode == 'safe': q("SELECT id FROM students WHERE id=%s FOR UPDATE", (m,))
    if mode != 'naive':
        x = q("SELECT fingerprint,response FROM idempotent_requests WHERE student_id=%s AND idempotency_key=%s", (m,idempotency_key)).fetchone()
        if x: return x[1] if x[0]==f"enroll:{k}" else {"code":"KEY_REUSED"}
    term, course, credits, credit_limit, is_open, seats = q(SQL_SECTION, (k,)).fetchone()
    if not is_open: h={"code":"TERM_CLOSED"}
    elif q(SQL_COURSE,(m,term,course)).fetchone(): h={"code":"COURSE_ALREADY_TAKEN"}
    elif q(SQL_CREDITS,(m,term)).fetchone()[0]+credits>credit_limit: h={"code":"CREDIT_LIMIT_EXCEEDED"}
    elif q(SQL_CONFLICT,(k,m,term)).fetchone(): h={"code":"SCHEDULE_CONFLICT"}
    elif mode=='naive':
        n=q("SELECT count(*) FROM enrollments WHERE section_id=%s AND cancelled_at IS NULL",(k,)).fetchone()[0]
        h={"code":"SECTION_FULL"} if n>=seats else {"code":"ACCEPTED","id":q(SQL_INSERT,(m,k,term,course)).fetchone()[0]}
    elif q("UPDATE sections SET enrolled_count=enrolled_count+1 WHERE id=%s AND enrolled_count<capacity RETURNING id",(k,)).fetchone() is None: h={"code":"SECTION_FULL"}
    else: h={"code":"ACCEPTED","id":q(SQL_INSERT,(m,k,term,course)).fetchone()[0]}
    if mode!='naive': q("INSERT INTO idempotent_requests VALUES(%s,%s,%s,%s,%s)",(m,idempotency_key,f"enroll:{k}",201 if h["code"]=="ACCEPTED" else 409,json.dumps(h)))
    return h

def cancel(c, mode, m, pid):
    if mode=='safe': c.execute("SELECT id FROM students WHERE id=%s FOR UPDATE",(m,))
    x=c.execute("UPDATE enrollments SET cancelled_at=clock_timestamp() WHERE id=%s AND student_id=%s AND cancelled_at IS NULL RETURNING section_id",(pid,m)).fetchone()
    if x and mode!='naive': c.execute("UPDATE sections SET enrolled_count=enrolled_count-1 WHERE id=%s",(x[0],))

CHECKS = {
 "BR-01 capacity": "SELECT count(*) FROM (SELECT k.id FROM sections k JOIN enrollments p ON p.section_id=k.id AND p.cancelled_at IS NULL GROUP BY k.id,k.capacity HAVING count(*)>k.capacity) t",
 "BR-03 duplicate course": "SELECT count(*) FROM (SELECT 1 FROM enrollments WHERE cancelled_at IS NULL GROUP BY student_id,term_id,course_id HAVING count(*)>1) t",
 "BR-04 credits": "SELECT count(*) FROM (SELECT 1 FROM enrollments p JOIN courses m ON m.id=p.course_id JOIN terms r ON r.id=p.term_id WHERE cancelled_at IS NULL GROUP BY p.student_id,p.term_id,r.max_credits HAVING sum(m.credits)>r.max_credits) t",
 "BR-05 schedule conflict": "SELECT count(*) FROM enrollments p JOIN enrollments q ON q.student_id=p.student_id AND q.term_id=p.term_id AND q.id>p.id JOIN section_meetings a ON a.section_id=p.section_id JOIN section_meetings b ON b.section_id=q.section_id AND a.day_of_week=b.day_of_week AND a.starts_at<b.ends_at AND b.starts_at<a.ends_at WHERE p.cancelled_at IS NULL AND q.cancelled_at IS NULL",
}
SQL_COUNTER_DRIFT = "SELECT count(*) FROM sections k WHERE enrolled_count<>(SELECT count(*) FROM enrollments p WHERE p.section_id=k.id AND p.cancelled_at IS NULL)"

def rush(dsn, mode, seed, interrupt=None):
    r=random.Random(seed); tasks=[]
    for m in range(1,STUDENTS+1):
        for _ in range(4):
            k=r.choice([1,2,3]) if r.random()<.6 else r.randint(1,SECTIONS)
            u=uuid.UUID(int=r.getrandbits(128)); tasks.append((m,k,u))
            if r.random()<.25: tasks.append((m,k,u))      # repeated click, same key
    # local shuffle: requests of one student stay close, so they often overlap
    tasks=[t for _,t in sorted(enumerate(tasks), key=lambda x:x[0]+r.random()*12)]
    it=iter(tasks); g=threading.Lock(); answers=[]; latencies=[]; errors=collections.Counter()
    def worker(s):
        rr=random.Random(s); c=None
        while True:
            with g: t=next(it,None)
            if t is None: break
            try:
                if c is None: c=psycopg.connect(dsn)
                a=time.perf_counter(); h=enroll(c,mode,*t); c.commit(); latencies.append(time.perf_counter()-a)
                answers.append((t,h))
                if h["code"]=="ACCEPTED" and interrupt is None and rr.random()<.1:
                    for _ in range(2): cancel(c,mode,t[0],h["id"]); c.commit()   # cancellation is sent twice
            except psycopg.Error as e:
                errors[type(e).__name__]+=1
                try: c.rollback()
                except Exception: c=None
                if interrupt is not None and c is None: break
        if c: c.close()
    threads=[threading.Thread(target=worker,args=(seed*100+i,)) for i in range(THREADS)]
    [u.start() for u in threads]
    if interrupt: interrupt()
    [u.join() for u in threads]
    return answers,latencies,errors

def check(dsn, mode, answers):
    with psycopg.connect(dsn) as c:
        h={n:c.execute(s).fetchone()[0] for n,s in CHECKS.items()}
        if mode!='naive': h["counter drift"]=c.execute(SQL_COUNTER_DRIFT).fetchone()[0]
    term=collections.defaultdict(set)
    for (m,k,u),x in answers: term[u].add(json.dumps(x,sort_keys=True))
    h["BR-08 replay mismatch"]=sum(len(v)>1 for v in term.values())
    return h
if __name__=="__main__":
    dsn,mode,n=sys.argv[1],sys.argv[2],int(sys.argv[3]); runs_violated=collections.Counter(); totals=collections.Counter(); L=[];G=collections.Counter();N=0;clean=0;K=collections.Counter()
    for i in range(n):
        prepare(dsn,mode=='naive',i); j,l,g=rush(dsn,mode,i); h=check(dsn,mode,j)
        for a,b in h.items(): runs_violated[a]+=b>0; totals[a]+=b
        clean+=not any(h.values()); L+=l; G+=g; N+=len(j)
        for _,x in j:K[x["code"]]+=1
    L.sort(); print(mode,"runs",n,"| clean",clean,"| requests",N,"| p50/p95 ms",round(L[len(L)//2]*1e3,1),round(L[int(len(L)*.95)]*1e3,1))
    print("  runs with a violation:",dict(runs_violated)); print("  total violations:",dict(totals)); print("  errors:",dict(G),"\n  outcomes:",dict(K))
