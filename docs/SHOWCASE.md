# Showcase: design specification of Phase 8

This document describes the second version of the public page. Phases 8A to 8C built a first design with a wheel. Phase 8D replaced it with the design described here, and Phase 8E closes the work with the release. The phases and their conditions are in the [roadmap](ROADMAP.md).

## Goal

A visitor understands the problem within one minute. A technical reader can follow every claim to the data, a diagram, or the source code.

**Not included:** changes of the backend, the business rules, the database, the transactions, the recordings, or the reports. No new measurements, no framework, no services of others, and no switch between a dark and a light page.

## Design files

The owner made the design as two HTML files and a logo, and gave them on 29 December 2026. They are not in the repository. The pages copy their look, order, and behavior, not their code. This document decides when the two differ.

## Pages and addresses

| Page | Indonesian | English | Question it answers |
| --- | --- | --- | --- |
| Overview | `/war-krs/` | `/war-krs/en/` | What goes wrong, and what does the safe engine do differently? |
| Engineering deep dive | `/war-krs/teknis/` | `/war-krs/en/engineering/` | How does it work, what does it cost, and what proves it? |

- The addresses keep working, with and without `index.html`.
- The anchors `#sebab`, `#bukti`, `#rebutan`, and `#replay` stay on the overview, in both languages.
- The language link leads to the same page in the other language.
- Both pages are complete static files. GitHub Pages needs no redirect and no server.

## Order of the content

**Overview:** two lecture halls with 100 rushes, a short answer to "why does the naive engine accept too many?", measured results, limits, link to the deep dive, author.

**Deep dive:** title with three numbers, way of one enrollment, race for the last seat, double click, replay, decisions, performance, reliability with the 100 rushes.

The headline asks a question: "40 seats. Who is left standing?" The two counts below the halls answer it.

## Visual language

The pages are dark blue like a lecture hall at night. The parts with measurements are light, so that a long page has a rhythm. Headlines are large, lines are thin, and there are few boxes.

Every color is a token in `demo/style.css`. The contrast is measured against the `paper` of the same table. A test compares both tables with the styles.

#### Dark parts

| Name | Value | Contrast | Use |
| --- | --- | --- | --- |
| `paper` | `#0b1250` | | Page, and the text on a white button |
| `alt` | `#101a63` | | Every second dark part |
| `surface` | `#131c6d` | | Control panels |
| `field` | `#1b2682` | | Track, and a control under the pointer |
| `rule` | `#2f3c9b` | 1.8 | Lines between parts, and nothing else |
| `ink` | `#ffffff` | 17.3 | Text, capacity line, main button, selected controls |
| `soft` | `#bcc6fa` | 10.4 | Secondary text, borders of panels for a choice |
| `primary` | `#7fe0ff` | 11.5 | Focus, active path, names of the safe engine |
| `pressed` | `#b4edff` | 13.6 | Reserved for a pressed control in the primary color |
| `safe` | `#7fe0ff` | 11.5 | Everything the safe engine did |
| `naive` | `#eef1ff` | 15.3 | Shapes of the naive engine |
| `free` | `#3747ad` | 2.2 | Free seats and rushes that are not counted yet. They also have another shape |
| `quiet` | `#7482e2` | 5.0 | Borders of parts that are not active, and the first save of a race |
| `hot` | `#ff7a50` | 6.7 | Broken rules, and nothing else |
| `on-bright` | `#0b1250` | | Text on a bar in the color of the safe engine or of a violation |
| `on-hot` | `#2b0c00` | | Text on the label of a hall with a violation |
| `mark` | `#7fe0ff` | | Marked piece of SQL |
| `on-mark` | `#0b1250` | | Text on it |
| `navy` | `#060a33` | | Code |
| `on-navy` | `#e6eaff` | | Text of code, at least 14 to 1 |
| `on-navy-soft` | `#9fabf0` | | Comments in code, at least 7 to 1 |
| `blue` | `#2a3bc4` | | The part that leads to the deep dive |
| `on-blue` | `#dfe5ff` | | Its secondary text |
| `blue-ink` | `#1b2a9d` | | The text of its button |
| `wall` | `#0f1a6b` | | Hall: top of the wall |
| `floor` | `#1c2b98` | | Hall: bottom of the wall |
| `tier-a` | `#2536ab` | | Hall: front row |
| `tier-b` | `#2030a0` | | Hall: second row |
| `tier-c` | `#1b2a93` | | Hall: third row |
| `tier-d` | `#172586` | | Hall: back row |
| `chair` | `#3d4dc4` | | Hall: seat |
| `rail` | `#6675e6` | | Hall: edge of a row |
| `lamp` | `#aab6ff` | | Hall: light on the wall of the naive engine |
| `away` | `#8d9aee` | 6.6 | A student who was refused, and a rush without a violation |
| `night` | `#05082a` | | Hall: the dimmed light |
| `beam` | `#ffd6be` | | Hall: top of the beam on a student without a seat |
| `beam-end` | `#ffaa82` | | Hall: bottom of this beam |

