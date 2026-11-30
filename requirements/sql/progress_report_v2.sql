-- Progress report v2: session + section summaries instead of per-question rows.
--
-- The v1 event log (public.answer_events) stored one row per answered question,
-- which grows ~150M+ rows/year at 65k users. This migration stores one row per
-- completed session and one row per section within it. Every profile metric is
-- still derived server-side, so a tampered client cannot inflate correctness.
--
-- This migration is applied manually to the linked Supabase project.

-- ---------------------------------------------------------------------------
-- learning_sessions: one row per practice/mock/paper session
-- ---------------------------------------------------------------------------
create table if not exists public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  source text not null check (source in ('practice', 'mock', 'paper')),
  -- Correlates retries: practice/paper session UUID, or the attempt id.
  session_ref uuid not null,
  test_id uuid references public.tests(id) on delete set null,
  paper_id uuid references public.papers(id) on delete set null,
  subject_id integer references public.subjects(id) on delete set null,
  topic_id integer references public.topics(id) on delete set null,
  title text,
  total_questions integer not null default 0,
  attempted integer not null default 0,
  correct integer not null default 0,
  duration_seconds integer,
  answered_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  completed_at timestamp with time zone not null default now(),
  created_at timestamp with time zone not null default now()
);

create unique index if not exists learning_sessions_ref_key
  on public.learning_sessions (student_id, source, session_ref);
create index if not exists learning_sessions_student_day_idx
  on public.learning_sessions (student_id, answered_on);
create index if not exists learning_sessions_student_completed_idx
  on public.learning_sessions (student_id, completed_at desc);

-- ---------------------------------------------------------------------------
-- learning_session_sections: one row per section within a session
-- ---------------------------------------------------------------------------
create table if not exists public.learning_session_sections (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.learning_sessions(id) on delete cascade,
  -- Display/scoring bucket: 'Mathematics', 'English', 'General Knowledge', 'General', ...
  section_key text not null,
  subject_id integer references public.subjects(id) on delete set null,
  topic_id integer references public.topics(id) on delete set null,
  total_questions integer not null default 0,
  attempted integer not null default 0,
  correct integer not null default 0
);

create unique index if not exists learning_session_sections_key
  on public.learning_session_sections (session_id, section_key);
create index if not exists learning_session_sections_section_idx
  on public.learning_session_sections (section_key);
create index if not exists learning_session_sections_subject_idx
  on public.learning_session_sections (subject_id);

-- ---------------------------------------------------------------------------
-- RLS: students read only their own sessions; writes go through the RPC
-- ---------------------------------------------------------------------------
alter table public.learning_sessions enable row level security;
alter table public.learning_session_sections enable row level security;

drop policy if exists learning_sessions_select_own on public.learning_sessions;
create policy learning_sessions_select_own on public.learning_sessions
  for select to authenticated
  using (student_id = auth.uid());

drop policy if exists learning_session_sections_select_own on public.learning_session_sections;
create policy learning_session_sections_select_own on public.learning_session_sections
  for select to authenticated
  using (exists (
    select 1
      from public.learning_sessions s
     where s.id = learning_session_sections.session_id
       and s.student_id = auth.uid()
  ));

grant select on table public.learning_sessions to authenticated;
grant select on table public.learning_session_sections to authenticated;
grant select, insert, update, delete on table public.learning_sessions to postgres, service_role;
grant select, insert, update, delete on table public.learning_session_sections to postgres, service_role;

