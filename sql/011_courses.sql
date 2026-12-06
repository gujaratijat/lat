-- NOTE: run 010_learning.sql BEFORE this file (student_levels is used by the placement trigger).
-- =====================================================================
-- 011_courses.sql  (Phase 3)  - run AFTER 000_master.sql and BEFORE 003_rls.sql.  Safe to run again.
-- Adds: student level / course / pause / placement flag, courses, placement tests (+ auto level),
--       cover checklist, recently-deleted bin (7 days) with restore.
-- Take a backup first (Supabase > Database > Backups) - see STEPS.txt.
-- =====================================================================

-- 1) students: level (1-6), course, pause, placement flag
alter table students add column if not exists level integer default 1;
alter table students add column if not exists course_id bigint;
alter table students add column if not exists paused boolean default false;
alter table students add column if not exists placement_done boolean default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'students_level_chk') then
    alter table students add constraint students_level_chk check (level between 1 and 6);
  end if;
end $$;

-- 2) courses  (a student with no course is in the default "Demo course")
create table if not exists courses(
  id bigint generated always as identity primary key,
  name text not null unique, note text, is_default boolean default false, sort_order integer default 0, created_at timestamptz default now());
insert into courses(name, is_default) values ('Demo course', true) on conflict (name) do nothing;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'students_course_fk') then
    alter table students add constraint students_course_fk foreign key (course_id) references courses(id) on delete set null;
  end if;
end $$;

-- 3) placement tests: tests.is_placement + level_bands = minimum % for Level 1..6
alter table tests add column if not exists is_placement boolean default false;
alter table tests add column if not exists level_bands jsonb default '[0,20,35,50,65,80]'::jsonb;

create or replace function public.apply_placement() returns trigger language plpgsql security definer set search_path = public as $$
declare t record; lv integer;
begin
  select is_placement, level_bands into t from tests where id::text = new.test_id;
  if t.is_placement is true then
    select greatest(1, count(*)) into lv from jsonb_array_elements_text(coalesce(t.level_bands, '[0,20,35,50,65,80]'::jsonb)) b where new.percentage >= b::numeric;
    update students set level = least(6, lv), placement_done = true
     where (new.student_id is not null and id = new.student_id) or (new.student_id is null and lower(name) = lower(new.student_name));
    -- the level shown in the app lives in student_levels (010_learning.sql): keep both in step
    insert into student_levels(student_name, level, set_by, updated_at) values (new.student_name, least(6, lv), 'placement', now())
      on conflict (student_name) do update set level = excluded.level, set_by = 'placement', updated_at = now();
  end if;
  return new;
end $$;
drop trigger if exists trg_apply_placement on results;
create trigger trg_apply_placement after insert on results for each row execute function public.apply_placement();

-- 4) teacher's "topics to cover" checklist (per student, per topic)
create table if not exists cover_checklist(
  student_name text not null, topic text not null, done boolean default false, updated_at timestamptz default now(),
  primary key (student_name, topic));

-- 5) recently deleted bin (tests; students use students.deleted_at). Rows older than 7 days are purged by the app.
create table if not exists deleted_items(
  id bigint generated always as identity primary key,
  kind text not null, label text, payload jsonb not null, extra jsonb, deleted_at timestamptz default now());

create or replace function public.restore_deleted(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare d record;
begin
  if not public.is_teacher() then raise exception 'Only the teacher can restore'; end if;
  select * into d from deleted_items where id = p_id; if not found then raise exception 'Item not found'; end if;
  if d.kind = 'test' then
    insert into tests overriding system value select * from jsonb_populate_record(null::tests, d.payload) on conflict (id) do nothing;
    if d.extra is not null and jsonb_typeof(d.extra) = 'array' and jsonb_array_length(d.extra) > 0 then
      insert into test_assignments overriding system value select * from jsonb_populate_recordset(null::test_assignments, d.extra) on conflict (id) do nothing;
    end if;
  end if;
  delete from deleted_items where id = p_id;
end $$;

-- 6) RLS for the new tables (003_rls.sql re-applies the teacher rule to everything when you run it last)
alter table courses enable row level security;
alter table cover_checklist enable row level security;
alter table deleted_items enable row level security;
drop policy if exists p_teacher on courses;   create policy p_teacher on courses for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists p_teacher on cover_checklist; create policy p_teacher on cover_checklist for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists p_teacher on deleted_items;   create policy p_teacher on deleted_items for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists p_read on courses; create policy p_read on courses for select to authenticated using (true);
