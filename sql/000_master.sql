-- =====================================================================
-- Bharat Education Center - 000_master.sql   (FULL database, one file)
-- Run once in Supabase > SQL Editor on an EMPTY database (or after 000_reset.sql).
-- Safe to run again: it only creates what is missing.  RLS is NOT in this file (see 003_rls.sql, run it last).
-- All times are timestamptz (stored UTC, shown in IST by the app). ist_today() = today in India.
-- =====================================================================

create or replace function public.ist_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- ---------- students ----------
create table if not exists students(
  id bigint generated always as identity primary key,
  name text not null, gender text, roll text, batch text,
  approved boolean default false,
  student_no bigint, student_code text,
  auth_uid uuid,
  deleted_at timestamptz, created_at timestamptz default now());
create unique index if not exists ux_student_no  on students(student_no);

create table if not exists student_claims(           -- secret token of a pending request (the app key cannot read it)
  student_id bigint primary key references students(id) on delete cascade,
  token text not null, created_at timestamptz default now());
create table if not exists student_batch_history(
  id bigint generated always as identity primary key,
  student_name text not null, from_batch text, to_batch text not null, reason text, changed_at timestamptz default now());
create table if not exists student_leaves(
  id bigint generated always as identity primary key,
  student_id bigint, student_name text, from_date date not null, to_date date,
  status text not null default 'pending', reason text, created_at timestamptz default now());

-- ---------- tests ----------
create table if not exists tests(
  id bigint generated always as identity primary key,
  title text not null, subject text, pass_mark integer default 50, time_limit smallint,
  negative numeric default 0, shuffle boolean default true,
  questions_json jsonb not null, deadline timestamptz, is_unlocked boolean default false, created_at timestamptz default now());
create table if not exists test_assignments(
  id bigint generated always as identity primary key,
  test_id text not null, target_type text not null check (target_type in ('batch','student')), target_value text not null,
  due_date date, created_at timestamptz default now());
create table if not exists results(
  id bigint generated always as identity primary key,
  student_name text not null, student_id bigint, test_name text not null, test_id text,
  score text not null, percentage numeric not null, grade text not null, status text not null,
  attempt integer default 1, time_taken integer, allow_retake boolean default false,
  wrong_answers_json jsonb, total_n integer, correct_n integer, wrong_n integer, skipped_n integer, created_at timestamptz default now());
create table if not exists retake_requests(
  id bigint generated always as identity primary key,
  student_name text not null, student_id bigint, test_name text not null, test_id text,
  status text default 'pending', created_at timestamptz default now());
create table if not exists attempt_details(
  id bigint generated always as identity primary key,
  student_name text, student_id bigint, test_name text, test_id text,
  question text, topic text, chosen text, correct text, result_id bigint, created_at timestamptz default now());

-- ---------- study material ----------
create table if not exists materials(
  id bigint generated always as identity primary key,
  title text, subject text, topic text default 'General', type text default 'text',
  url text, content text, file_path text, file_bytes bigint, sort_order integer default 0, created_at timestamptz default now());
create table if not exists reading_progress(
  id bigint generated always as identity primary key,
  student_name text not null, material_key text not null, page integer default 0, max_page integer default 0,
  pages_total integer, read_pages text, completed boolean default false, updated_at timestamptz default now(),
  unique(student_name, material_key));
create table if not exists material_highlights(
  id bigint generated always as identity primary key,
  student_name text not null, material_key text not null, page integer, kind text default 'text',
  anchor jsonb, color text, created_at timestamptz default now());

-- ---------- words, topics, daily plan ----------
create table if not exists word_topics(
  id bigint generated always as identity primary key,
  name text not null, parent_id bigint references word_topics(id) on delete cascade, created_at timestamptz default now());
create table if not exists words(
  id bigint generated always as identity primary key,
  topic_id bigint not null references word_topics(id) on delete cascade,
  sub_topic_id bigint references word_topics(id) on delete set null,
  word text not null, pron_gu text, meaning_gu text, example text, difficulty smallint default 1, audio_url text,
  active boolean default true, word_lc text generated always as (lower(btrim(word))) stored, created_at timestamptz default now());
