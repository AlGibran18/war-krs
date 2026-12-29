# Showcase: design specification of Phase 8

This document describes the second version of the public page. Phase 8A wrote it, and Phases 8B to 8F build it. Until then, the page that is online follows the section "Public replay" of the [design](DESIGN.md). The phases and their conditions are in the [roadmap](ROADMAP.md).

## Goal

A visitor understands the problem within one minute. A technical reader can follow every claim to the data, a diagram, or the source code.

**Not included:** changes of the backend, the business rules, the database, the transactions, the recordings, or the reports. No new measurements, no framework, no services of others, and no dark mode.

## Prototype

The approved prototype is a working copy of both pages in both languages, built from the saved reports and the source code. The owner approved it on 29 December 2026 as the final design. It is not in the repository, because Phases 8B to 8E replace it. The owner keeps it, all earlier versions, and the screenshots. This document decides when the two differ.

It joins four parts: the wheel of the third mockup, a color palette called Forest Green Editorial, the architecture explorer, and the race condition laboratory. The last two exist in a simpler form on the page of version 1.0.0.

## Pages and addresses

| Page | Indonesian | English | Question it answers |
| --- | --- | --- | --- |
| Overview & Experiment | `/war-krs/` | `/war-krs/en/` | What went wrong, and what does the safe engine do differently? |
| Engineering Deep Dive | `/war-krs/teknis/` | `/war-krs/en/engineering/` | How does it work, what does it cost, and what proves it? |

- The two existing addresses keep working, with and without `index.html`.
- The existing anchors `#sebab`, `#bukti`, and `#rebutan` stay on the overview, in both languages.
- The language link leads to the same page in the other language.
- Both pages are complete static files. GitHub Pages needs no redirect and no server.

## Order of the content

**Overview:** result as the headline with the wheel, replay, a short answer to "why does the naive engine accept too many?", measured results, limits, link to the deep dive.

**Deep dive:** architecture explorer, race condition laboratory, one transaction, decisions and their price, performance, reliability, method.

The laboratory moved from the overview to the deep dive. The anchor `#sebab` stays on the overview and shows one fixed example of the race with a link to the laboratory, so old links still lead to the answer.

The headline names the engine: "2,000 seats. The naive engine accepted 2,007 enrollments." This is the final result of run 1, and the text next to it says "run 1 of 6". The final results of all runs go from 2,006 to 2,013 and are in a table below the replay.

The whole wheel must be visible on the first screen, also on a phone of 390 by 844 pixels. On a phone it stands directly below the headline.

## Visual language

The style is a technical article: a light page, thin lines, large headlines, and few boxes. Decoration that carries no information is left out.

The palette is called Forest Green Editorial. The contrast is measured against the background.

| Name | Value | Contrast | Use |
| --- | --- | --- | --- |
| Background | `#f7f8f5` | | Pages |
| Surface | `#ffffff` | | Buttons and control panels |
| Ink | `#17221c` | 15.4 | Text, capacity line, selected controls |
| Soft ink | `#59665e` | 5.6 | Secondary text, borders of controls |
| Rule | `#dce3dc` | 1.2 | Lines between parts, and nothing else |
| Primary | `#0b6b4f` | 6.1 | Main button, active path, green text |
| Pressed | `#084f3a` | 9.0 | Main button under the pointer |
| Safe | `#0b7b59` | 4.9 | Shapes of the safe engine |
| Naive | `#878f89` | 3.1 | Shapes of the naive engine, never text |
| Free | `#c3cbc3` | 1.6 | Free seats, which also have another shape |
| Quiet | `#a9b3ab` | 2.0 | Borders of parts that are not active |
| Field | `#edf1ec` | | Background of a track or a control under the pointer |
| Violation | `#c83f35` | 4.7 | Broken rules, and nothing else |
| Navy | `#14213d` | | Code and technical paths |
| Navy line | `#34435f` | | Lines on navy |
| On navy | `#e6ecf5` | | Text on navy, 13.5 to 1 |
| Soft on navy | `#a9b7cc` | | Comments on navy, 7.9 to 1 |

