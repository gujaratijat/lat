-- =====================================================================
-- 013_games.sql - Phase 5: multiplayer word games (rooms). Safe to run again.
-- Order: 000_master.sql  ->  this file  ->  003_rls.sql (always LAST).
-- All times are timestamptz (UTC inside, shown as IST by the app).
-- After running this file: Supabase > Database > Replication (Realtime) is enabled for games + game_players by the last
-- block below. If that block shows a warning, switch the two tables on by hand (Database > Publications > supabase_realtime).
-- =====================================================================

create table if not exists games(
  id bigint generated always as identity primary key,
  title text,
  kind text not null check (kind in ('gap','meaning','listen')),
  topic_id bigint references word_topics(id) on delete set null,
  sub_topic_id bigint references word_topics(id) on delete set null,
  topic_name text,
  qn integer not null,
  questions jsonb not null,                      -- [{k,q,hint,opts:[..3],a:index,wid,word,audio}]
  end_mode text not null default 'time' check (end_mode in ('time','first3')),
  time_limit_sec integer,                        -- used when end_mode = 'time'
  status text not null default 'waiting' check (status in ('waiting','live','ended')),
  started_at timestamptz, ends_at timestamptz, ended_at timestamptz, end_reason text,
  created_by text, created_at timestamptz default now());

create table if not exists game_players(
  game_id bigint not null references games(id) on delete cascade,
  student_id bigint not null references students(id) on delete cascade,
  student_name text not null,
  answered integer not null default 0, correct integer not null default 0, wrong integer not null default 0, score integer not null default 0,
  finished_at timestamptz, perfect_at timestamptz, last_at timestamptz,
  joined_at timestamptz default now(),
  primary key(game_id, student_id));
create index if not exists ix_game_players_student on game_players(student_id);

-- ---------- helpers ----------
create or replace function public.game_now() returns timestamptz language sql stable as $$ select now() $$;

create or replace function public.in_game(p_game bigint) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from game_players where game_id = p_game and student_id = public.my_id()) $$;

-- teacher starts the room: server clock decides start + end
create or replace function public.game_start(p_game bigint) returns games language plpgsql security definer set search_path = public as $$
declare g games;
begin
  if not public.is_teacher() then raise exception 'Only the teacher can start a game'; end if;
  update games set status = 'live', started_at = now(),
         ends_at = now() + make_interval(secs => case when end_mode = 'time' then coalesce(time_limit_sec, 180) else 1800 end)   -- first3 mode: safety stop after 30 min
   where id = p_game and status = 'waiting' returning * into g;
  if g.id is null then select * into g from games where id = p_game; end if;
  return g;
end $$;

-- ends the room: anybody in it may call this once the time is over; the teacher may end it any time
create or replace function public.game_end(p_game bigint, p_reason text default 'time') returns games language plpgsql security definer set search_path = public as $$
declare g games;
begin
  select * into g from games where id = p_game;
  if g.id is null then return g; end if;
  if g.status = 'live' and (public.is_teacher() or (g.ends_at is not null and now() >= g.ends_at and public.in_game(p_game))) then
    update games set status = 'ended', ended_at = least(now(), coalesce(ends_at, now())),
           end_reason = case when public.is_teacher() and (ends_at is null or now() < ends_at) then 'teacher' else 'time' end
     where id = p_game returning * into g;
  end if;
  return g;
end $$;

-- a student may only move his OWN row forward by one question at a time, and only while the room is live
create or replace function public.game_player_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare g games;
begin
  if public.is_teacher() then return new; end if;
  select * into g from games where id = old.game_id;
  if g.status <> 'live' or (g.ends_at is not null and now() >= g.ends_at) then return old; end if;   -- frozen: the result stays as it was at the end
  new.game_id := old.game_id; new.student_id := old.student_id; new.student_name := old.student_name; new.joined_at := old.joined_at;
  if new.answered < old.answered or new.answered > old.answered + 1 or new.answered > g.qn then return old; end if;
  if new.correct < old.correct or (new.correct - old.correct) > (new.answered - old.answered) or new.correct > new.answered then return old; end if;
  new.wrong := new.answered - new.correct; new.score := new.correct * 10; new.last_at := now();
  if new.answered >= g.qn then new.finished_at := coalesce(old.finished_at, now()); end if;
  if new.answered >= g.qn and new.wrong = 0 then new.perfect_at := coalesce(old.perfect_at, now()); end if;
  return new;
end $$;
drop trigger if exists trg_game_player_guard on game_players;
create trigger trg_game_player_guard before update on game_players for each row execute function public.game_player_guard();

-- after a student's update: "first 3 perfect" (or everybody finished) ends the room
create or replace function public.game_player_after() returns trigger language plpgsql security definer set search_path = public as $$
declare g games; np int; nperfect int; nfin int;
begin
  select * into g from games where id = new.game_id;
  if g.status <> 'live' then return null; end if;
  select count(*), count(perfect_at), count(finished_at) into np, nperfect, nfin from game_players where game_id = new.game_id;
  if g.end_mode = 'first3' and nperfect >= least(3, np) then
    update games set status = 'ended', ended_at = now(), end_reason = 'first3' where id = new.game_id;
  elsif nfin >= np then
    update games set status = 'ended', ended_at = now(), end_reason = 'all' where id = new.game_id;
  end if;
  return null;
end $$;
drop trigger if exists trg_game_player_after on game_players;
create trigger trg_game_player_after after update on game_players for each row execute function public.game_player_after();

grant execute on function public.game_now(), public.in_game(bigint), public.game_start(bigint), public.game_end(bigint, text) to authenticated;

-- ---------- security (same rules as 003_rls.sql: teacher = everything, student = only the rooms he is in) ----------
alter table games enable row level security;
alter table game_players enable row level security;
drop policy if exists p_teacher on games;
create policy p_teacher on games for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists p_teacher on game_players;
create policy p_teacher on game_players for all to authenticated using (public.is_teacher()) with check (public.is_teacher());
drop policy if exists p_in_game on games;
create policy p_in_game on games for select to authenticated using (public.in_game(id));
drop policy if exists p_in_game on game_players;
create policy p_in_game on game_players for select to authenticated using (public.in_game(game_id));
drop policy if exists p_own_move on game_players;
create policy p_own_move on game_players for update to authenticated using (student_id = public.my_id()) with check (student_id = public.my_id());

-- ---------- live updates (Realtime) ----------
do $$ begin
  alter publication supabase_realtime add table public.games;
exception when duplicate_object then null; when undefined_object then raise warning 'publication supabase_realtime not found: switch Realtime on for games by hand';
end $$;
do $$ begin
  alter publication supabase_realtime add table public.game_players;
exception when duplicate_object then null; when undefined_object then raise warning 'publication supabase_realtime not found: switch Realtime on for game_players by hand';
end $$;

notify pgrst, 'reload schema';