do $$ begin
  create unique index if not exists ux_words on words(topic_id, word_lc);
exception when unique_violation then raise warning 'ux_words skipped: duplicate words exist in a topic. Remove the duplicates and run this file again (Excel import needs this index).';
end $$;
create table if not exists daily_settings(
  id bigint generated always as identity primary key,
  batch text not null unique, words_per_day integer not null default 5, revisions_per_day integer not null default 10,
  speaking_mode text, updated_at timestamptz default now());
create table if not exists topic_assignments(
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('words','task','test')),
  topic_id bigint references word_topics(id) on delete cascade, sub_topic_id bigint references word_topics(id) on delete set null,
  batch text default '*', student_name text, title text, instructions text, test_id text,
  due_date date, points integer default 10, seq integer default 0, created_at timestamptz default now());
create table if not exists assignment_status(
  assignment_id bigint not null references topic_assignments(id) on delete cascade, student_name text not null,
  status text default 'done', completed_at timestamptz, primary key(assignment_id, student_name));
create table if not exists word_progress(
  student_name text not null, word_id bigint not null references words(id) on delete cascade,
  state text not null default 'learning', passed_checks text[] default '{}', fail_count integer default 0,
  first_seen date, completed_at timestamptz, primary key(student_name, word_id));
create table if not exists word_checks(
  id bigint generated always as identity primary key,
  student_name text not null, word_id bigint references words(id) on delete cascade, kind text, passed boolean, created_at timestamptz default now());
create table if not exists student_points(
  id bigint generated always as identity primary key,
  student_name text not null, student_id bigint, reason text not null, code text not null, points integer not null,
  ref_id bigint not null default 0, created_at timestamptz default now());
create unique index if not exists ux_points on student_points(student_name, reason, code, ref_id);
create table if not exists topic_questions(
  id bigint generated always as identity primary key,
  topic_id bigint not null references word_topics(id) on delete cascade, sub_topic_id bigint references word_topics(id) on delete set null,
  question text not null, opts jsonb not null, ans integer not null default 0, explanation text, active boolean default true, created_at timestamptz default now());


-- ---------- subjects (Science, Maths ...) > chapter (root word_topics) > topic (child word_topics) ----------
create table if not exists subjects(
  id bigint generated always as identity primary key, name text not null unique, sort integer default 0, created_at timestamptz default now());
insert into subjects(name, sort) values ('Science', 1), ('Maths', 2), ('English', 3) on conflict (name) do nothing;
alter table word_topics add column if not exists subject_id bigint references subjects(id) on delete set null;
alter table word_topics add column if not exists sort integer default 0;
alter table word_topics add column if not exists status text default 'live';

-- ---------- sentences (Duolingo-style sentence builder), one list per topic ----------
create table if not exists sentences(
  id bigint generated always as identity primary key,
  topic_id bigint not null references word_topics(id) on delete cascade, sub_topic_id bigint references word_topics(id) on delete set null,
  text_en text not null, text_gu text, extra_words text, parts text,      -- extra_words: "go, at"   parts: "He=Subject | goes=Verb | to school=Place"
  note text, active boolean default true, text_lc text generated always as (lower(btrim(text_en))) stored, created_at timestamptz default now());
create unique index if not exists ux_sentences on sentences(topic_id, text_lc);
create table if not exists sentence_progress(
  student_name text not null, sentence_id bigint not null references sentences(id) on delete cascade,
  student_id bigint, correct integer default 0, wrong integer default 0, last_on date, primary key(student_name, sentence_id));

-- ---------- one row per student per day: hearts left (5 a day) + was the daily goal completed (streak = days in a row) ----------
create table if not exists learn_day(
  student_name text not null, student_id bigint, on_date date not null,
  hearts integer not null default 5, goal_done boolean not null default false, penalty boolean not null default false,
  primary key(student_name, on_date));


-- ---------- classes, attendance, revision (1/3/7/21) ----------
create table if not exists batch_schedule(
  id bigint generated always as identity primary key,
  batch text not null, weekdays int[] not null, start_time time not null, end_time time not null, teacher text, created_at timestamptz default now());