- Green, gray, and red keep their meaning on both pages. A count of 0 violations shows no red. A refusal, a stopped component, or an error is not red either.
- Navy is never the background of a page or a whole section.
- Rule is too light for the border of a control. Controls have a border in soft ink.
- Panels and buttons have corners of 6 pixels, and bars 4 pixels. There are no shadows and no color gradients.
- Color is never the only sign. The engines have names, a violation lies outside the capacity line, and a free seat has another shape than a taken one.
- Green and gray were compared for color blindness. The first gray, `#929a94`, had a contrast of only 2.7 to 1. A much darker gray would look too much like the green, so `#878f89` with 3.1 to 1 was chosen, and free seats have another shape.
- Text has a contrast of at least 4.5 to 1, and marks and borders of controls at least 3 to 1 against the page.
- Archivo stays the font. Code uses the monospace font of the computer. Nothing is loaded from other sites.

## Components

### Wheel

The wheel is the main picture of the page. It is a chart, not an ornament: every mark in it is one seat or one enrollment of the recording.

- 50 segments stand for the 50 classes, clockwise from class 1. The outer ring is the naive engine and the inner ring the safe engine. The same class has the same angle in both rings.
- Both rings have the same scale: 40 seats per class, in 20 rows of 2, with the same height per row. A class fills from the inside to the outside.
- A black line at the edge of each ring is the capacity of 40 seats. Every enrollment over the capacity is one red mark outside this line. The red marks have a fixed size, so that they stay visible. They are counted, not measured.
- The center shows the time, both counts, and the enrollments over the capacity.
- A legend names the naive engine, the safe engine, a free seat, the capacity, and a violation.
- The outer ring covers a larger area than the inner one, although the scale is the same. The counts in the center and the seat grid are there for the exact comparison.
- A class is chosen by pointing at it, by a tap, or with the arrow keys, `Home`, and `End`. Its counts stand below the wheel as text.
- On a wheel narrower than 400 pixels, the rings are slightly smaller, the gap at the top is wider, and the class numbers move to the edge. No label touches a seat or a red mark, in any of the 6 runs.
- The wheel has no playback controls. The main button leads to the replay and starts it there.
- Without JavaScript the wheel is hidden, and the headline and the table of results carry the message.

### Replay

The replay has one state: run, step, class, speed, and whether it is playing. The wheel, the seat grid, and the line chart all follow from it, so they never show different moments. A small copy of the wheel stands next to the title of the replay, with the sentence that the grid is the same wheel, unrolled.

**Data.** The recording has the number of enrollments per class at the end of every step of 0.25 seconds. This limits what may be shown:

- The replay moves from step to step and never shows a value between two steps. The page of version 1.0.0 spreads the enrollments over a step so that they move smoothly. The new page does not.
- It shows no single students, no refused requests, and no response times over time, because the recording has none.
- A class went over the capacity "in the step that ends at" a second, not at an exact moment.
- The faster engine keeps its last value until the other recording ends.
- A label above the seats says which moment is shown: "Recording snapshot · 9.50 seconds · Step 38/75". At the last step it adds "Final result". Next to every count stands the result at the end of the run, so that a snapshot is never taken for the result.
- The text says that no class of the 6 runs had more than 40 different students. The enrollments over the capacity include students who were saved twice. The 100 smaller rushes show too many different students. The build stops when this is no longer true.
- The dashed line without repeated courses uses `withoutRepeatedCourses`. It exists only as a total, not per class. Its value at the shown step stands below the chart.

**Seat grid.** Each engine has 50 columns for the classes with 40 seats each, 2,000 together. A column fills from below. An enrollment over the capacity is a red square above the line. The two engines are side by side at the same height, and below each other up to 700 pixels.

