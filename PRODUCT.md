# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Homeroom teachers (מחנכות ומחנכים) in an Israeli school, with low confidence in technology. They check ramzor on a phone in the few minutes between lessons, often standing in a corridor or the staff room, and on a laptop at home in the evening when they upload the week's files. Usually one teacher, one class of about 40 students; a class can have more than one user (a co-teacher, a coordinator), and a user can have more than one class.

A manager (מנהל/ת, e.g. the coordinator who set the school up) creates the users and decides who can use which class, and who has a school role.

The school's leadership and counselors (הנהלה, ייעוץ) see every class of the school, read only: the class picker lists them all, with "צפייה בלבד" on a class they don't teach. Their job: a look across the school, a student before a meeting with parents.

Their job: **"who needs my attention this week"**, then "what exactly happened with this student", so they can talk to the student or the parents.

## Product Purpose

Every week the school system exports three Excel files per class: green (praise), yellow (warning) and red (behavior event) marks per student, per lesson. Read raw, they are a wall of V marks. ramzor turns them into one calm screen: who is red, yellow or green this week, who improved or got worse, and one student's week and history on tap.

Success: a teacher opens the app between lessons and within seconds knows which students to look at, without reading a spreadsheet.

## Positioning

The status is the teacher's own rule, not the system's: thresholds the teacher sets (how many red marks make a student red) turn raw marks into a weekly traffic light. The mechanism is the traffic light itself (רמזור): a sign every Israeli child and adult reads instantly.

## Operating Context

- Input: three .xlsx exports per week, uploaded together (or one color at a time) on the class-management screen. Layout: A1 title `<class> - טבלת התנהגות שבועית - <color> - DD/MM/YYYY - DD/MM/YYYY`; row 3 headers; one student per row; `V` marks. Each color comes by day: a date column (`DD/MM/YYYY (א׳)`) followed by that day's lesson columns. A lesson on a day carries one mark, of one color. Green and yellow may also come as lesson numbers for the whole week with no day (the format of the first sample files); those marks keep no day.
- Files are parsed in the browser; only the parsed marks reach the database.
- Each teacher signs in with a username and password the owner creates. There is no open sign-up.
- Runs locally on the owner's laptop for now (Supabase in Docker); moves to shared hosting later.

## Capabilities and Constraints