#### Light parts

A light part changes these colors and keeps the others.

| Name | Value | Contrast | Use |
| --- | --- | --- | --- |
| `paper` | `#f4f6ff` | | Page, and the text on a white button |
| `surface` | `#ffffff` | | Control panels |
| `field` | `#e6ebfe` | | Track, and a control under the pointer |
| `rule` | `#d0d7f3` | 1.3 | Lines between parts, and nothing else |
| `ink` | `#111850` | 15.3 | Text, capacity line, main button, selected controls |
| `soft` | `#4d5684` | 6.5 | Secondary text, borders of panels for a choice |
| `primary` | `#2a3bc4` | 7.7 | Focus, active path, names of the safe engine |
| `pressed` | `#1b2a9d` | 10.4 | Reserved for a pressed control in the primary color |
| `safe` | `#2a3bc4` | 7.7 | Everything the safe engine did |
| `naive` | `#7f87ac` | 3.3 | Shapes of the naive engine |
| `free` | `#c3cbf3` | 1.5 | Free seats and rushes that are not counted yet. They also have another shape |
| `quiet` | `#aab3dc` | 1.9 | Borders of parts that are not active, and the first save of a race |
| `hot` | `#c93712` | 4.8 | Broken rules, and nothing else |
| `on-bright` | `#ffffff` | | Text on a bar in the color of the safe engine or of a violation |
| `navy` | `#0b1250` | | Code |

### Rules

- Orange means a broken rule and nothing else. The only exception is the logo. A count of 0 is never orange, also while the counts still grow. A refusal, a stopped component, or an error is not orange either.
- Light blue on dark, or blue on light, is the safe engine. White on dark, or gray blue on light, is the naive engine. In a light part this gray blue is never the color of a text.
- Rule is too light for the border of a control. Panels for a choice have a border in soft ink, and buttons one in ink.
- Buttons are round and 48 pixels high. Panels have corners of 6 pixels, bars 4 to 8, and a hall 18.
- Color gradients exist only inside a lecture hall.
- Color is never the only sign. The engines have names, a student without a seat stands in front of the rows, a rush with a violation has a longer mark, a violation lies outside the capacity line, and a free seat has another shape than a taken one.
- Text has a contrast of at least 4.5 to 1. Marks that carry a meaning and borders of controls have at least 3 to 1 against the page, and a person in a hall has 3 to 1 against the seat and the row.
- Archivo stays the font. Code uses the monospace font of the computer. Nothing is loaded from other sites.

### Logo

`demo/logo.svg` is the file of the owner, unchanged. It is the icon of the tab, stands 32 pixels high next to the name in the menu, and is part of the picture for shared links and of the banner of both README files. In the menu, its shapes are part of the page and hidden from screen readers, because the name stands next to it. Up to 374 pixels wide, the name next to it is slightly smaller.