-- ---------------------------------------------------------------------------
-- record_learning_session: derive correctness + section aggregates server-side
-- ---------------------------------------------------------------------------
create or replace function public.record_learning_session(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_source text;
  v_session_ref uuid;
  v_test_id uuid;
  v_paper_id uuid;
  v_paper_attempt_id uuid;
  v_subject_id integer;
  v_topic_id integer;
  v_title text;
  v_duration integer;
  v_sections jsonb;
  v_session_id uuid;
  v_total integer := 0;
  v_attempted integer := 0;
  v_correct integer := 0;
  v_uuid_re text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'p_payload must be a jsonb object';
  end if;

  v_source := coalesce(nullif(p_payload ->> 'source', ''), 'practice');
  if v_source not in ('practice', 'mock', 'paper') then
    raise exception 'Invalid source %', v_source;
  end if;

  v_session_ref := case when (p_payload ->> 'session_ref') ~* v_uuid_re
                        then (p_payload ->> 'session_ref')::uuid else null end;
  v_test_id := case when (p_payload ->> 'test_id') ~* v_uuid_re
                    then (p_payload ->> 'test_id')::uuid else null end;
  v_paper_id := case when (p_payload ->> 'paper_id') ~* v_uuid_re
                     then (p_payload ->> 'paper_id')::uuid else null end;
  v_paper_attempt_id := case when (p_payload ->> 'paper_attempt_id') ~* v_uuid_re
                             then (p_payload ->> 'paper_attempt_id')::uuid else null end;
  v_subject_id := nullif(p_payload ->> 'subject_id', '')::integer;
  v_topic_id := nullif(p_payload ->> 'topic_id', '')::integer;
  v_title := nullif(btrim(coalesce(p_payload ->> 'title', '')), '');
  v_duration := nullif(p_payload ->> 'duration_seconds', '')::integer;

  if v_source = 'paper' then
    if v_paper_attempt_id is null then
      raise exception 'paper_attempt_id required for paper sessions';
    end if;
    if not exists (
      select 1 from public.paper_attempts pa
       where pa.id = v_paper_attempt_id and pa.student_id = v_uid
    ) then
      raise exception 'Paper attempt not found';
    end if;
    v_session_ref := v_paper_attempt_id;
    v_paper_id := coalesce(
      v_paper_id,
      (select pa.paper_id from public.paper_attempts pa where pa.id = v_paper_attempt_id)
    );
  end if;

  if v_session_ref is null then
    raise exception 'session_ref required';
  end if;

  -- Resolve every question to (section, answered, correct), then aggregate.
  with parsed as (
    select
      nullif(e ->> 'question_id', '')::uuid as question_id,
      case when jsonb_typeof(e -> 'selected_options') = 'array'
           then coalesce(
             (select array_agg(value) from jsonb_array_elements_text(e -> 'selected_options')),
             '{}'::text[]
           )
           else '{}'::text[] end as selected_vals
    from jsonb_array_elements(
           case when jsonb_typeof(p_payload -> 'questions') = 'array'
                then p_payload -> 'questions'
                else '[]'::jsonb end
         ) e
    where nullif(e ->> 'question_id', '') is not null
  ),
  scored as (
    select
      p.question_id,
      p.selected_vals,
      coalesce((
        select array_agg(o.id::text order by o.id::text)
          from public.question_options o
         where o.question_id = p.question_id
           and (o.id::text = any (p.selected_vals) or o.option_key = any (p.selected_vals))
      ), '{}'::text[]) as selected_ids,
      coalesce((
        select array_agg(o.id::text order by o.id::text)
          from public.question_options o
         where o.question_id = p.question_id and o.is_correct
      ), '{}'::text[]) as correct_ids
    from parsed p
  ),
  resolved as (
    -- practice / mock: answers come from the client, correctness is derived here
    select
      s.question_id,
      q.subject_id,
      q.topic_id,
      case when v_source = 'mock'
           then coalesce(ts.name, sub.name, 'General')
           else coalesce(sub.name, 'General') end as section_key,
      (cardinality(s.selected_ids) > 0) as has_answer,
      (cardinality(s.correct_ids) > 0 and s.selected_ids = s.correct_ids) as is_correct
    from scored s
    join public.questions q on q.id = s.question_id
    left join public.subjects sub on sub.id = q.subject_id
    left join public.test_questions tq
      on v_source = 'mock' and tq.test_id = v_test_id and tq.question_id = q.id
    left join public.test_sections ts on ts.id = tq.section_id
    where v_source in ('practice', 'mock')

    union all

    -- paper: authoritative per-question answers saved server-side
    select
      paa.question_id,
      q.subject_id,
      q.topic_id,
      coalesce(pq.section, sub.name, 'General') as section_key,
      (cardinality(coalesce(paa.selected_options, '{}'::text[])) > 0) as has_answer,
      coalesce(paa.is_correct, false) as is_correct
    from public.paper_attempt_answers paa
    join public.paper_attempts pa
      on pa.id = paa.attempt_id and pa.student_id = v_uid
    join public.questions q on q.id = paa.question_id
    left join public.paper_questions pq
      on pq.paper_id = pa.paper_id and pq.question_id = paa.question_id
    left join public.subjects sub on sub.id = q.subject_id
    where v_source = 'paper' and pa.id = v_paper_attempt_id
  )
  select jsonb_agg(jsonb_build_object(
           'section_key', section_key,
           'subject_id', subject_id,
           'topic_id', topic_id,
           'total_questions', total_questions,
           'attempted', attempted,
           'correct', correct
         ) order by section_key)
    into v_sections
    from (
      select
        section_key,
        case when count(distinct subject_id) = 1 then max(subject_id) end as subject_id,
        case when count(distinct topic_id) = 1 then max(topic_id) end as topic_id,
        count(*)::integer as total_questions,
        count(*) filter (where has_answer)::integer as attempted,
        count(*) filter (where is_correct)::integer as correct
      from resolved
      group by section_key
    ) sec;

  v_sections := coalesce(v_sections, '[]'::jsonb);

  select
    coalesce(sum((x ->> 'total_questions')::integer), 0),
    coalesce(sum((x ->> 'attempted')::integer), 0),
    coalesce(sum((x ->> 'correct')::integer), 0)
    into v_total, v_attempted, v_correct
    from jsonb_array_elements(v_sections) x;

  -- Upsert the session. Resubmits/retries replace the previous totals.
  insert into public.learning_sessions (
    student_id, source, session_ref, test_id, paper_id, subject_id, topic_id,
    title, total_questions, attempted, correct, duration_seconds, answered_on, completed_at
  ) values (
    v_uid, v_source, v_session_ref, v_test_id, v_paper_id, v_subject_id, v_topic_id,
    v_title, v_total, v_attempted, v_correct, v_duration,
    (now() at time zone 'Asia/Kolkata')::date, now()
  )
  on conflict (student_id, source, session_ref) do update set
    test_id = excluded.test_id,
    paper_id = excluded.paper_id,
    subject_id = excluded.subject_id,
    topic_id = excluded.topic_id,
    title = excluded.title,
    total_questions = excluded.total_questions,
    attempted = excluded.attempted,
    correct = excluded.correct,
    duration_seconds = excluded.duration_seconds,
    answered_on = excluded.answered_on,
    completed_at = excluded.completed_at
  returning id into v_session_id;

  delete from public.learning_session_sections where session_id = v_session_id;

  insert into public.learning_session_sections (
    session_id, section_key, subject_id, topic_id, total_questions, attempted, correct
  )
  select
    v_session_id,
    x ->> 'section_key',
    nullif(x ->> 'subject_id', '')::integer,
    nullif(x ->> 'topic_id', '')::integer,
    (x ->> 'total_questions')::integer,
    (x ->> 'attempted')::integer,
    (x ->> 'correct')::integer
  from jsonb_array_elements(v_sections) x;

  return jsonb_build_object('recorded', true, 'session_id', v_session_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- get_my_profile_stats: totals from session summaries
-- ---------------------------------------------------------------------------
create or replace function public.get_my_profile_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_levels integer[] := array[0, 500, 1500, 3000, 5000, 8000, 12000, 18000, 25000, 35000];
  v_names text[] := array['Recruit', 'Junior Cadet', 'Cadet', 'Senior Cadet',
                          'Champion', 'Hero', 'Legend', 'Master',
                          'Grandmaster', 'Sage'];
  v_attempted integer := 0;
  v_correct integer := 0;
  v_xp integer := 0;
  v_level integer := 1;
  v_level_name text := 'Recruit';
  v_level_floor integer := 0;
  v_next_xp integer;
  v_active_days integer := 0;
  v_streak integer := 0;
  v_longest integer := 0;
  v_today_attempted integer := 0;
  v_today_correct integer := 0;
  v_goal integer := 20;
  v_member_since date;
  i integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select coalesce(sum(attempted), 0)::integer, coalesce(sum(correct), 0)::integer
    into v_attempted, v_correct
    from public.learning_sessions
   where student_id = v_uid;

  v_xp := v_correct * 10;

  for i in reverse array_length(v_levels, 1)..1 loop
    if v_xp >= v_levels[i] then
      v_level := i;
      v_level_name := v_names[i];
      v_level_floor := v_levels[i];
      exit;
    end if;
  end loop;
  v_next_xp := case
    when v_level < array_length(v_levels, 1) then v_levels[v_level + 1]
    else null
  end;

  with active_days as (
    select distinct answered_on
      from public.learning_sessions
     where student_id = v_uid and attempted > 0
  ),
  grouped as (
    select answered_on,
           answered_on - (row_number() over (order by answered_on))::integer as grp
      from active_days
  ),
  islands as (
    select grp, max(answered_on) as end_on, count(*) as len
      from grouped
     group by grp
  )
  select
    (select count(*) from active_days),
    coalesce((select len from islands where end_on >= v_today - 1
               order by end_on desc limit 1), 0),
    coalesce((select max(len) from islands), 0)
    into v_active_days, v_streak, v_longest;

  select coalesce(sum(attempted), 0)::integer, coalesce(sum(correct), 0)::integer
    into v_today_attempted, v_today_correct
    from public.learning_sessions
   where student_id = v_uid and answered_on = v_today and attempted > 0;

  select coalesce(daily_goal, 20), preparation_start_date
    into v_goal, v_member_since
    from public.profiles
   where id = v_uid;

  return jsonb_build_object(
    'attempted', v_attempted,
    'correct', v_correct,
    'wrong', v_attempted - v_correct,
    'accuracy', case when v_attempted > 0
                     then round(100.0 * v_correct / v_attempted)::integer
                     else 0 end,
    'xp', v_xp,
    'level', v_level,
    'level_name', v_level_name,
    'level_floor', v_level_floor,
    'next_level_xp', v_next_xp,
    'xp_into_level', v_xp - v_level_floor,
    'xp_for_level', case when v_next_xp is null then null
                         else v_next_xp - v_level_floor end,
    'active_days', coalesce(v_active_days, 0),
    'streak', coalesce(v_streak, 0),
    'longest_streak', coalesce(v_longest, 0),
    'today_attempted', v_today_attempted,
    'today_correct', v_today_correct,
    'today_wrong', v_today_attempted - v_today_correct,
    'daily_goal', coalesce(v_goal, 20),
    'goal_met', v_today_attempted >= coalesce(v_goal, 20),
    'member_since', v_member_since
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- get_my_subject_stats: section accuracy + 7-day trend
-- ---------------------------------------------------------------------------
create or replace function public.get_my_subject_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with v as (
    select auth.uid() as uid,
           (now() at time zone 'Asia/Kolkata')::date as today
  ),
  agg as (
    select
      sec.section_key,
      (array_agg(distinct sec.subject_id) filter (where sec.subject_id is not null))[1] as subject_id,
      coalesce(sum(sec.attempted), 0)::integer as attempted,
      coalesce(sum(sec.correct), 0)::integer as correct,
      coalesce(sum(sec.attempted) filter (where s.answered_on >= v.today - 6), 0)::integer as recent_attempted,
      coalesce(sum(sec.correct) filter (where s.answered_on >= v.today - 6), 0)::integer as recent_correct,
      coalesce(sum(sec.attempted) filter (where s.answered_on between v.today - 13 and v.today - 7), 0)::integer as prior_attempted,
      coalesce(sum(sec.correct) filter (where s.answered_on between v.today - 13 and v.today - 7), 0)::integer as prior_correct
    from public.learning_session_sections sec
    join public.learning_sessions s on s.id = sec.session_id
    cross join v
    where s.student_id = v.uid
    group by sec.section_key
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', a.section_key,
    'subject_id', a.subject_id,
    'name', a.section_key,
    'attempted', a.attempted,
    'correct', a.correct,
    'wrong', a.attempted - a.correct,
    'accuracy', case when a.attempted > 0
                     then round(100.0 * a.correct / a.attempted)::integer else 0 end,
    'recent_accuracy', case when a.recent_attempted > 0
                     then round(100.0 * a.recent_correct / a.recent_attempted)::integer else null end,
    'prior_accuracy', case when a.prior_attempted > 0
                     then round(100.0 * a.prior_correct / a.prior_attempted)::integer else null end
  ) order by a.section_key), '[]'::jsonb)
  from agg a;
$$;

-- ---------------------------------------------------------------------------
-- get_my_daily_activity: calendar series including zero-activity days
-- ---------------------------------------------------------------------------
create or replace function public.get_my_daily_activity(p_days integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with v as (
    select auth.uid() as uid,
           (now() at time zone 'Asia/Kolkata')::date as today,
           greatest(1, least(coalesce(p_days, 30), 365)) as span
  ),
  days as (
    select generate_series(v.today - (v.span - 1), v.today, interval '1 day')::date as day, v.uid
    from v
  ),
  agg as (
    select answered_on as day,
           coalesce(sum(attempted), 0)::integer as attempted,
           coalesce(sum(correct), 0)::integer as correct
      from public.learning_sessions
     where student_id = (select uid from v)
       and answered_on >= (select today - (span - 1) from v)
     group by answered_on
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'date', to_char(d.day, 'YYYY-MM-DD'),
    'attempted', coalesce(a.attempted, 0),
    'correct', coalesce(a.correct, 0)
  ) order by d.day), '[]'::jsonb)
  from days d
  left join agg a on a.day = d.day;