- Screens: login, class view (the week at a glance), student view (week detail and history), marking (one lesson for the whole class), reports (daily: the whole class on one day; weekly: the whole class over the week; both downloadable as PDF and Word), class management (upload, weeks, thresholds, roster, account), and for managers only, users.
- Roles: a teacher reads and edits their own classes (as before). הנהלה and ייעוץ read every class and change nothing in a class they don't teach (no marking, uploads, day deletes, day colors or class management there); they may also teach a class of their own. A manager manages users, classes and roles; it is a separate permission that combines with either.
- Users and classes: no open sign-up. A manager creates a user (username, password, class, role; a school role needs no class) on the users screen, sets each user's role, gives and takes away classes, sets a new password and deletes users; the screen also lists who uses each class. Every user of a class sees and edits the same data. Someone with more than one class picks it in the app bar; the choice is remembered on the device.
- The class view opens on the current week, even before anything was saved for it (then it offers marking a lesson or uploading the files); the arrows move between it and the weeks that have data. The day report and the student view move only between weeks with data.
- Weekly or daily: the class and student views switch between the week and one chosen day. The daily class view lists each student's marks that day by lesson; the daily student view lists the day's lessons, each markable. The choice is remembered on the device.
- Marks come from the uploaded files or from the app. In the app a teacher gives a student one color per lesson (or clears it), either from the marking tab (pick day and lesson, then each student) or from a student's daily view. Each tap is saved at once. Marking a day in a week that was never uploaded creates that week with the latest class list; marking needs a class list, so the first week still comes from the files.
- Status rule: red when red marks ≥ `red_min_red` (default 3); otherwise yellow when red ≥ `yellow_min_red` (1) or yellow ≥ `yellow_min_yellow` (2); otherwise green. Per week.
- Lesson numbers are lesson hours. When a green or yellow export has no day, its lesson numbers count for the whole week.
- Lessons run 0 to 8 (0 is the early lesson, shown in tables only when someone was marked in it).
- Day color: each student's day gets a color from that day's marks by a separate daily rule (class management; defaults red from 2 red marks, yellow from 1 red or 1 yellow). The teacher can override it on the student's daily view; the override is kept and can be cleared back to automatic. A day with no marks in the class and no override has no color. It shows in the daily class list, as a summary column next to each day in the student's week grid, and in the day report.
- Day report: a student × lesson table for one day with each student's day color and totals per color; downloads as PDF (pages drawn in the browser) and Word (.docx, a real editable right-to-left table that also opens in Google Docs). Files are made on the device and sent nowhere.
- Absences: a student on the week's class list with no mark in a lesson the class had is absent (חיסור), and so is one the event detail marks absent. A lesson "took place" on a day when anyone in the class was marked in it, so a lesson nobody was marked in is nobody's absence; a week whose files had lessons without a day has none. Absences are counted apart from the colors: they change no status, and a student who missed the whole day has no day color (unless the teacher sets one). They show as chips in the daily class list, a count in the weekly list, "ח" in the student's week grid, "חיסור" on the student's daily lessons, cells and a total row in the day report, and in the statistics.
- Student statistics: the share of marked lessons in a chosen color (red by default), or the share of lessons held that were missed ("חיסור"), over a chosen range (last week, last month, 3 months, all time), with the other colors and the number of absences beside it, and a line over time (by day for a week, by week otherwise). A color's share counts only marked lessons; a period with no lessons has no point.
- Uploads come in most evenings, and no Excel changes saved data without the teacher's approval. Before saving, the upload is compared with what is saved, lesson by lesson: new marks are added without a question; marks already saved the same are left (the file may add the subject or a note); a different color, a saved mark the file lacks (on a day and of a kind the file covers), two colors for one lesson inside the file and a changed name are questions. Every question starts on what is saved, so saving without answers changes nothing that is there; "להשאיר הכל כמו באפליקציה" and "לקחת הכל מהקובץ" answer them all. An old no-day mark that the file dates gets its day. With no questions the preview is one line and "שמירה". If someone saved in between, the save stops and the comparison is shown again.
- Undo: every upload and every day delete can be undone from the toast ("ביטול") or from the weeks list, while it is the latest change.
- Deleting a day: from the daily class view ("מחיקת היום"), a sheet says exactly what goes (marks, students, colors, absences, app marks too); a box must be ticked before the red button works.
- The event detail ("פירוט אירועי התנהגות"): one row per event with its date, lesson, type, subject, teacher and a note, over any range of dates (it may span months; each event lands in its own week). ירוק, צהוב and אדום are marks, חיסור is an explicit absence (a lesson may have both: late); other types (חיזוק חיובי, הפרעה, איחור, …) are not read, and the preview says how many. It goes up alone. The student's daily view shows each lesson's subject, teacher and note; the day report and the shared day include the subject per lesson and the notes.
- Two more export formats. The weekly table ("טבלת התנהגות שבועית") has dates and lesson numbers. The per-subject summary ("ריכוז התנהגות לתלמיד") has a column per subject with each student's count ("ירוק: 2") and no dates, lesson numbers or ID numbers. It comes in two versions: with a title naming the color, or with no title (the header is the first row, the color is only in the cells, every subject of the class is listed alphabetically, and the sheet has no name). Either way it is one day (today by default, the teacher can change it), subjects take lessons in order (a count of N is N lessons), and the teacher can fix the order, a subject's number of lessons and where it starts before saving. Fewer lessons than marks, or deleting a subject, drops the extra marks (greens first). Subjects no one was marked in wait in a closed list and take no lessons.
- Parallel groups: a subject set "in parallel" to an earlier one shares its lessons (two groups); two columns of one subject (two teachers) where no student is marked in both are set so automatically. Groups may differ in length (one English group has lessons 1–2, the other only lesson 1): a student is expected only in their group's lessons, so the other group's lesson is not their absence; a student marked in no group is absent only in the lessons every group had.
- The class timetable: the lesson plan saved with an upload becomes the timetable of that weekday for the whole class (every teacher of it). The next upload of that weekday starts from it, so usually it's just "save". It holds subject names, never students. Students from a per-subject file are matched by name, and get their ID when a weekly file has it.
- Weekly report: on the reports tab ("דוחות", a יומי/שבועי switch). For the whole class, a row per student: each day's color (Sunday to Friday, and Saturday when something happened on it), the counts per color, the absences, the week's status and the change from last week; totals per color (students with that day color on each day, marks, students in that status) and of absences; the teachers' notes. Downloads as PDF and Word. For one student, the week as an image to share (the status, the summary, each day's lessons and day color, the notes) and as a one-page PDF: from the student's weekly view, from each row of the weekly class list, and from each row of the weekly report.
- Sharing a day: from the daily class list (an icon on each row) or the student's day, an image of that student's day (name, date, lesson chips, absences, day color) made on the device and handed to the phone's share sheet (WhatsApp); downloaded where the browser can't share files.
- Terminology: "סימון" (a mark), "שיעור" (lesson), "שבוע" (week, Sunday to Saturday), "הכיתה", "ניהול כיתה".

## Brand Commitments

- Name: ramzor (רמזור).
- Voice: calm, warm and trustworthy, never childish, never alarmist. Hebrew, gender-neutral and plural ("העלו", "בחרו"). Plain sentences, no jargon.

## Evidence on Hand

- `fixtures/*.xlsx`: invented students in the exact export layout (synthetic; for tests and the demo).
- Real exports exist but are personal data of minors and never enter the repository.
- The demo build (`pnpm dev:demo`) runs on invented sample data, labeled as a demo.

## Product Principles

1. Attention first: the screen answers "who needs me this week" before anything else.
2. Color is never the only signal: every status has a word and a distinct shape.
3. Privacy of minors: the national ID is used only to match students across weeks. It is never shown or logged, and the app sends no telemetry.
4. Nothing destructive without a second tap, and no upload silently erases another color.
5. Obvious over clever: one primary action per screen, big targets, plain words.

## Accessibility & Inclusion

- Hebrew, RTL throughout; numbers and dates isolated LTR (`.num`).
- WCAG AA contrast in light and dark, traffic-light colors included (yellow carries dark text).
- Base text 17–18px, tap targets at least 44px, works one-handed on a phone.