## Components

### Lecture halls

Two halls show the fullest class of a rush, one per engine. They replace the wheel of Phase 8B.

- **Measured:** the number of students in every rush, from `phase-7b-rushes.json`, field `mostStudentsInSection` of the runs without double clicks. It counts different students. Nobody is saved twice in this number, unlike in the replay.
- **Illustration:** who sits where, the way to the seat, the order, the students who are refused, and everything after "Join the rush". The page says so below the halls.
- A hall has 40 seats in 4 rows. Everybody who was accepted is one person. Whoever has no seat stands in front, in orange.
- A hall shows only one class. In 66 of the 100 rushes, the naive engine had more students without a seat in other classes. The chart of the 100 rushes on the deep dive counts all classes, so its numbers can be higher, and its text says what it counts.
- The number below a hall counts the rushes in which a student had no seat. It grows while the rushes play and ends at 96 and 0. It follows only from the time that the rushes have played. Joining does not change it, and hides it until the visitor plays or chooses a rush: next to "You are accepted, but have no seat", it looked like the result of the visitor.
- The first rushes are slow, and each following one is faster. From the seventh on, each shows only its end for 85 ms. Then the fullest rush stays, its hall gets dark, and one beam of light falls on every student without a seat.
- On a phone, up to 700 pixels wide, play and "Join the rush" stand above the halls, so that the pause button is on the first screen. Two more buttons go one rush back or forward, because a rush on the slider is narrower than a finger. Joining scrolls until both halls are visible.
- The name of the engine stands inside its hall, above the state of the shown rush. So it is on the first screen of a laptop, also in a window of 1366 by 633 pixels. On a phone, both stand above the hall.
- After the last rush, and when the visitor chooses the fullest one, the words "The worst rush" stand below its number. Only one rush has this many students.
- Play, pause, a slider for a single rush, and "Join the rush". Choosing a rush looks back at the finished result, so it shows the counts of all 100.
- "Join the rush" puts the visitor behind the 40 seated students. The naive engine accepts the visitor without a seat, and the safe engine says at once that the class is full. Then a link leads to the race for the last seat.
- The halls play by themselves once. They draw nothing while they are out of sight, paused, or finished. The small movement of a standing person ends after 4 seconds.
- **Flashing:** the largest area that changes its brightness at the same moment in the fast part is 11% of a field of 341 by 256 pixels. The limit of WCAG 2.2 is 25% for more than three flashes per second. When the halls empty between two of the slow rushes, the area is 32%, but at most once in 0.8 seconds. Measured on 29 December 2026 at 1280 pixels.
- With less motion, the page opens on the end. Then playing shows only the result of each rush, and joining shows only the end.
- Without JavaScript, the halls and controls are hidden, and the counts 96 and 0 stand in the page.

### Replay

The replay has one state: run, step, class, speed, and whether it is playing. The seat grid, the line chart, and all numbers follow from it, so they never show different moments. It stands on the deep dive since Phase 8D.

**Data.** The recording has the number of enrollments per class at the end of every step of 0.25 seconds. This limits what may be shown:

- The replay moves from step to step and never shows a value between two steps. The page of version 1.0.0 spreads the enrollments over a step so that they move smoothly. The new page does not.
- It shows no single students, no refused requests, and no response times over time, because the recording has none.
- A class went over the capacity "in the step that ends at" a second, not at an exact moment.
- The faster engine keeps its last value until the other recording ends.
- A label above the seats says which moment is shown: "Recording snapshot · 9.50 seconds · Step 38/75". At the last step it adds "Final result". Next to every count stands the result at the end of the run, so that a snapshot is never taken for the result.
- The text says that no class of the 6 runs had more than 40 different students. The enrollments over the capacity include students who were saved twice. The 100 smaller rushes show too many different students. The build stops when this is no longer true.
- The dashed line without repeated courses uses `withoutRepeatedCourses`. It exists only as a total, not per class. Its value at the shown step stands below the chart.

