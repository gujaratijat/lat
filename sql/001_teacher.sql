-- 001_teacher.sql - gives the teacher role to ONE login. Run once, after creating the user in Authentication > Users.
-- Put YOUR teacher email below.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"teacher"}'::jsonb
where email = 'TEACHER-EMAIL-HERE';
select email, raw_app_meta_data from auth.users where email = 'TEACHER-EMAIL-HERE';   -- must show "role": "teacher"
