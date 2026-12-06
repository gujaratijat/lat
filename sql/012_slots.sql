-- =====================================================================
-- 012_slots.sql - Phase 4: batch time slots + automatic test release after a class ends.
-- Run AFTER 000_master.sql and BEFORE 003_rls.sql (003 stays the last file). Safe to run again.
-- Back up first (Supabase > Database > Backups), then run the whole file in a new SQL Editor tab.
-- =====================================================================

-- 1) batch slots: named time windows the teacher creates (any number), e.g. 09:00-10:30, 11:00-12:30
create table if not exists batch_slots(
  id bigint generated always as identity primary key,
  name text not null, batch text,                        -- batch = optional link to a student batch (null = any batch)
  start_time time not null, end_time time not null,
  weekdays int[] not null default '{0,1,2,3,4,5,6}',     -- 0 = Sunday
  teacher text, active boolean not null default true, created_at timestamptz default now(),
  check (end_time > start_time));

-- 2) a class (attendance session) knows when it starts and ends (India time is stored as a normal timestamptz)
alter table attendance_sessions add column if not exists start_at timestamptz;
alter table attendance_sessions add column if not exists end_at   timestamptz;
alter table attendance_sessions add column if not exists slot_id  bigint references batch_slots(id) on delete set null;

-- 3) automatic assignments are marked, so they are never duplicated and never wiped by a manual "Assign to"
alter table test_assignments add column if not exists session_id bigint references attendance_sessions(id) on delete cascade;
alter table test_assignments add column if not exists source text;                  -- null = manual, 'auto' = released by a class
create unique index if not exists ux_ta_auto on test_assignments(test_id, target_type, target_value, session_id) where session_id is not null;

-- 4) the release function. Idempotent: running it any number of times never creates a duplicate.
--    For every class whose end time has passed (last 30 days) it assigns the tests of that chapter/topic
--    (tests.subject = chapter name, tests.topic = topic name) to the students who were Present (P) or Late (T).
--    A student on an APPROVED leave that day (status L) gets it too, but it shows from the day after the leave ends
--    (due_date = last leave day + 1) -> "carried forward". One automatic assignment per test per student.
create or replace function public.release_due_tests() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0;
begin
  with ses as (
    select s.id, s.on_date, s.topic_id, s.sub_topic_id from attendance_sessions s
    where s.end_at is not null and s.end_at <= now() and s.end_at > now() - interval '30 days' and s.topic_id is not null),
  nm as (
    select ses.*, lower(btrim(c.name)) as ch, lower(btrim(t.name)) as tp
    from ses join word_topics c on c.id = ses.topic_id left join word_topics t on t.id = ses.sub_topic_id),
  tst as (
    select nm.id as session_id, nm.on_date, te.id as test_id
    from nm join tests te on lower(btrim(te.subject)) = nm.ch and coalesce(te.is_unlocked, true)
                         and (nm.tp is null or lower(btrim(te.topic)) = nm.tp)),
  who as (
    select r.session_id, st.id as sid, st.name as sname,
           coalesce(r.status, case when r.present then 'P' else 'A' end) as stt
    from attendance_records r join students st
      on st.deleted_at is null and coalesce(st.approved, false)
     and (st.id = r.student_id or (r.student_id is null and lower(btrim(st.name)) = lower(btrim(r.student_name))))),
  pick as (
    select tst.session_id, tst.test_id, who.sid,
           case when who.stt = 'L' then (select coalesce(max(coalesce(l.to_date, tst.on_date)), tst.on_date) + 1 from student_leaves l
                                         where l.status = 'approved' and (l.student_id = who.sid or lower(btrim(l.student_name)) = lower(btrim(who.sname)))
                                           and l.from_date <= tst.on_date and (l.to_date is null or l.to_date >= tst.on_date))
                else tst.on_date end as due
    from tst join who on who.session_id = tst.session_id
    where who.stt in ('P', 'T')
       or (who.stt = 'L' and exists (select 1 from student_leaves l where l.status = 'approved'
              and (l.student_id = who.sid or lower(btrim(l.student_name)) = lower(btrim(who.sname)))
              and l.from_date <= tst.on_date and (l.to_date is null or l.to_date >= tst.on_date)))),
  one as (select distinct on (test_id, sid) * from pick order by test_id, sid, session_id)
  insert into test_assignments(test_id, target_type, target_value, due_date, session_id, source)
  select one.test_id::text, 'student', one.sid::text, one.due, one.session_id, 'auto' from one
  where not exists (select 1 from test_assignments x where x.test_id = one.test_id::text and x.target_type = 'student'
                    and x.target_value = one.sid::text and x.source = 'auto')
  on conflict (test_id, target_type, target_value, session_id) where session_id is not null do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.release_due_tests() from public, anon;
grant execute on function public.release_due_tests() to authenticated;

-- 5) row level security for the new table (same rules as 003_rls.sql: teacher = everything, student = read)
alter table batch_slots enable row level security;
drop policy if exists p_teacher on batch_slots;
create policy p_teacher on batch_slots for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists p_read on batch_slots;
create policy p_read on batch_slots for select to authenticated using (true);

-- 6) OPTIONAL: run the release every minute on the server (Database > Extensions > enable pg_cron first).
--    Without it the release happens whenever the teacher or any student has the portal open (every minute), which is enough.
-- select cron.schedule('release-due-tests', '* * * * *', $$select public.release_due_tests()$$);
-- to stop it later:  select cron.unschedule('release-due-tests');
