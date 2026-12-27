"""Checks single rules of the safe strategy. Usage: python rules_check.py DSN (drops the public schema)."""
import sys,uuid,threading,strategies as U,psycopg
d=sys.argv[1]; U.prepare(d,False,1); c=psycopg.connect(d); a,b=uuid.uuid4(),uuid.uuid4()
def f(m,k,u):
    h=U.enroll(c,'safe',m,k,u); c.commit(); return h
def count_of(k): return c.execute("select enrolled_count from sections where id=%s",(k,)).fetchone()[0]
x=f(1,1,a); assert x["code"]=="ACCEPTED"; assert f(1,1,a)==x and count_of(1)==1; print("BR-08 ok")
assert f(1,2,a)["code"]=="KEY_REUSED"; print("BR-09 ok"); c.commit()
def g():
    with psycopg.connect(d) as e: U.cancel(e,'safe',1,x["id"])
t=[threading.Thread(target=g) for _ in range(20)];[z.start() for z in t];[z.join() for z in t]
assert count_of(1)==0; print("BR-10 ok (20 concurrent cancellations)"); c.commit()
c.execute("update terms set closes_at=clock_timestamp()"); c.commit(); assert f(2,1,b)["code"]=="TERM_CLOSED"; print("BR-06 ok")
c.execute("update terms set closes_at=now()+interval '1h'; delete from section_meetings; insert into section_meetings(section_id,day_of_week,starts_at,ends_at) values(1,1,'08:00','09:40'),(2,1,'09:40','11:20'),(3,1,'11:19','12:00')"); c.commit()
r=[f(3,k,uuid.uuid4())["code"] for k in(1,2)]; assert r==["ACCEPTED"]*2,r
c.execute("update terms set max_credits=24"); c.commit(); assert f(3,3,uuid.uuid4())["code"]=="SCHEDULE_CONFLICT"; print("BR-05 boundary ok")