create table if not exists class_notices(
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('cancel','late','holiday','info')), batch text not null default '*',
  message text, from_date date not null, to_date date not null, new_time time, created_at timestamptz default now());
create table if not exists class_plan(
  id bigint generated always as identity primary key,
  batch text not null, on_date date not null,
  topic_id bigint references word_topics(id) on delete set null, sub_topic_id bigint references word_topics(id) on delete set null,
  note text, created_at timestamptz default now(), unique(batch, on_date));
create table if not exists attendance_sessions(
  id bigint generated always as identity primary key,
  batch text not null, on_date date not null,
  topic_id bigint references word_topics(id) on delete set null, sub_topic_id bigint references word_topics(id) on delete set null,
  taken_by text, teacher text, created_at timestamptz default now());
create unique index if not exists ux_att_sess on attendance_sessions(batch, on_date, topic_id);
create table if not exists attendance_records(
  id bigint generated always as identity primary key,
  session_id bigint not null references attendance_sessions(id) on delete cascade,
  student_name text not null, student_id bigint, present boolean not null default true, status text);
create table if not exists session_guests(
  id bigint generated always as identity primary key,
  session_id bigint not null references attendance_sessions(id) on delete cascade,
  student_name text not null, student_id bigint, reason text);
create table if not exists revision_schedule(
  id bigint generated always as identity primary key,
  student_name text not null, student_id bigint,
  topic_id bigint references word_topics(id) on delete set null, sub_topic_id bigint references word_topics(id) on delete set null,
  session_id bigint references attendance_sessions(id) on delete cascade,
  day_offset integer not null, due_date date not null, status text not null default 'pending', completed_at timestamptz);
create unique index if not exists ux_rev on revision_schedule(student_name, session_id, day_offset);
create table if not exists revision_attempts(
  id bigint generated always as identity primary key,
  student_name text not null, schedule_id bigint references revision_schedule(id) on delete set null,
  topic_id bigint references word_topics(id) on delete set null, question_ids bigint[] default '{}',
  correct integer, total integer, accuracy numeric, started_at timestamptz, finished_at timestamptz);

-- ---------- upgrade of an OLD database (does nothing on a new one) ----------
alter table students  add column if not exists auth_uid uuid;
alter table attendance_sessions add column if not exists started_at timestamptz default now();   -- attendance saved = class started
alter table tests add column if not exists topic text;   -- tests are grouped Chapter > Topic
-- deleting a chapter / topic must never be blocked by old attendance or revision records (they just lose the topic link)
alter table attendance_sessions alter column topic_id drop not null;
alter table revision_schedule   alter column topic_id drop not null;
alter table attendance_sessions drop constraint if exists attendance_sessions_topic_id_fkey, drop constraint if exists attendance_sessions_sub_topic_id_fkey;
alter table attendance_sessions add constraint attendance_sessions_topic_id_fkey foreign key (topic_id) references word_topics(id) on delete set null, add constraint attendance_sessions_sub_topic_id_fkey foreign key (sub_topic_id) references word_topics(id) on delete set null;
alter table revision_schedule drop constraint if exists revision_schedule_topic_id_fkey, drop constraint if exists revision_schedule_sub_topic_id_fkey;
alter table revision_schedule add constraint revision_schedule_topic_id_fkey foreign key (topic_id) references word_topics(id) on delete set null, add constraint revision_schedule_sub_topic_id_fkey foreign key (sub_topic_id) references word_topics(id) on delete set null;
alter table revision_attempts drop constraint if exists revision_attempts_topic_id_fkey;
alter table revision_attempts add constraint revision_attempts_topic_id_fkey foreign key (topic_id) references word_topics(id) on delete set null;
alter table materials add column if not exists file_path text;
alter table materials add column if not exists file_bytes bigint;
create unique index if not exists ux_students_auth on students(auth_uid);

-- ---------- student ID  BEC-0001 (given when a student is approved) ----------
create sequence if not exists student_no_seq;
create or replace function public.set_student_code() returns trigger language plpgsql as $$
begin
  if new.approved is true and new.student_no is null then new.student_no := nextval('student_no_seq'); end if;
  if new.student_no is not null and new.student_code is null then new.student_code := 'BEC-' || lpad(new.student_no::text, 4, '0'); end if;
  return new;