| Control | Mouse or touch | Keyboard |
| --- | --- | --- |
| Play or pause | Button | `K`, or the button |
| One step back or forward | Two buttons | `J` and `L` |
| Next enrollment over the capacity | Button. After the last one comes the first one again | `N` |
| Time | Drag the line of the chart | Arrow keys, `Home`, `End` |
| Class | Point at or tap a column or a segment of the wheel, or drag the slider | Arrow keys on the slider or the wheel |
| Run, and speed of ¼×, 1×, or 2× | Buttons | Arrow keys |
| Link to this moment | Button | The button |

- The letters work only while the focus is inside the replay, so they do not disturb a screen reader or the browser. Together with Ctrl, Alt, or the Command key they do nothing.
- Going to the next enrollment over the capacity also chooses its class. When several classes went over it in the same step, the first one is chosen, and the text names all of them.
- The details of a class are its counts at the shown step, both final results, and the end of every step in which it got more enrollments over the capacity.
- The link has the form `?run=1&step=37&class=23#replay`, so that it opens at the replay. A wrong or missing value becomes the one that the page opens with. When the browser refuses to copy the link, it is shown as text.
- The page opens on the final result of run 1, so that the wheel agrees with the headline, with the first class that went over the capacity chosen. Nothing moves until the visitor starts the recording. A link to a moment opens that moment.

### Contents bar

The deep dive is about 10,000 pixels long on a computer and 15,000 on a phone, so its contents stay at the top of the screen while the visitor scrolls.

- The bar marks the current part and has a link to the top.
- Up to 1,020 pixels wide, it shows the name of the current part and opens a list. A choice, `Escape`, or a tap outside closes the list.
- A link puts the title of the part below the bar, never behind it.
- Without JavaScript, the bar is a normal list of links that scrolls away.

### Architecture explorer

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

### Race condition laboratory

One seat is left, and Ani and Budi want it. A slider decides when Budi presses the button: from 10 units of time before Ani to 10 after. It is always marked as an interactive illustration in the browser, not a benchmark result.

- The model plays both requests event by event. The position of the slider changes the order, and the result follows from the order. No result is fixed.
- Both engines run side by side with the same time. The page shows the bars of both students, the numbered events, the result, and a sentence with the reason.
- Four buttons set known moments: Budi much earlier, both at once, Budi slightly later, and after Ani is saved.
- A strip per engine shows the result at all 21 positions. Today the naive engine breaks the limit at 13 of them and the safe engine at none. The page says that this is not a probability, because the length of each step was chosen to be easy to see.
- The naive engine is right when the requests do not overlap, and the page says so. The laboratory never pretends that it is always wrong.
- While a request waits for a lock, the word "waiting" stands below its bar at every width.
- The SQL that decides stands below for both engines, and the full SQL of one transaction opens on request. The build reads both from the Kotlin code.
- "Advanced mode" opens a second model, in which the visitor chooses which request makes the next step. It has three scenarios: the last seat, a double click, and the credit limit. The same order can be repeated with the other engine.

### Transaction and code

Seven steps on the left, the code on the right, and below each other on a small screen. A step highlights its lines and names their numbers. On a small screen, the chosen step links to the code below. The build reads the code from `SafeEngine.kt` and links to the line of the same commit. When a marked piece of code is gone, the build fails.

### Decisions

Each decision has a reason, a price, a link to the code, and a report. A decision without a price is not finished.

### Evidence

- The overview has one table with both engines, and a source for every row. It says "not tested" where the naive engine was not tested, and that the naive engine is faster.
- The deep dive shows the response times of all 12 runs, and never as a trend over the number of students, because that was not measured.
- Every chart has a text or a table with the same numbers.

## Where the numbers come from

No measured number is typed into the page. This table is the contract for the tests of Phases 8B to 8F.

