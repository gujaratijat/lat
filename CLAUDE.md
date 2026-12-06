# Bharat Education Center – Smart Learning Portal

Owner: Vikrambhai Chaudhary (teacher: Chetan Soni), Deesa. User writes Hinglish/Hindi/Gujarati — reply in simple Hinglish.
Goal: students ko English bahut easy tarike se sikhana; teacher ke liye portal easy; professional Material 3 look.

## Stack
- Vanilla JS (classic scripts, no build step), static site on GitHub Pages: https://gujaratijat.github.io/lat/
- Supabase project `tnlaaamyepwdvylgispj` (URL/key in js/config.js), edge function `swift-api` (Verify JWT OFF) from supabase/functions/bec-auth/index.ts
- PWA (sw.js, manifest) + Android WebView project in android/

## Rules for code
- Top-level `const` objects (App, TA, TT, TM, TS, Learn, DB, P2, GM…) are NOT on `window`; check with `typeof X !== 'undefined'`.
- core.js exports `$,$$,esc,LS,ymd,ic,toast,dbHint,Sheet,dlg,holdReveal`.
- Brand: navy #1f3a73, gold #c8962e, font Anek Gujarati. UI = Material 3 (css/m3.css loads after pages.css). Every page must be responsive (phone/tablet/desktop), no overflow.
- New UI text needs Gujarati in js/i18n-p*.js.
- Bump the cache version in sw.js when css/js change.

## Points / rules
+15 per correct word, -5 wrong, -20 missed day; daily goal default 10 (min 5); streak breaks only if absent/not done without approved leave; holiday/approved leave = no penalty.

## SQL run order (Supabase SQL editor)
000_master → 010_learning → 011_courses → 012_slots → 013_games → 001_teacher (replace TEACHER-EMAIL-HERE twice) → 002_grants → 003_rls (always last). Only run files in sql/.

## Git workflow
- Work on a branch, commit small, push only when the user says so. `main` = live site.
- Commit messages in English, short.

## Known gaps
Pause-student is client-side only; leave deadline extension display-only; pending-leave count not on teacher home; AI feature and extra games deferred.
