# Ideas for later

Nothing here is planned. An idea becomes a phase when the owner chooses it.

- Show the pause button of the lecture halls on the first screen of a laptop. The names of the engines are there since Phase 9A
- Browser tests with Firefox and Safari. Today they use Chrome or Edge
- A demo video of 90 seconds
- A picture of the Grafana dashboard during a load test in the README. It needs a run with a correct Docker clock
- Fewer commands in a transaction, for example by reading several things with one statement. In Phase 9D, the way to PostgreSQL took most of the time
- Make the checks `page` and `load` required before a merge. The owner changes this in the settings of GitHub
- Waiting list when a section is full
- Prerequisites and advisor approval
- A fourth engine with `SERIALIZABLE` isolation and retries, to compare the cost
- Several application instances behind a load balancer
- Students far back in the queue ask for their position less often, because these requests are most of the load
- A queue that keeps its order when Redis restarts

## Former Phases 8D to 8F

The owner replaced these phases on 29 December 2026 with the new design. A simpler laboratory and explorer are online. The new pictures for the README, the accessibility check, and the one-minute test of the former Phase 8F are not ideas: they moved to [Phase 8E](ROADMAP.md#phase-8e-closing-and-release).

### Former Phase 8D: race condition laboratory

- **Goal:** a visitor causes a race condition and sees why the safe engine prevents it.
- **Build:** the slider for the time of Budi, four known moments, both engines side by side, the strip with all results, the events in order, the SQL that decides, the full SQL, the short example on the overview, and the advanced mode with three scenarios.
- **Not included:** other isolation levels and deadlocks.
- **Done when:**
  - A test checks every position of the slider against rules that are written down separately. The naive engine gives both results, and the safe engine always gives 40 of 40.
  - A test tries every possible order of the advanced mode. The safe engine never breaks a rule, no request waits forever, and the naive engine breaks the rule in some orders and keeps it in others.
  - The SQL is read from the Kotlin code, and a test compares the order of the statements with the engines.
  - Every wait has a visible label, also at 320 pixels.
  - The laboratory is marked as an illustration in both languages.
- **The owner can explain:** the order of steps that oversells the last seat, without looking at the page.

#### Race condition laboratory

One seat is left, and Ani and Budi want it. A slider decides when Budi presses the button: from 10 units of time before Ani to 10 after. It is always marked as an interactive illustration in the browser, not a benchmark result.

- The model plays both requests event by event. The position of the slider changes the order, and the result follows from the order. No result is fixed.
- Both engines run side by side with the same time. The page shows the bars of both students, the numbered events, the result, and a sentence with the reason.
- Four buttons set known moments: Budi much earlier, both at once, Budi slightly later, and after Ani is saved.
- A strip per engine shows the result at all 21 positions. Today the naive engine breaks the limit at 13 of them and the safe engine at none. The page says that this is not a probability, because the length of each step was chosen to be easy to see.
- The naive engine is right when the requests do not overlap, and the page says so. The laboratory never pretends that it is always wrong.
- While a request waits for a lock, the word "waiting" stands below its bar at every width.
- The SQL that decides stands below for both engines, and the full SQL of one transaction opens on request. The build reads both from the Kotlin code.
- "Advanced mode" opens a second model, in which the visitor chooses which request makes the next step. It has three scenarios: the last seat, a double click, and the credit limit. The same order can be repeated with the other engine.

### Former Phase 8E: architecture and decisions

- **Goal:** a technical reader gets from a claim to the line of code within two clicks.
- **Build:** the architecture explorer with four components and five stages, the transaction with its code, and the decisions with their price.
- **Not included:** a syntax highlighter from a package, and changes of the Kotlin code to make it look better.
- **Done when:**
  - Every stage shows its components, its path, its decision, and what happens when each component fails, with the report that tested it.
  - The limits in the texts are read from `application.yaml`, and the code from the repository. A test proves that a missing piece stops the build.
  - Every link to code opens the right line of the published commit.
  - Every decision has a reason, a price, code, and a report.
  - The explorer works with the keyboard and at 390 pixels.
- **The owner can explain:** the price of each decision, and what happens when Redis or PostgreSQL stops.

#### Architecture explorer

Four components and five stages. The stages follow one enrollment through the real code.

| Stage | Components | Code |
| --- | --- | --- |
| Queue | Students, application, Redis | `WaitingQueue.kt` |
| Permit | Students, application, Redis | `Admission.kt`, `Permits.kt` |
| Enroll | Students, application, PostgreSQL | `Permits.kt`, `SafeEngine.kt` |
| Take a seat | Application, PostgreSQL | `SafeEngine.kt`, `EnrollmentQueries.kt` |
| Answer | Students, application, PostgreSQL | `Answers.kt`, `EnrollmentController.kt` |

- A stage highlights its components and its path, and numbers every message on the lines. Below stand what happens, the technical decision and its price, the list of messages, what happens when each component fails, links to the code, and the report that tested the failure.
- A dot moves along the path. It stands still when the visitor asked for less motion.
- A component can be chosen too. It shows its job, what is not its job, what happens when it stops, and its stages.
- Stages 1 and 2 are the same for both engines. Stages 3 to 5 show the safe engine, and the page says so.
- The checker, monitoring, and the run module are left out, because they do not process enrollments. The page says this too, and links to the full [diagram](DESIGN.md#architecture).
- The lines are drawn from the positions of the buttons, so the diagram also works on a phone.

#### Transaction and code

Seven steps on the left, the code on the right, and below each other on a small screen. A step highlights its lines and names their numbers. On a small screen, the chosen step links to the code below. The build reads the code from `SafeEngine.kt` and links to the line of the same commit. When a marked piece of code is gone, the build fails.

#### Decisions

Each decision has a reason, a price, a link to the code, and a report. A decision without a price is not finished.

### Former Phase 8F: evidence and audit

- The performance and reliability parts with the method: computer, versions, clock, date, and commit of the measurement.
- The number of enrollments that were saved without an answer in the crash tests.
