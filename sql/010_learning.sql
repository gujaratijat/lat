-- =====================================================================
-- 010_learning.sql - Phase 2: daily goal, points rules, streak (+best), levels 1-6, leave requests.
-- Run AFTER 000_master.sql and BEFORE 003_rls.sql (003 stays last). Safe to run again.
-- Take a database backup first (Supabase > Database > Backups).
-- =====================================================================

-- 1) daily words goal: default 10 (the app never goes below 5)
alter table daily_settings alter column words_per_day set default 10;

-- 2) leave: a student asks (status stays 'pending'), the teacher approves, OR the teacher adds it directly ('approved')
alter table student_leaves add column if not exists kind text not null default 'student';   -- 'student' = asked by student, 'teacher' = set by teacher
alter table student_leaves add column if not exists decided_at timestamptz;
create or replace function public.guard_leave() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_teacher() then                        -- a student can only ADD a pending request for himself
    new.status := 'pending'; new.kind := 'student'; new.decided_at := null;
    new.student_name := public.my_name(); new.student_id := public.my_id();
  end if;
  if new.to_date is not null and new.to_date < new.from_date then raise exception 'To date is before From date'; end if;
  return new;
end $$;
drop trigger if exists trg_guard_leave on student_leaves;
create trigger trg_guard_leave before insert on student_leaves for each row execute function public.guard_leave();

-- 3) own daily goal (student or teacher sets it; minimum 5)
create table if not exists student_goal(
  student_name text primary key, words integer not null check (words between 5 and 100),
  set_by text not null default 'student', updated_at timestamptz default now());

-- 4) level 1-6 (teacher promotes by hand; the placement test writes the first level)
create table if not exists student_levels(
  student_name text primary key, level integer not null default 1 check (level between 1 and 6),
  set_by text not null default 'teacher', updated_at timestamptz default now());

-- 5) streak: current + best. counting_from = the day the -20 rule starts for this student (set on first open, so old days are never punished)
create table if not exists student_streak(
  student_name text primary key, student_id bigint,
  current integer not null default 0, best integer not null default 0, best_on date, last_day date,
  counting_from date not null default public.ist_today(), updated_at timestamptz default now());

-- 6) class board of best streaks
create or replace view v_streak_board as
select s.id as student_id, s.name as student_name, coalesce(s.batch,'General') as batch,
  case when k.last_day >= public.ist_today() - 1 then coalesce(k.current,0) else 0 end as current_streak,
  coalesce(k.best,0) as best_streak, k.best_on, coalesce(l.level,1) as level
from students s
left join student_streak k on lower(btrim(k.student_name)) = lower(btrim(s.name))
left join student_levels l on lower(btrim(l.student_name)) = lower(btrim(s.name))
where s.approved is true and s.deleted_at is null;
revoke all on v_streak_board from anon;
grant select on v_streak_board to authenticated;

-- 7) the total shown on the leaderboard never goes below 0 (same columns as before)
create or replace view v_leaderboard as
select s.id as student_id, s.name as student_name, coalesce(s.batch,'General') as batch,
  greatest(0, coalesce((select sum(p.points) from student_points p where lower(btrim(p.student_name)) = lower(btrim(s.name))),0))::int as pts,
  (select count(*) from word_progress w where lower(btrim(w.student_name)) = lower(btrim(s.name)) and w.state='completed')::int as learned,
  (select count(*) from word_progress w where lower(btrim(w.student_name)) = lower(btrim(s.name)) and w.state='learning')::int as pending,
  coalesce((select round(avg(a.accuracy)) from revision_attempts a where lower(btrim(a.student_name)) = lower(btrim(s.name))),0)::int as retention
from students s where s.approved is true and s.deleted_at is null;

-- 8) row level security for the new tables (teacher = everything, student = own rows)
do $$ declare t text; begin
  foreach t in array array['student_goal','student_levels','student_streak'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists p_teacher on public.%I', t);
    execute format('create policy p_teacher on public.%I for all to authenticated using (public.is_teacher()) with check (public.is_teacher())', t);
  end loop; end $$;
drop policy if exists p_own on student_goal;
create policy p_own on student_goal for all to authenticated using (student_name = public.my_name()) with check (student_name = public.my_name());
drop policy if exists p_own on student_streak;
create policy p_own on student_streak for all to authenticated using (student_name = public.my_name()) with check (student_name = public.my_name());
drop policy if exists p_own_r on student_levels;
create policy p_own_r on student_levels for select to authenticated using (student_name = public.my_name());
drop policy if exists p_own_i on student_levels;     -- first level from the placement test only; later changes are the teacher's
create policy p_own_i on student_levels for insert to authenticated with check (student_name = public.my_name() and set_by = 'placement');
