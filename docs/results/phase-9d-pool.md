# Connection pool: why the connections are in use for so long

Written by `./gradlew poolReport -Pblocks=4`. Every rush is in [phase-9d-pool.json](phase-9d-pool.json).

Each rush had 1,000 simulated students, up to 200 of them at the same time, with double clicks. Every number is the median of 8 rushes, and all variants got the same requests. The application started again for every variant, and its first three rushes are not counted. The order turned around with every block.

The application ran in three places:

- **Same process:** on Windows, in the process of the students. All other reports about rushes use this place.
- **Own process:** on Windows, in a process of its own.
- **Docker:** in a container next to PostgreSQL, as with Docker Compose.

PostgreSQL was always in Docker, and the students were always on Windows.

## Does a larger pool help?

The duration of one rush. In brackets: how much faster it was than with 20 connections for the same seed, and for how many seeds it was faster.

| Place | Engine | 20 connections | 40 connections | 80 connections |
| --- | --- | ---: | ---: | ---: |
| Same process | Naive | 6.2 s | 5.2 s (16%, 7 of 8) | 4.4 s (29%, 8 of 8) |
| Same process | Naive with a unique index | 5.9 s | 5.3 s (13%, 8 of 8) | 4.4 s (26%, 8 of 8) |
| Same process | Safe | 7.3 s | 5.9 s (18%, 7 of 8) | 5.2 s (31%, 8 of 8) |
| Own process | Naive | 6.7 s | 5.9 s (12%, 6 of 8) | 5.2 s (22%, 8 of 8) |
| Own process | Naive with a unique index | 6.7 s | 5.8 s (10%, 7 of 8) | 5.0 s (22%, 8 of 8) |
| Own process | Safe | 8.3 s | 7.2 s (10%, 6 of 8) | 6.3 s (21%, 8 of 8) |
| Docker | Naive | 3.3 s | 3.1 s (-2%, 3 of 8) | 3.5 s (-7%, 2 of 8) |
| Docker | Naive with a unique index | 3.0 s | 3.1 s (-2%, 3 of 8) | 3.1 s (-2%, 2 of 8) |
| Docker | Safe | 4.2 s | 4.0 s (0%, 5 of 8) | 3.7 s (-3%, 4 of 8) |

The rule was written down before the measurement. A larger pool is only proposed when the rushes of the safe engine are at least 10% faster and almost all seeds agree (7 of 8), in the same process and in a process of its own.

- 40 connections: 18.2% in 7 of 8 seeds (same process), 9.9% in 6 of 8 seeds (own process). The rule is not fulfilled.
- 80 connections: 31.5% in 8 of 8 seeds (same process), 20.7% in 8 of 8 seeds (own process). The rule is fulfilled.

The rule does not look at Docker. There, the same comparison for the safe engine gives:

- 40 connections: 0.3% in 5 of 8 seeds
- 80 connections: -2.8% in 4 of 8 seeds

## Does the place matter?

With 20 connections: how much faster a rush was than in the same process, for the same seed. A negative number means slower.

| Place | Naive | Naive with a unique index | Safe |
| --- | ---: | ---: | ---: |
| Own process | -6.8% in 3 of 8 seeds | -5.6% in 2 of 8 seeds | 0.0% in 4 of 8 seeds |
| Docker | 52.7% in 8 of 8 seeds | 51.2% in 8 of 8 seeds | 46.2% in 8 of 8 seeds |

## Where does the time go?

Averages for one request of the safe engine, in milliseconds. A request first waits for a connection, and then keeps it until its transaction ends. The round trip is one empty `SELECT 1` from Windows and back.

| Place | Connections | Wait for a connection | Transaction | Round trip during the rush | Round trip before it |
| --- | ---: | ---: | ---: | ---: | ---: |
| Same process | 20 | 259.8 | 29.7 | 2.5 | 1.1 |
| Same process | 40 | 185.4 | 48.0 | 4.0 | 1.2 |
| Same process | 80 | 119.8 | 82.8 | 6.3 | 1.2 |
| Own process | 20 | 296.9 | 33.9 | 2.7 | 1.1 |
| Own process | 40 | 226.1 | 58.6 | 4.6 | 1.2 |
| Own process | 80 | 144.9 | 100.8 | 7.4 | 1.2 |
| Docker | 20 | 129.7 | 16.5 | - | - |
| Docker | 40 | 102.5 | 31.2 | - | - |
| Docker | 80 | 65.3 | 57.3 | - | - |

The application in Docker does not use the way from Windows, so it has no round trip here.

## What uses the processors?

Logical processors in use during the rushes of the safe engine. Docker contains PostgreSQL, and also the application when it runs there. In the same process, the application and the students cannot be separated. The last column was measured after the start of the application and before its first rush.

| Place | Connections | Application | Students | PostgreSQL | All of Docker | Whole computer | Before the rushes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Same process | 20 | 2.1 | included | 2.1 | 5.2 | 11.1 | 2.6 |
| Same process | 40 | 2.3 | included | 3.1 | 6.4 | 11.2 | 3.0 |
| Same process | 80 | 2.6 | included | 3.8 | 7.1 | 11.0 | 3.4 |
| Own process | 20 | 1.5 | 0.5 | 1.9 | 4.9 | 11.3 | 3.6 |
| Own process | 40 | 1.7 | 0.6 | 2.7 | 5.6 | 11.5 | 4.3 |
| Own process | 80 | 1.9 | 0.6 | 3.4 | 6.3 | 11.5 | 4.3 |
| Docker | 20 | 4.7 | 1.0 | 2.8 | 9.5 | 11.5 | 3.4 |
| Docker | 40 | 4.8 | 1.0 | 3.1 | 9.8 | 11.6 | 3.8 |
| Docker | 80 | 4.7 | 0.9 | 3.5 | 10.0 | 11.6 | 5.2 |