end $$;
drop trigger if exists trg_student_code on students;
create trigger trg_student_code before insert or update on students for each row execute function public.set_student_code();

-- ---------- login helpers ----------
create or replace function public.is_teacher() returns boolean language sql stable as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'teacher' $$;
create or replace function public.my_name() returns text language sql stable security definer set search_path = public as $$
  select name from students where auth_uid = auth.uid() and deleted_at is null limit 1 $$;
create or replace function public.my_id() returns bigint language sql stable security definer set search_path = public as $$
  select id from students where auth_uid = auth.uid() and deleted_at is null limit 1 $$;

create or replace function public.request_student(p_name text, p_gender text)
returns table(id bigint, token text) language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_tok text; n text := btrim(coalesce(p_name, ''));
begin
  if length(n) < 3 then raise exception 'Enter a name (at least 3 letters)'; end if;
  if p_gender not in ('Male', 'Female') then raise exception 'Select Male or Female'; end if;
  if exists (select 1 from students s where lower(btrim(s.name)) = lower(n) and s.deleted_at is null) then
    raise exception 'A student with this name already exists. Please tell your teacher.'; end if;
  v_tok := md5(random()::text || clock_timestamp()::text || n);
  insert into students(name, gender, approved) values (n, p_gender, false) returning students.id into v_id;
  insert into student_claims(student_id, token) values (v_id, v_tok);
  return query select v_id, v_tok;