$$;

-- ---------------------------------------------------------------------------
-- get_leaderboard: weekly / all-time, first name only, opt-out respected
-- ---------------------------------------------------------------------------
create or replace function public.get_leaderboard(
  p_period text default 'week',
  p_limit integer default 20
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with v as (
    select auth.uid() as uid,
           (now() at time zone 'Asia/Kolkata')::date as today,
           case when p_period = 'all' then null
                else (now() at time zone 'Asia/Kolkata')::date - 6 end as from_day,
           greatest(1, least(coalesce(p_limit, 20), 100)) as lim
  ),
  agg as (
    select
      e.student_id,
      coalesce(sum(e.attempted), 0)::integer as attempted,
      coalesce(sum(e.correct), 0)::integer as correct
    from public.learning_sessions e, v
    where e.student_id is not null
      and e.attempted > 0
      and (v.from_day is null or e.answered_on >= v.from_day)
    group by e.student_id
  ),
  ranked as (
    select
      a.student_id,
      a.attempted,
      a.correct,
      case when a.attempted > 0 then round(100.0 * a.correct / a.attempted)::integer else 0 end as accuracy,
      a.correct * 10 as xp,
      row_number() over (
        order by a.correct desc, a.attempted desc, a.student_id
      )::integer as rank_pos
    from agg a
    join public.profiles p on p.id = a.student_id
    where p.role = 'student'
      and p.is_active
      and p.show_on_leaderboard
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'rank', r.rank_pos,
    'display_name',
      case
        when p.full_name is null or btrim(p.full_name) = '' then 'Cadet'
        else split_part(btrim(p.full_name), ' ', 1)
             || case when position(' ' in btrim(p.full_name)) > 0
                     then ' ' || left(split_part(btrim(p.full_name), ' ', 2), 1) || '.'
                     else '' end
      end,
    'attempted', r.attempted,
    'correct', r.correct,
    'accuracy', r.accuracy,
    'xp', r.xp,
    'is_me', r.student_id = (select uid from v)
  ) order by r.rank_pos), '[]'::jsonb)
  from ranked r
  join public.profiles p on p.id = r.student_id
  where r.rank_pos <= (select lim from v)
     or r.student_id = (select uid from v);