**Seat grid.** Each engine has 50 columns for the classes with 40 seats each, 2,000 together. A column fills from below. An enrollment over the capacity is an orange square above the line. The two engines are side by side at the same height, and below each other up to 700 pixels.

| Control | Mouse or touch | Keyboard |
| --- | --- | --- |
| Play or pause | Button | `K`, or the button |
| One step back or forward | Two buttons | `J` and `L` |
| Next enrollment over the capacity | Button. After the last one comes the first one again | `N` |
| Time | Drag the line of the chart | Arrow keys, `Home`, `End` |
| Class | Point at or tap a column, or drag the slider | Arrow keys on the slider |
| Run, and speed of ¼×, 1×, or 2× | Buttons | Arrow keys |
| Link to this moment | Button | The button |

- On a phone, play, the two steps, and the next enrollment over the capacity stay at the bottom of the screen while the replay is visible, together with the counts of the chosen class. Going to the next one scrolls until both engines are visible.
- The letters work only while the focus is inside the replay, so they do not disturb a screen reader or the browser. Together with Ctrl, Alt, or the Command key they do nothing.
- Going to the next enrollment over the capacity also chooses its class. When several classes went over it in the same step, the first one is chosen, and the text names all of them.
- The details of a class are its counts at the shown step, both final results, and the end of every step in which it got more enrollments over the capacity.
- The link has the form `?run=1&step=37&class=23#replay`, so that it opens at the replay of the deep dive. Links from before Phase 8D point to the overview, which forwards them to the same moment. Without JavaScript, their anchor shows the link to the deep dive. A wrong or missing value becomes the one that the page opens with. When the browser refuses to copy the link, it is shown as text.
- The replay opens on the final result of run 1, with the first class that went over the capacity chosen. Nothing in it moves until the visitor starts the recording, and it stops when it leaves the screen. A link to a moment opens that moment.

### Race for the last seat

The code of both engines stands below both results, not between them. So a phone shows both results together, and starting the race scrolls there.

### Contents bar

The deep dive is about 10,000 pixels long on a computer and 13,000 on a phone, so its contents stay at the top of the screen while the visitor scrolls.

- The bar marks the current part and has a link to the top.
- Up to 1,020 pixels wide, it shows the name of the current part and opens a list. A choice, `Escape`, or a tap outside closes the list.
- Its background is not transparent, so that no text shines through.
- A link puts the title of the part below the bar, never behind it.
- Without JavaScript, the bar is a normal list of links that scrolls away.

### Evidence

- The overview has one table with both engines, and a source for every row. It says "not tested" where the naive engine was not tested, and that the naive engine is faster.
- The deep dive shows the response times of all 12 runs, and never as a trend over the number of students, because that was not measured.
- The deep dive has a table with three engines that answers whether a unique index would be enough. The third engine is only there, not on the overview.
- Every chart has a text or a table with the same numbers.

## Where the numbers come from

No measured number is typed into the page. This table is the contract for the tests. `demo/test/numbers.test.mjs` checks every number at the place where it stands, in both languages, and also fails for a number that it does not know.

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
| Students of every rush in the lecture halls | `phase-7b-rushes.json` | Runs without double clicks, `seats.mostStudentsInSection` |
| 96 and 0 of 100 smaller rushes | `phase-7b-rushes.json` | Runs without double clicks with `seats.studentsOverCapacity` above 0 |
| Violations of three engines, with and without double clicks | `phase-9b-rushes.json` | Sum of `report.violations` for each rule, and runs with any violation |
| Highest p95 of 162 and 214 ms | `phase-7b-load.json` | Highest `enrollment["p(95)"]` of each engine |
| Naive median lower in 6 of 6 runs | `phase-7b-load.json` | `enrollment.med`, run by run |
| 60 kills, 0 lost | `phase-4-crashes.json`, `phase-5a-queue.json` | Number of kills, sum of `lostEnrollments` |
| 55.5 seconds before the fix | `phase-5b-before.json` | Highest `enrollment.max` of the safe engine |
| 0.9 seconds after it | `phase-7b-load.json` | Highest `enrollment.max` of the safe engine |
| All SQL | Kotlin code of both engines | Text of the queries, read during the build |

