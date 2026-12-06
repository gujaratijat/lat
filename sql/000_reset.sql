-- =====================================================================
-- 000_reset.sql - DELETES EVERYTHING of the portal (all tables, views, functions). Data is lost.
-- Use only if you want a completely clean start. Take a backup first (Database > Backups).
-- Then run 000_master.sql.   (Login users in Authentication are NOT touched.)
-- =====================================================================
drop view if exists v_leaderboard, v_revision_summary, v_topic_perf, v_weak_students, v_weak_topics, v_assignment_done, v_table_sizes, v_storage_used cascade;
drop table if exists learn_day, sentence_progress, sentences, subjects, material_highlights, reading_progress, revision_attempts, revision_schedule, session_guests, attendance_records, attendance_sessions,
  class_plan, class_notices, batch_schedule, student_leaves, student_batch_history, student_claims, assignment_status, topic_assignments,
  word_checks, word_progress, student_points, topic_questions, daily_settings, words, word_topics, materials, attempt_details, retake_requests,
  results, test_assignments, tests, students,
  students_master, ai_questions, ai_cache, ai_usage, batches, chapters, study_materials, retest_history,
  student_auth, teacher_auth, student_controls, student_control_log, speaking_answers, word_checks_daily, student_archive cascade;
drop function if exists attendance_register(text, date), request_student(text, text), student_status(bigint, text), set_student_code(),
  backfill_student_ids(), is_teacher(), my_name(), my_id() cascade;
drop sequence if exists student_no_seq;
notify pgrst, 'reload schema';