$$;

-- ---------------------------------------------------------------------------
-- get_my_recent_sessions: recent tests with their per-section breakdown
-- ---------------------------------------------------------------------------
create or replace function public.get_my_recent_sessions(p_limit integer default 20)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with v as (
    select auth.uid() as uid,
           greatest(1, least(coalesce(p_limit, 20), 100)) as lim
  )
  select coalesce(jsonb_agg(entry order by sort_key desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', s.id,
      'source', s.source,
      'title', s.title,
      'test_id', s.test_id,
      'paper_id', s.paper_id,
      'attempted', s.attempted,
      'correct', s.correct,
      'total_questions', s.total_questions,
      'accuracy', case when s.attempted > 0
                       then round(100.0 * s.correct / s.attempted)::integer else 0 end,
      'duration_seconds', s.duration_seconds,
      'completed_at', s.completed_at,
      'answered_on', to_char(s.answered_on, 'YYYY-MM-DD'),
      'sections', coalesce((
        select jsonb_agg(jsonb_build_object(
          'section_key', sec.section_key,
          'attempted', sec.attempted,
          'correct', sec.correct,
          'total_questions', sec.total_questions,
          'accuracy', case when sec.attempted > 0
                           then round(100.0 * sec.correct / sec.attempted)::integer else 0 end
        ) order by sec.section_key)
        from public.learning_session_sections sec
        where sec.session_id = s.id
      ), '[]'::jsonb)
    ) as entry,
      s.completed_at as sort_key
    from public.learning_sessions s
    where s.student_id = (select uid from v)
      and s.attempted > 0
    order by s.completed_at desc
    limit (select lim from v)
  ) q;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.record_learning_session(jsonb) from public;
revoke all on function public.get_my_recent_sessions(integer) from public;

grant execute on function public.record_learning_session(jsonb) to authenticated;
grant execute on function public.get_my_recent_sessions(integer) to authenticated;
grant execute on function public.get_my_profile_stats() to authenticated;
grant execute on function public.get_my_subject_stats() to authenticated;
grant execute on function public.get_my_daily_activity(integer) to authenticated;
grant execute on function public.get_leaderboard(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Retire the per-question event log and legacy topic counters
-- ---------------------------------------------------------------------------
drop function if exists public.get_my_recent_answers(integer, boolean);
drop function if exists public.record_answer_events(jsonb);
drop table if exists public.answer_events;
-- Legacy table from the original schema; never written by the app.
drop table if exists public.student_topic_stats;