## What do the connections wait for?

Average number of connections in each state, safe engine. `idle in transaction` means that PostgreSQL waits for the next command of the application, or that the command is still on its way.

| Place | Connections | Idle in transaction | Waiting for a lock | Everything else |
| --- | ---: | ---: | ---: | ---: |
| Same process | 20 | 13.2 | 2.5 | 2.3 |
| Same process | 40 | 25.9 | 5.5 | 4.7 |
| Same process | 80 | 49.7 | 13.2 | 8.6 |
| Own process | 20 | 13.1 | 2.5 | 2.4 |
| Own process | 40 | 26.3 | 5.4 | 4.5 |
| Own process | 80 | 49.6 | 13.8 | 8.4 |
| Docker | 20 | 7.6 | 1.2 | 8.2 |
| Docker | 40 | 16.2 | 4.5 | 12.3 |
| Docker | 80 | 28.7 | 16.3 | 21.4 |

## `BUSY` and refused connections

All engines together. The first rush after a start is not counted in the tables above.

| Place | Connections | `BUSY`, counted rushes | `BUSY`, first rush of each start | Refused connections, first rush | Refused connections, counted rushes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Same process | 20 | 0 in 0 of 24 rushes | 4 in 1 of 4 rushes | 0 in 0 of 4 rushes | 0 in 0 of 24 rushes |
| Same process | 40 | 0 in 0 of 24 rushes | 0 in 0 of 4 rushes | 0 in 0 of 4 rushes | 0 in 0 of 24 rushes |
| Same process | 80 | 0 in 0 of 24 rushes | 0 in 0 of 4 rushes | 0 in 0 of 4 rushes | 0 in 0 of 24 rushes |
| Own process | 20 | 0 in 0 of 24 rushes | 0 in 0 of 4 rushes | 248 in 2 of 4 rushes | 0 in 0 of 24 rushes |
| Own process | 40 | 0 in 0 of 24 rushes | 4 in 2 of 4 rushes | 384 in 1 of 4 rushes | 0 in 0 of 24 rushes |
| Own process | 80 | 0 in 0 of 24 rushes | 1 in 1 of 4 rushes | 280 in 1 of 4 rushes | 0 in 0 of 24 rushes |
| Docker | 20 | 0 in 0 of 24 rushes | 0 in 0 of 4 rushes | 0 in 0 of 4 rushes | 0 in 0 of 24 rushes |
| Docker | 40 | 0 in 0 of 24 rushes | 0 in 0 of 4 rushes | 441 in 1 of 4 rushes | 0 in 0 of 24 rushes |
| Docker | 80 | 0 in 0 of 24 rushes | 0 in 0 of 4 rushes | 152 in 1 of 4 rushes | 0 in 0 of 24 rushes |

## Violations

Counted rushes with at least one broken rule.

| Place | Engine | 20 connections | 40 connections | 80 connections |
| --- | --- | ---: | ---: | ---: |
| Same process | Naive | 8 of 8 | 8 of 8 | 8 of 8 |
| Same process | Naive with a unique index | 8 of 8 | 8 of 8 | 8 of 8 |
| Same process | Safe | 0 of 8 | 0 of 8 | 0 of 8 |
| Own process | Naive | 8 of 8 | 8 of 8 | 8 of 8 |
| Own process | Naive with a unique index | 8 of 8 | 8 of 8 | 8 of 8 |
| Own process | Safe | 0 of 8 | 0 of 8 | 0 of 8 |
| Docker | Naive | 8 of 8 | 8 of 8 | 8 of 8 |
| Docker | Naive with a unique index | 8 of 8 | 8 of 8 | 8 of 8 |
| Docker | Safe | 0 of 8 | 0 of 8 | 0 of 8 |

## Limits of this measurement

- Everything ran on one laptop, also the students. In a process of their own they still share its processors.
- Docker Desktop on Windows runs PostgreSQL in a small virtual machine. Without Windows, this way is different.
- In Docker, the application also runs on Linux instead of Windows. So the shorter way to PostgreSQL is not the only difference.
- Other programs of the laptop used some processors, too, and not always the same number.
- During every rush, one more connection asked PostgreSQL ten times per second what the others were waiting for.
- The memory of the application was limited to 512 MB in all places.

## Environment

| | |
| --- | --- |
| Date | 2027-01-02T07:54:38.124092400Z |
| Commit | f4cd87850610ae1dd62c4a18536d8608db2eed3b |
| Processor | AMD Ryzen 5 8645HS w/ Radeon 760M Graphics |
| Logical processors | 12 |
| Memory | 15.3 GB |
| Operating system | Windows 11 10.0 |
| Java | 25.0.5.1+2-LTS |
| Spring Boot | 4.2.1 |
| PostgreSQL | 16.16 (Debian 16.16-1.pgdg13+1), in Docker |
| Durability | fsync = on, synchronous_commit = on |
| Other programs before the start | 4.5 logical processors in use |
| Clock of Docker | 0.02% too fast, compared with the computer during the whole measurement |