## Accessibility and size

- Everything works with the keyboard, in the order of the page, with a visible focus.
- The contents bar never covers the control that has the focus.
- Every control has a name for screen readers. After a move in the replay, the moment and both counts are read aloud, but not at every step while it plays.
- Everything that a chart shows is also in a text or a table.
- Buttons and links are at least 44 pixels high on a phone, also links in a sentence, and links in a source line at least 24. A test checks this at 320, 360, and 390 pixels.
- On 1 January 2027, axe-core 4.14.1 found no violation on the four pages, at 1280 and at 390 pixels wide. It could not judge the contrast of text on a pattern, in the drawing of the parts, and on a hall. Calculated by hand, these are at least 7.9 to 1. An automatic check finds only a part of all problems, and no one has used the pages with a screen reader yet.
- The page does not scroll sideways from 320 to 1440 pixels. Only code and wide tables scroll inside their own box.
- With JavaScript turned off, the texts, the results, and the code are still there, and controls that would do nothing are hidden.
- Each page is at most 60 KB when compressed, without the font. This is one HTML file after gzip, with its styles, scripts, and recordings inside, and 1 KB is 1,000 bytes. The font, the logo as the icon of the tab, and the picture for shared links are not counted. A test checks every page.

## One-minute comprehension test

The test is done with real people and is never assumed to have passed. It happens twice: with the page of version 1.0.0 before Phase 8B is merged, and with the new page in Phase 8E. The owner reported on 29 December 2026 that the first test was done. The answer was not written down, so nobody can judge whether it passed. The test of the new page with a person has not been done yet.

1. Ask a person who does not know the project. They have not seen an earlier version of the page.
2. Open the page on their phone or on a laptop. Explain nothing.
3. After one minute, close it and ask: "What is this project about, and what is the difference between the two engines?"
4. Write the answer down word for word, with the date, the device, and the version of the page, but without the name.

**Passed** when the person says without help that both engines got the same requests, and that one of them accepted more than there were seats.

At least one person is needed, and three are better. All answers count, also the wrong ones. When the test fails, the condition stays open, and the page is changed and tested again with another person.

| Date | Page | Device | Answer | Passed |
| --- | --- | --- | --- | --- |
| Reported on 29 December 2026 | Version 1.0.0 | Not recorded | Done, says the owner. The answer was not recorded | Not judged |
| 1 January 2027 | Phase 8E, commit `4237960` | Recorded as a laptop | Evaluation by an AI (Claude), not by a person: "Proyek ini membandingkan dua mesin pendaftaran KRS saat 1.000 mahasiswa simulasi berebut kelas berisi 40 kursi. Kedua mesin mendapat permintaan yang sama, 100 kali. Mesin naif menghitung kursi dulu baru menyimpan, jadi pada 96 dari 100 serbuan ada mahasiswa yang diterima tanpa kursi. Mesin aman memeriksa dan mengambil kursi dalam satu perintah, jadi itu tidak pernah terjadi." | Not counted |
| Not done yet | The new page, with a person | – | Not done yet | Not done yet |

**Correction of 2 January 2027:** the answer of 1 January 2027 was written by an AI. It had already read the page, the code, and the condition for passing, so the answer says nothing about a new visitor and does not count. Until this correction, this document called it the answer of a person and marked it as passed. That was wrong. The same evaluation noted that the names of the engines were not on the first screen of a laptop. Since Phase 9A, they are.