| Claim | Report | Field or calculation |
| --- | --- | --- |
| 10,000 students | `phase-7b-load.json` | `settings.students` |
| 2,000 seats, 50 classes, 40 seats each | `phase-7b-load-replay/` | `sections`, `capacity` |
| 2,007 and 2,000 enrollments, and every step | `phase-7b-load-replay/` | Sum of `enrolled` at the step |
| Naive line without repeated courses | `phase-7b-load-replay/naive-*.json` | `withoutRepeatedCourses` |
| Final results of all 6 runs | `phase-7b-load.json` | `seats.enrollments`, `seats.enrollmentsOverCapacity` |
| No class with more than 40 different students | `phase-7b-load.json` | `seats.studentsOverCapacity` is 0 in every run |
| Both engines got the same requests | `phase-7b-load.json` | `enrollmentRequests`, `report.seed`, and `report.startingEnrollments` are equal in every run |
| 2,094 and 0 violations, 1,940 repeated courses | `phase-7b-load.json` | Sum of `report.violations` |
| 96 and 0 of 100 smaller rushes | `phase-7b-rushes.json` | Runs without double clicks with `seats.studentsOverCapacity` above 0 |
| Highest p95 of 162 and 214 ms | `phase-7b-load.json` | Highest `enrollment["p(95)"]` of each engine |
| Naive median lower in 6 of 6 runs | `phase-7b-load.json` | `enrollment.med`, run by run |
| 60 kills, 0 lost | `phase-4-crashes.json`, `phase-5a-queue.json` | Number of kills, sum of `lostEnrollments` |
| 20 and 3 saved without an answer | `phase-4-crashes.json` | Sum of `committedWithoutAnswer` |
| 55.5 seconds before the fix | `phase-5b-before.json` | Highest `enrollment.max` of the safe engine |
| 0.9 seconds after it | `phase-7b-load.json` | Highest `enrollment.max` of the safe engine |
| Computer, versions, clock, date, commit | `phase-7b-load.json` | `environment` |
| 24 credits | `run/Scenario.kt` | `MAX_CREDITS` |
| Admission every 100 ms, 200 active permits, 2 minutes, 2 seconds for a lock | `application.yaml` | `admission-interval`, `max-active`, `permit-lifetime`, `lock-timeout` |
| All SQL of the laboratory | Kotlin code of both engines | Text of the queries, read during the build |

## Accessibility and size

- Everything works with the keyboard, in the order of the page, with a visible focus.
- The contents bar never covers the control that has the focus.
- Every control has a name for screen readers. After a move in the replay, the moment and both counts are read aloud, but not at every step while it plays.
- Everything that a chart shows is also in a text or a table.
- Buttons and links in menus are at least 44 by 44 pixels, and links in a source line at least 24 pixels high.
- The page does not scroll sideways from 320 to 1440 pixels. Only code and wide tables scroll inside their own box.
- With JavaScript turned off, the texts, the results, and the code are still there, and controls that would do nothing are hidden.
- Each page is at most 60 KB when compressed, without the font. This is one HTML file after gzip, with its styles, scripts, and recordings inside, and 1 KB is 1,000 bytes. The font, the icon, and the picture for shared links are not counted. A test checks every page.

## One-minute comprehension test

The test is done with real people and is never assumed to have passed. It happens twice: with the page of version 1.0.0 before Phase 8B is merged, and with the new page in Phase 8F. The owner reported on 29 December 2026 that the first test was done. The answer was not written down, so nobody can judge whether it passed.

1. Ask a person who does not know the project. They have not seen an earlier version of the page.
2. Open the page on their phone or on a laptop. Explain nothing.
3. After one minute, close it and ask: "What is this project about, and what is the difference between the two engines?"
4. Write the answer down word for word, with the date, the device, and the version of the page, but without the name.

**Passed** when the person says without help that both engines got the same requests, and that one of them accepted more than there were seats.

At least one person is needed, and three are better. All answers count, also the wrong ones. When the test fails, the condition stays open, and the page is changed and tested again with another person.

| Date | Page | Device | Answer | Passed |
| --- | --- | --- | --- | --- |
| Reported on 29 December 2026 | Version 1.0.0 | Not recorded | Done, says the owner. The answer was not recorded | Not judged |
| Not done yet | Phase 8 | | | Open |
