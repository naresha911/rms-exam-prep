-- Profile v1: canonical answer activity + server-derived progress.
--
-- Every flow (practice, mock, paper) records answered questions into
-- public.answer_events. All profile metrics (XP, level, streak, active days,
-- today's progress, subject performance, mistakes, leaderboard) are derived
-- from this one table so numbers agree everywhere and survive reinstall.
--
-- Correctness is computed here, not trusted from the client.

-- ---------------------------------------------------------------------------
-- profiles: goal, start date, leaderboard visibility
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists daily_goal integer not null default 20,
  add column if not exists preparation_start_date date
    not null default (now() at time zone 'Asia/Kolkata')::date,
  add column if not exists show_on_leaderboard boolean not null default true;

-- ---------------------------------------------------------------------------
-- answer_events: append-only log of every answered question
-- ---------------------------------------------------------------------------
create table if not exists public.answer_events (
  id uuid not null default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  topic_id integer references public.topics(id) on delete set null,
  subject_id integer references public.subjects(id) on delete set null,
  source text not null check (source in ('practice', 'mock', 'paper')),
  -- Session/attempt identity. Dedupes re-sends and resumed sessions.
  source_ref uuid,
  is_correct boolean not null default false,
  selected_options text[] not null default '{}',
  answered_on date not null default (now() at time zone 'Asia/Kolkata')::date,
  created_at timestamp with time zone not null default now(),
  constraint answer_events_pkey primary key (id)
);

-- A question counts at most once per session, so replays cannot inflate stats.
create unique index if not exists answer_events_session_question_key
  on public.answer_events (student_id, source, source_ref, question_id)
  where source_ref is not null;

create index if not exists answer_events_student_created_idx
  on public.answer_events (student_id, created_at desc);
create index if not exists answer_events_student_day_idx
  on public.answer_events (student_id, answered_on);
create index if not exists answer_events_student_subject_idx
  on public.answer_events (student_id, subject_id);
create index if not exists answer_events_student_topic_idx
  on public.answer_events (student_id, topic_id);
create index if not exists answer_events_student_correct_idx
  on public.answer_events (student_id, is_correct);

alter table public.answer_events enable row level security;

-- Students read only their own events. Inserts go through the RPC below.
drop policy if exists answer_events_select_own on public.answer_events;
create policy answer_events_select_own on public.answer_events
  for select to authenticated
  using (student_id = auth.uid());

-- ---------------------------------------------------------------------------
-- record_answer_events: bulk, idempotent, server-computed correctness
-- ---------------------------------------------------------------------------
create or replace function public.record_answer_events(p_events jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_recorded integer := 0;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    raise exception 'p_events must be a jsonb array';
  end if;

  with parsed as (
    select
      nullif(e ->> 'question_id', '')::uuid as question_id,
      case
        when jsonb_typeof(e -> 'selected_options') = 'array'
          then coalesce(
            (select array_agg(value)
               from jsonb_array_elements_text(e -> 'selected_options')),
            '{}'::text[]
          )
        else '{}'::text[]
      end as selected_vals,
      coalesce(nullif(e ->> 'source', ''), 'practice') as source,
      -- Invalid/blank source_ref must not abort the whole batch.
      case
        when e ->> 'source_ref' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          then (e ->> 'source_ref')::uuid
        else null
      end as source_ref
    from jsonb_array_elements(p_events) e
    where nullif(e ->> 'question_id', '') is not null
  ),
  scored as (
    select
      p.question_id,
      p.selected_vals,
      p.source,
      p.source_ref,
      q.subject_id,
      q.topic_id,
      coalesce((
        select array_agg(o.id::text order by o.id::text)
          from public.question_options o
         where o.question_id = p.question_id
           and (o.id::text = any (p.selected_vals) or o.option_key = any (p.selected_vals))
      ), '{}'::text[]) as selected_ids,
      coalesce((
        select array_agg(o.id::text order by o.id::text)
          from public.question_options o
         where o.question_id = p.question_id
           and o.is_correct
      ), '{}'::text[]) as correct_ids
    from parsed p
    join public.questions q on q.id = p.question_id
  )
  insert into public.answer_events (
    student_id, question_id, topic_id, subject_id, source, source_ref,
    is_correct, selected_options, answered_on
  )
  select
    v_uid,
    s.question_id,
    s.topic_id,
    s.subject_id,
    s.source,
    s.source_ref,
    (cardinality(s.correct_ids) > 0 and s.selected_ids = s.correct_ids),
    s.selected_vals,
    (now() at time zone 'Asia/Kolkata')::date
  from scored s
  where s.source in ('practice', 'mock', 'paper')
  on conflict do nothing;

  get diagnostics v_recorded = row_count;
  return jsonb_build_object('recorded', v_recorded);
end;
$$;

-- ---------------------------------------------------------------------------
-- get_my_profile_stats: one payload for the profile hero + stat strip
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

  select count(*), count(*) filter (where is_correct)
    into v_attempted, v_correct
    from public.answer_events
   where student_id = v_uid;

  -- XP is derived, never stored: 10 per correct answer.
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

  -- Streak: gaps and islands over distinct active days. Yesterday still counts,
  -- so a soldier who has not studied yet today keeps yesterday's streak.
  with active_days as (
    select distinct answered_on
      from public.answer_events
     where student_id = v_uid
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

  select count(*), count(*) filter (where is_correct)
    into v_today_attempted, v_today_correct
    from public.answer_events
   where student_id = v_uid and answered_on = v_today;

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
-- get_my_subject_stats: per-subject accuracy + 7-day trend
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
      e.subject_id,
      count(*)::integer as attempted,
      count(*) filter (where e.is_correct)::integer as correct,
      count(*) filter (where e.answered_on >= v.today - 6)::integer as recent_attempted,
      count(*) filter (where e.is_correct and e.answered_on >= v.today - 6)::integer as recent_correct,
      count(*) filter (where e.answered_on between v.today - 13 and v.today - 7)::integer as prior_attempted,
      count(*) filter (where e.is_correct and e.answered_on between v.today - 13 and v.today - 7)::integer as prior_correct
    from public.answer_events e, v
    where e.student_id = v.uid
      and e.subject_id is not null
    group by e.subject_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'subject_id', a.subject_id,
    'name', s.name,
    'attempted', a.attempted,
    'correct', a.correct,
    'wrong', a.attempted - a.correct,
    'accuracy', case when a.attempted > 0
                     then round(100.0 * a.correct / a.attempted)::integer else 0 end,
    'recent_accuracy', case when a.recent_attempted > 0
                     then round(100.0 * a.recent_correct / a.recent_attempted)::integer else null end,
    'prior_accuracy', case when a.prior_attempted > 0
                     then round(100.0 * a.prior_correct / a.prior_attempted)::integer else null end
  ) order by s.name), '[]'::jsonb)
  from agg a
  join public.subjects s on s.id = a.subject_id;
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
           count(*)::integer as attempted,
           count(*) filter (where is_correct)::integer as correct
      from public.answer_events
     where student_id = (select uid from v)
       -- Bound the scan to the requested window instead of all history.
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
-- get_my_recent_answers: reuses the mistakes screen
-- ---------------------------------------------------------------------------
create or replace function public.get_my_recent_answers(
  p_limit integer default 50,
  p_only_wrong boolean default false
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with v as (
    select auth.uid() as uid,
           greatest(1, least(coalesce(p_limit, 50), 200)) as lim
  )
  select coalesce(jsonb_agg(entry order by (entry ->> 'answered_at') desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', e.id,
      'question_id', e.question_id,
      'subject_id', e.subject_id,
      'subject_name', coalesce(s.name, 'General'),
      'topic_id', e.topic_id,
      'topic_name', coalesce(t.name, 'General'),
      'is_correct', e.is_correct,
      'selected_options', e.selected_options,
      'answered_at', e.created_at,
      'question_text', (
        select qt.question_text from public.question_translations qt
         where qt.question_id = e.question_id and qt.language_code = 'en' limit 1
      ),
      'explanation', (
        select qt.explanation from public.question_translations qt
         where qt.question_id = e.question_id and qt.language_code = 'en' limit 1
      ),
      'correct_answer', (
        select string_agg(o.option_key, ', ' order by o.option_key)
          from public.question_options o
         where o.question_id = e.question_id and o.is_correct
      )
    ) as entry
    from public.answer_events e
    left join public.subjects s on s.id = e.subject_id
    left join public.topics t on t.id = e.topic_id
    where e.student_id = (select uid from v)
      and (not coalesce(p_only_wrong, false) or e.is_correct = false)
    order by e.created_at desc
    limit (select lim from v)
  ) q;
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
           case when p_period = 'all' then null else (now() at time zone 'Asia/Kolkata')::date - 6 end as from_day,
           greatest(1, least(coalesce(p_limit, 20), 100)) as lim
  ),
  agg as (
    select
      e.student_id,
      count(*)::integer as attempted,
      count(*) filter (where e.is_correct)::integer as correct
    from public.answer_events e, v
    where e.student_id is not null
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
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.record_answer_events(jsonb) from public;
revoke all on function public.get_my_profile_stats() from public;
revoke all on function public.get_my_subject_stats() from public;
revoke all on function public.get_my_daily_activity(integer) from public;
revoke all on function public.get_my_recent_answers(integer, boolean) from public;
revoke all on function public.get_leaderboard(text, integer) from public;

grant execute on function public.record_answer_events(jsonb) to authenticated;
grant execute on function public.get_my_profile_stats() to authenticated;
grant execute on function public.get_my_subject_stats() to authenticated;
grant execute on function public.get_my_daily_activity(integer) to authenticated;
grant execute on function public.get_my_recent_answers(integer, boolean) to authenticated;
grant execute on function public.get_leaderboard(text, integer) to authenticated;

grant select on table public.answer_events to authenticated;

-- Supabase's default grants for new tables.
grant select, insert, update, delete on table public.answer_events to postgres, service_role;
