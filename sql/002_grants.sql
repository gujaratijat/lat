-- =====================================================================
-- 002_grants.sql - table permissions (GRANT). Run AFTER 000, 010, 011, 012, 013 and BEFORE 003_rls.sql.
-- Why: new Supabase projects do NOT give logged-in users access to your tables automatically.
-- Without this you get "permission denied for table students / word_topics / ...".
-- Safe to run again any time (also after adding new tables).  RLS (003_rls.sql) still decides WHICH rows each person can see.
-- =====================================================================
grant usage on schema public to anon, authenticated, service_role;

-- logged-in users (teacher + students): RLS policies decide the rows
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- the Edge Function (swift-api) uses the service role: needs everything
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- not logged in: only the two register functions (nothing on tables)
revoke all on all tables in schema public from anon;
grant execute on function public.request_student(text, text), public.student_status(bigint, text) to anon;

-- the secret-token table: nobody but the server
revoke all on student_claims from authenticated;

-- tables created later get the same permissions automatically
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;

notify pgrst, 'reload schema';
