-- =====================================================================
-- 003_rls.sql - ROW LEVEL SECURITY. Run LAST, only after teacher login AND a student login both work.
-- Rules:  teacher (role in login) = full access.   Student (logged in) = reads shared content, reads/writes only OWN rows.
--         Not logged in = nothing (except the 2 register functions).
-- If something breaks, run 003_rls_off.sql (bottom of this file) to switch RLS off again.
-- =====================================================================

-- 1) switch RLS on for every table
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop; end $$;

-- 2) teacher: everything
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('drop policy if exists p_teacher on public.%I', t);
    execute format('create policy p_teacher on public.%I for all to authenticated using (public.is_teacher()) with check (public.is_teacher())', t);
  end loop; end $$;

-- 3) student: shared content, read only
do $$ declare t text; begin
  foreach t in array array['tests','test_assignments','materials','word_topics','words','daily_settings','topic_assignments','topic_questions',
                           'batch_schedule','class_notices','class_plan','attendance_sessions','subjects','sentences'] loop
    execute format('drop policy if exists p_read on public.%I', t);
    execute format('create policy p_read on public.%I for select to authenticated using (true)', t);
  end loop; end $$;

-- 4) student: own row in students (read only)
drop policy if exists p_self on students;
create policy p_self on students for select to authenticated using (auth_uid = auth.uid());

-- 5) student: own rows, read + write (rows carry the student's name)
do $$ declare t text; begin
  foreach t in array array['word_progress','word_checks','student_points','assignment_status','reading_progress','material_highlights','revision_attempts','revision_schedule','sentence_progress','learn_day'] loop
    execute format('drop policy if exists p_own on public.%I', t);
    execute format('create policy p_own on public.%I for all to authenticated using (student_name = public.my_name()) with check (student_name = public.my_name())', t);
  end loop; end $$;

-- 6) student: own rows, add + read only (no edit / delete)
do $$ declare t text; begin
  foreach t in array array['results','retake_requests','attempt_details','student_leaves'] loop
    execute format('drop policy if exists p_own_r on public.%I', t);
    execute format('create policy p_own_r on public.%I for select to authenticated using (student_name = public.my_name())', t);
    execute format('drop policy if exists p_own_i on public.%I', t);
    execute format('create policy p_own_i on public.%I for insert to authenticated with check (student_name = public.my_name())', t);
  end loop; end $$;
-- the quiz clears "allow_retake" on the student's older result: allow that one edit, nothing else changes
drop policy if exists p_own_u on results;
create policy p_own_u on results for update to authenticated using (student_name = public.my_name()) with check (student_name = public.my_name());
create or replace function public.guard_results() returns trigger language plpgsql as $$
begin
  if not public.is_teacher() then
    new.student_name := old.student_name; new.test_name := old.test_name; new.test_id := old.test_id; new.score := old.score;
    new.percentage := old.percentage; new.grade := old.grade; new.status := old.status; new.attempt := old.attempt; new.student_id := old.student_id;
    new.allow_retake := false;     -- a student can only switch it OFF
  end if; return new;
end $$;
drop trigger if exists trg_guard_results on results;
create trigger trg_guard_results before update on results for each row execute function public.guard_results();

-- student: own attendance
drop policy if exists p_own_r on attendance_records;
create policy p_own_r on attendance_records for select to authenticated using (student_name = public.my_name());

-- 7) the secret-token table: nobody but the server
revoke all on student_claims from anon, authenticated;

-- 8) views: not for anon; teacher-only views return nothing to students
revoke all on v_leaderboard, v_revision_summary, v_topic_perf, v_subtopic_perf, v_weak_students, v_weak_topics, v_assignment_done, v_table_sizes, v_storage_used from anon;
grant select on v_leaderboard, v_revision_summary, v_topic_perf, v_subtopic_perf, v_weak_students, v_weak_topics, v_assignment_done, v_table_sizes, v_storage_used to authenticated;
create or replace view v_weak_students as
select d.student_name, coalesce(nullif(btrim(t.subject),''), 'General') as chapter, coalesce(nullif(btrim(d.topic),''), 'General') as topic, count(*)::int as wrong
from attempt_details d left join tests t on t.id::text = d.test_id
where d.chosen is not null and public.is_teacher() group by 1,2,3;
create or replace view v_weak_topics as
select coalesce(nullif(btrim(topic),''), 'General') as topic, count(*)::int as wrong
from attempt_details where chosen is not null and public.is_teacher() group by 1 order by wrong desc;
create or replace view v_revision_summary as
select student_name, count(*) filter (where status='done')::int as done,
  count(*) filter (where status <> 'done' and due_date < public.ist_today())::int as missed
from revision_schedule where public.is_teacher() group by student_name;
create or replace view v_table_sizes as
select relname::text as tbl, n_live_tup::bigint as rows, pg_total_relation_size(relid)::bigint as bytes
from pg_stat_user_tables where schemaname='public' and public.is_teacher() order by bytes desc;
create or replace view v_storage_used as
select bucket_id, count(*)::int as files, coalesce(sum((metadata->>'size')::bigint),0)::bigint as bytes
from storage.objects where public.is_teacher() group by bucket_id;
revoke all on v_leaderboard, v_revision_summary, v_topic_perf, v_subtopic_perf, v_weak_students, v_weak_topics, v_assignment_done, v_table_sizes, v_storage_used from anon;

-- 9) uploads (bucket "media"): everybody can read, only the teacher can upload / delete
drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select to anon, authenticated using (bucket_id = 'media');
drop policy if exists media_teacher on storage.objects;
create policy media_teacher on storage.objects for all to authenticated using (bucket_id = 'media' and public.is_teacher()) with check (bucket_id = 'media' and public.is_teacher());

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------
-- SWITCH RLS OFF AGAIN (emergency only) - run this block alone:
-- do $$ declare t text; begin for t in select tablename from pg_tables where schemaname='public' loop
--   execute format('alter table public.%I disable row level security', t); end loop; end $$;
-- ---------------------------------------------------------------------
