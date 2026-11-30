-- Reset a student's progress report.
--
-- Clears only the caller's learning_sessions rows (learning_session_sections
-- cascade). Test/paper attempts and their answers are intentionally kept, and
-- the profile/account is untouched.
--
-- Applied manually to the linked Supabase project after the v2 migration.

create or replace function public.reset_my_learning_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_deleted integer := 0;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  delete from public.learning_sessions where student_id = v_uid;
  get diagnostics v_deleted = row_count;

  return jsonb_build_object('deleted_sessions', v_deleted);
end;
$$;

revoke all on function public.reset_my_learning_stats() from public;
grant execute on function public.reset_my_learning_stats() to authenticated;