end $$;
create or replace function public.student_status(p_id bigint, p_token text)
returns table(approved boolean, student_code text, batch text, rejected boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(s.approved, false), s.student_code, s.batch, s.deleted_at is not null
  from students s join student_claims c on c.student_id = s.id where s.id = p_id and c.token = p_token $$;
grant execute on function public.request_student(text, text), public.student_status(bigint, text),
  public.is_teacher(), public.my_name(), public.my_id(), public.ist_today() to anon, authenticated;
revoke all on student_claims from anon, authenticated;

-- ---------- student_id back-fill helper (run any time; fills only unique live names) ----------
create or replace function public.backfill_student_ids() returns void language plpgsql as $$
declare t text;
begin
  foreach t in array array['results','retake_requests','attempt_details','attendance_records','revision_schedule','student_points'] loop
    execute format($f$update public.%I x set student_id = s.id from (
        select lower(btrim(name)) k, min(id) id from public.students where deleted_at is null group by 1 having count(*)=1) s
      where x.student_id is null and lower(btrim(x.student_name)) = s.k$f$, t);
  end loop;
end $$;

-- ---------- monthly attendance register: one row per (day, student); mark P / A / T / L, H = holiday notice ----------
create or replace function public.attendance_register(p_batch text, p_month date)
returns table(on_date date, student_name text, mark text) language sql stable as $$
  with m as (select date_trunc('month', p_month)::date a, (date_trunc('month', p_month) + interval '1 month')::date b),
  stu as (select name from students where approved is true and deleted_at is null and coalesce(batch,'General') = p_batch),
  ses as (select s.id, s.on_date from attendance_sessions s, m where s.batch = p_batch and s.on_date >= m.a and s.on_date < m.b),
  rec as (
    select s.on_date, r.student_name,
           case when bool_or(coalesce(r.status, case when r.present then 'P' else 'A' end) = 'P') then 'P'
                when bool_or(coalesce(r.status, case when r.present then 'P' else 'A' end) = 'T') then 'T'
                when bool_or(coalesce(r.status, case when r.present then 'P' else 'A' end) = 'A') then 'A'
                else 'L' end mark
    from ses s join attendance_records r on r.session_id = s.id group by s.on_date, r.student_name),
  hol as (
    select distinct d::date as on_date from class_notices n, m, generate_series(greatest(n.from_date, m.a), least(n.to_date, m.b - 1), interval '1 day') d
    where n.kind = 'holiday' and (n.batch = '*' or n.batch = p_batch))
  select d.on_date, st.name, coalesce(rc.mark, case when h.on_date is not null then 'H' end)
  from (select on_date from ses union select on_date from hol) d
  cross join stu st
  left join rec rc on rc.on_date = d.on_date and lower(btrim(rc.student_name)) = lower(btrim(st.name))
  left join hol h on h.on_date = d.on_date
  order by d.on_date, st.name
$$;

-- ---------- views (names and columns exactly as the pages read them) ----------
create or replace view v_leaderboard as
select s.id as student_id, s.name as student_name, coalesce(s.batch,'General') as batch,
  coalesce((select sum(p.points) from student_points p where lower(btrim(p.student_name)) = lower(btrim(s.name))),0)::int as pts,
  (select count(*) from word_progress w where lower(btrim(w.student_name)) = lower(btrim(s.name)) and w.state='completed')::int as learned,
  (select count(*) from word_progress w where lower(btrim(w.student_name)) = lower(btrim(s.name)) and w.state='learning')::int as pending,
  coalesce((select round(avg(a.accuracy)) from revision_attempts a where lower(btrim(a.student_name)) = lower(btrim(s.name))),0)::int as retention
from students s where s.approved is true and s.deleted_at is null;

create or replace view v_revision_summary as
select student_name, count(*) filter (where status='done')::int as done,
  count(*) filter (where status <> 'done' and due_date < public.ist_today())::int as missed
from revision_schedule group by student_name;

create or replace view v_topic_perf as
select t.name as topic,
  (select count(*) from words w where w.topic_id = t.id and w.active is not false)::int as words,
  (select count(*) from word_progress p join words w on w.id = p.word_id where w.topic_id = t.id and p.state='completed')::int as learned,
  (select round(100.0 * count(*) filter (where c.passed) / nullif(count(*),0)) from word_checks c join words w on w.id = c.word_id where w.topic_id = t.id) as check_acc,
  (select round(avg(a.accuracy)) from revision_attempts a where a.topic_id = t.id) as rev_acc
from word_topics t where t.parent_id is null;

create or replace view v_subtopic_perf as
select c.name as chapter, t.name as topic,
  (select count(*) from words w where w.sub_topic_id = t.id and w.active is not false)::int as words,
  (select count(*) from word_progress p join words w on w.id = p.word_id where w.sub_topic_id = t.id and p.state='completed')::int as learned,
  (select round(100.0 * count(*) filter (where k.passed) / nullif(count(*),0)) from word_checks k join words w on w.id = k.word_id where w.sub_topic_id = t.id) as check_acc
from word_topics t join word_topics c on c.id = t.parent_id;

create or replace view v_weak_students as
select d.student_name, coalesce(nullif(btrim(t.subject),''), 'General') as chapter, coalesce(nullif(btrim(d.topic),''), 'General') as topic, count(*)::int as wrong
from attempt_details d left join tests t on t.id::text = d.test_id
where d.chosen is not null group by 1,2,3;

create or replace view v_weak_topics as
select coalesce(nullif(btrim(topic),''), 'General') as topic, count(*)::int as wrong
from attempt_details where chosen is not null group by 1 order by wrong desc;

create or replace view v_assignment_done as
select assignment_id, count(*)::int as done from assignment_status where status='done' group by assignment_id;

create or replace view v_table_sizes as
select relname::text as tbl, n_live_tup::bigint as rows, pg_total_relation_size(relid)::bigint as bytes
from pg_stat_user_tables where schemaname='public' order by bytes desc;

create or replace view v_storage_used as
select bucket_id, count(*)::int as files, coalesce(sum((metadata->>'size')::bigint),0)::bigint as bytes
from storage.objects group by bucket_id;

-- ---------- storage bucket for PDFs / images / audio ----------
insert into storage.buckets(id, name, public) values ('media','media', true) on conflict (id) do nothing;

notify pgrst, 'reload schema';

-- CHECK (all should run without error):
--   select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE';   -- 29
--   select * from attendance_register('General', current_date) limit 3;
--   select * from v_leaderboard limit 3;

-- (Phase 1) exact per-attempt counts. Safe to re-run on an existing database.
alter table results add column if not exists total_n integer, add column if not exists correct_n integer, add column if not exists wrong_n integer, add column if not exists skipped_n integer;
alter table attempt_details add column if not exists result_id bigint;
create index if not exists attempt_details_result_idx on attempt_details(result_id);
