Bharat Education Center - Smart Learning Portal (full project)
================================================================
Folder = the whole site. GitHub repo: delete the OLD files (index.html, theme.css, pages.css, js/ folder) but KEEP bharat_logo.png,
then upload everything from this folder (index.html, theme.css, pages.css, js/). The folders sql/ and supabase/ are NOT for GitHub:
they are for Supabase (you paste them there). Same day you can still upload them, nothing secret is inside.

STEP 1  DATABASE  (Supabase > SQL Editor, run one file at a time, each must say "Success")
  A) Keep your data (recommended):        run sql/000_master.sql
  B) Completely clean start (deletes all data!): Database > Backups > take backup, run sql/000_reset.sql, then sql/000_master.sql
  Check: select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE';   -> 33 (new: subjects, sentences, sentence_progress, learn_day)

STEP 2  SUPABASE SETTINGS FOR PASSWORDS  (Authentication)
  - Sign In / Providers > Email: ON. "Confirm email": OFF.  Minimum password length: 6 (or more).
  - Sign In / Providers: "Allow new users to sign up" = OFF   (IMPORTANT. Accounts are made only by the portal, never by outsiders)
  - URL Configuration: Site URL = https://gujaratijat.github.io/lat/
  - Rate limits / Attack protection: leave default.   (Optional: tick "Prevent use of leaked passwords" if your plan has it.)

STEP 3  TEACHER LOGIN
  a) Authentication > Users > Add user > Create new user: your email + a strong password, tick "Auto Confirm User".
  b) SQL Editor: edit the email inside sql/001_teacher.sql and run it. The last line must show "role": "teacher".

STEP 4  SERVER FUNCTION (makes student passwords safely)
  Edge Functions: this portal calls the function named  swift-api  (set in js/config.js as FUNC). Paste supabase/functions/bec-auth/index.ts into it if not done.
  (If you ever use another name, change it in js/cloud.js and js/i18n.js: change CFG.FUNC in js/config.js.)
  Leave "Verify JWT" ON. No key to paste (Supabase gives the service key to the function by itself).

STEP 5  UPLOAD the site files to GitHub (see top). Open the site, press Ctrl+F5 once.

STEP 6  TEST (do all)
  - Teacher button > email + password > opens. Students tab > your students listed.
  - Students tab > key button for each student > set password (min 6) > tell them ID (BEC-0001 ...) + password.
  - Student opens site > Student Login (ID + password) > Daily / Study / Tests / Results work.
  - New student: "Send request to teacher" > teacher approves (batch) > student sets own password.

STEP 7  RLS (the lock) - ONLY after step 6 works for teacher AND one student:
  run sql/003_rls.sql.  Then test teacher + student again.  If anything breaks, the last lines of that file switch RLS off.

Rules built in: results/points saved with student ID, nothing like phone number stored, all dates in IST,
revision 1/3/7/21 days created when attendance (Present/Late) is saved, teacher password required for teacher pages.


WHAT IS NEW (Step 1-2)
  Teacher: Home (cloud circle, approvals once, batch-wise Today's classes), attendance per batch -> save = class started, Chapters (Subject > Chapter > Topic,
           words and sentences uploaded topic-wise from Excel), phone bottom bar + floating + button (Quick add), More sheet.
  Student: Home (hearts, streak, points, today's class, tasks), Learn tab (words, sentence builder, revision), instant right/wrong, 5 hearts a day,
           at 0 hearts -10 points, streak = days in a row with all daily tasks done.
  Excel templates: Chapters > open a topic > Words / Sentences > Template button (downloads the exact columns).
