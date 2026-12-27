"""Kills PostgreSQL (SIGKILL) during a rush, restarts it, and compares every ACCEPTED answer with the table.

Written for a disposable Linux container with a local cluster on port 5544. Do not point it at real data.
Usage: python crash_check.py DSN DATA_DIR POSTGRES_BIN_DIR ROUNDS
"""
import sys,time,random,subprocess,os,signal,strategies as U,psycopg
dsn,data,bindir,n=sys.argv[1:5]; lost=accepted=bad_rounds=0; interrupted=0
def start(): subprocess.run(["su","postgres","-c",f"{bindir}/pg_ctl -D {data} -o '-p 5544 -k /tmp -c max_connections=120' -l /tmp/pg.log -w start"],stdout=subprocess.DEVNULL,check=True)
for i in range(int(n)):
    U.prepare(dsn,False,i)
    def interrupt():
        time.sleep(random.Random(i).uniform(.15,.7)); p=int(open(data+"/postmaster.pid").readline())
        children=[int(x) for x in subprocess.run(["pgrep","-P",str(p)],capture_output=True,text=True).stdout.split()]
        for q in [p]+children:
            try: os.kill(q,signal.SIGKILL)
            except ProcessLookupError: pass
        time.sleep(1)  # without an init process, dead processes stay as zombies and the lock files must be removed
        for f in (data+"/postmaster.pid","/tmp/.s.PGSQL.5544.lock","/tmp/.s.PGSQL.5544"):
            if os.path.exists(f): os.remove(f)
    j,_,g=U.rush(dsn,'safe',i,interrupt); time.sleep(.5); start()
    ok={h["id"] for _,h in j if h["code"]=="ACCEPTED"}; accepted+=len(ok); interrupted+=bool(g)
    with psycopg.connect(dsn) as c: stored={r[0] for r in c.execute("SELECT id FROM enrollments WHERE cancelled_at IS NULL")}
    lost+=len(ok-stored); bad_rounds+=any(U.check(dsn,'safe',j).values())
    # after recovery, resend every request with the same key
    j2,_,g2=U.rush(dsn,'safe',i,lambda:None); bad_rounds+=any(U.check(dsn,'safe',j+j2).values()); assert not g2,g2
print("kills",n,"| cut off during the rush",interrupted,"| accepted before the kill",accepted,"| lost",lost,"| rounds with a violation",bad_rounds)
