# Activity Tracking — Technical Paper

**Status:** Superseded for storage by `requirements/progress-report.md` (v2 stores session + section summaries instead of per-question rows). The reasoning below still explains the v1 event-log design.
**Scope:** The Activity feature — recording every answered question, deriving the 30-day heatmap, recent-answer history, and the progress metrics that share the same source of truth (XP, streak, active days, today's progress, subject performance, mistakes, leaderboard).
**Primary artefacts:** `supabase/migrations/20261130000000_profile_v1_activity.sql`, `src/lib/activity.ts`, `src/hooks/useProfileStats.ts`, `src/app/profile/activity.tsx`.

---

## 1. Problem statement

The application had four independent, mutually inconsistent notions of "progress":

1. **Practice** wrote nothing to the database. Answers existed only in React state and were discarded on navigation.
2. **Mock tests** persisted an aggregate score to `test_attempts`, but never the per-question outcomes.
3. **Previous-year papers** persisted answers to `paper_attempt_answers` in a different shape (with review status, marks, pause data).
4. **XP, streak, and daily progress** lived in a Zustand store backed by `AsyncStorage` — device-local, unsynced, and lost on reinstall.

Consequences:

- `student_topic_stats` was read by the Performance and Revision screens but never written. `updateTopicStats` called an RPC (`upsert_topic_stats`) that did not exist in any migration. Both screens therefore rendered zeros or empty states permanently.
- The Mistakes screen queried `attempt_answers.student_id`, a column that does not exist, so the query always failed.
- Any cross-user feature (a leaderboard) was impossible: local counters cannot be aggregated across devices.
- Screen-level numbers could disagree. XP was incremented locally per correct answer in practice, but no XP was awarded for mocks or papers.

The design constraint that follows from this: **there must be one canonical record of "this student answered this question, correctly or not."** Every derived metric is a projection of that record.

---

## 2. Design decision — event log, not counters

The chosen model is an **append-only event log** (`answer_events`), with all metrics computed by aggregation at read time.

### Alternatives considered and rejected

| Approach | Why rejected |
| --- | --- |
| Per-flow tables only (keep `attempt_answers`, `paper_attempt_answers`, add a practice table) | Three shapes to join for any unified metric; every new flow adds another special case. The Mistakes and Performance screens would need a union view. |
| Daily rollup counters (`student_daily_stats`: `date`, `attempted`, `correct`) | Cannot answer "which question did I get wrong?", cannot compute per-subject or per-topic accuracy, cannot drive a leaderboard tie-break by attempt count. Would require a second, detailed table anyway — two sources of truth to keep in sync. |
| Store only aggregate totals on `profiles` | Loses all trend, activity, and mistake detail. Irreversible: no way to backfill. |
| Event log + materialised rollup (both) | Correct long-term answer at scale, but premature here. The rollup would be a cache of the event log and adds invalidation complexity for no current benefit (see §9). |

### Why the event log wins

Each downstream feature is a plain `GROUP BY` over the same rows:

| Feature | Aggregation |
| --- | --- |
| Activity heatmap | count per `answered_on` |
| Today's progress | count per day, filtered to today |
| XP | `correct × 10` |
| Active days / streak | distinct `answered_on` |
| Subject performance | group by `subject_id` |
| Weak topics (future) | group by `topic_id` |
| Mistakes | the rows where `is_correct = false` |
| Leaderboard | group by `student_id` |

Storing detail and aggregating upward is the only ordering that permits new questions to be asked of old data. A rollup is an optimisation that can be added later; a rollup cannot be decomposed into detail.

---

## 3. Data model

### 3.1 `public.answer_events`

```sql
create table public.answer_events (
  id               uuid    not null default gen_random_uuid(),
  student_id       uuid    not null references public.profiles(id) on delete cascade,
  question_id      uuid    not null references public.questions(id) on delete cascade,
  topic_id         integer          references public.topics(id)     on delete set null,
  subject_id       integer          references public.subjects(id)   on delete set null,
  source           text    not null check (source in ('practice','mock','paper')),
  source_ref       uuid,
  is_correct       boolean not null default false,
  selected_options text[]  not null default '{}',
  answered_on      date    not null default (now() at time zone 'Asia/Kolkata')::date,
  created_at       timestamptz not null default now(),
  constraint answer_events_pkey primary key (id)
);
```

Design notes:

- **`topic_id` / `subject_id` are denormalised** onto the row rather than joined from `questions` at read time. Subjects and topics are effectively immutable attributes of a question, so the copy is stable, and it makes the per-subject and per-topic aggregations index-only. They are resolved server-side inside the write RPC, never trusted from the client.
- **`on delete set null`** for topic/subject rather than `cascade`: deleting a topic from the syllabus must not erase a student's history.
- **`source` is a check-constrained enum** rather than free text, so an aggregation can be filtered by flow without string drift.
- **`selected_options` stores what the client sent** (`option_key` letters from practice, option UUIDs from mock/paper). This is the raw record; normalisation happens at write time (§4.2).

### 3.2 Deduplication index

```sql
create unique index answer_events_session_question_key
  on public.answer_events (student_id, source, source_ref, question_id)
  where source_ref is not null;
```

A question counts at most **once per session**. This makes the write path idempotent, which is what allows the client to retry blindly after a network failure (§5). The partial predicate (`where source_ref is not null`) leaves room for future ad-hoc events with no session identity.

### 3.3 Supporting indexes

```sql
(student_id, created_at desc)   -- recent answers
(student_id, answered_on)       -- heatmap, today, streak, leaderboard window
(student_id, subject_id)        -- subject performance
(student_id, topic_id)          -- weak topics (future)
(student_id, is_correct)        -- mistakes filter
```

### 3.4 Profile columns added

```sql
alter table public.profiles
  add column daily_goal           integer not null default 20,
  add column preparation_start_date date  not null default (now() at time zone 'Asia/Kolkata')::date,
  add column show_on_leaderboard  boolean not null default true;
```

`show_on_leaderboard` is a privacy control enforced server-side (§7). `preparation_start_date` distinguishes "member since" from "first answer".

### 3.5 Row-level security

```sql
alter table public.answer_events enable row level security;

create policy answer_events_select_own on public.answer_events
  for select to authenticated
  using (student_id = auth.uid());
```

There is deliberately **no insert/update/delete policy**. All writes go through a `security definer` RPC. This means:

- Correctness cannot be forged: the client cannot write `is_correct = true`.
- A student cannot write rows attributed to another student.
- History is append-only from the client's perspective — no accidental deletes.

---

## 4. Write path

### 4.1 `record_answer_events(p_events jsonb)`

Accepts a **batch** of answers in one round trip, returns `{ "recorded": n }`.

Server-side responsibilities:

1. Resolve `auth.uid()`; raise if unauthenticated.
2. Validate the payload is a JSON array.
3. For each event, **derive** `is_correct`, `subject_id`, and `topic_id` from the database.
4. Upsert-ignore with `on conflict do nothing`.
5. Return the number of rows actually inserted.

Batching is not just an optimisation: it is what keeps a 125-question paper down to a handful of round trips rather than 125.

### 4.2 Correctness normalisation

The three flows disagree on how they identify a selected option — practice uses `option_key` (`"A"`, `"B"`), mock and paper use the option row's UUID. Rather than force every caller to change, the RPC accepts both:

```sql
selected_ids = array_agg(o.id) where o.id::text = any(selected_vals)
                                    or o.option_key = any(selected_vals)
correct_ids  = array_agg(o.id) where o.is_correct

is_correct := cardinality(correct_ids) > 0 and selected_ids = correct_ids
```

Using ordered array equality rather than a single-option comparison means multi-select questions will behave correctly without a schema change when they are supported.

Note that `is_correct` is computed **here**, not sent by the client. This is the security boundary: a tampered client can lie about which option it chose (harmless — it only hurts itself) but cannot claim a correct answer it did not give.

### 4.3 Defensive parsing

Two failure modes are handled explicitly, because a single malformed element must not abort a whole batch:

- **Blank `question_id`** elements are filtered out.
- **`source_ref` is validated against a UUID regex** before casting. A blank or non-UUID string would otherwise raise `invalid input syntax for type uuid` and discard every event in the batch. It degrades to `null` instead, which simply means "no dedupe key for this row".

### 4.4 Day bucketing

`answered_on` is written as `(now() at time zone 'Asia/Kolkata')::date`.

This is the single most important semantic decision in the schema. The target audience is in India, and streaks break at local midnight. Bucketing in UTC would reset a student's streak at 05:30 IST — during a plausible study session. Bucketing server-side also makes the value immune to a device clock set incorrectly or to timezone spoofing.

The consequence is that `answered_on` is authoritative and must never be recomputed from `created_at` on the client.

---

## 5. Client write path — batching queue

`src/lib/activity.ts` implements a small write-behind queue:

```text
queueAnswerEvent(event)   →  push to PENDING, schedule flush (1200 ms)
flushAnswerEvents()       →  splice batch, call RPC
                             on error: unshift batch back, reschedule
```

Properties:

- **Debounced, not immediate.** Several answers in quick succession coalesce into one RPC.
- **Loss-tolerant.** A failed flush returns the events to the head of the queue and retries on the next schedule. Combined with the unique index, retrying is always safe.
- **Non-blocking.** Call sites never await; navigation is never gated on the network.
- **Explicit flush points.** Screens call `flushAnswerEvents()` on submit and on exit so a user who abandons a session does not lose the answers already given.

### 5.1 Recording semantics per flow

| Flow | When queued | `source_ref` |
| --- | --- | --- |
| Practice | on each submitted answer | client-generated session UUID |
| Paper | on each option tap | client-generated session UUID |
| Mock | at submit, for all answered questions | `test_attempts.id` |

This table documents a bug that shipped and was fixed: the first implementation recorded **only at session end**. Answers given and then abandoned — the most common real behaviour — were silently dropped, because `handleFinish`/`finishSubmit` never ran. The Activity screen appeared broken while the schema was correct. Per-answer recording is now the rule for all three flows.

---

## 6. Read path

### 6.1 Pure aggregations

| RPC | Aggregation |
| --- | --- |
| `get_my_profile_stats()` | totals, accuracy, XP, level, active days, streak, longest streak, today's counts, goal |
| `get_my_subject_stats()` | per `subject_id`, with a 7-day-vs-prior-7-day accuracy split |
| `get_my_daily_activity(p_days)` | counts per `answered_on`, over a generated day series |
| `get_my_recent_answers(p_limit, p_only_wrong)` | latest rows joined to translations and correct option keys |
| `get_leaderboard(p_period, p_limit)` | per `student_id`, windowed to 7 days or all time |

All are `security definer` with `set search_path = public`, and all derive the student from `auth.uid()` internally — none accept a student id, so one student cannot read another's history.

### 6.2 Streak as a gaps-and-islands problem

A streak is the length of the run of consecutive active days ending at today (or yesterday). Computed with the standard gaps-and-islands technique:

```sql
grouped as (
  select answered_on,
         answered_on - (row_number() over (order by answered_on))::integer as grp
    from active_days
)
select max(answered_on) as end_on, count(*) as len
  from grouped group by grp
```

Because subtracting a dense row number from a date yields a constant within a run, consecutive days collapse to one `grp`.

Two deliberate details:

- **`end_on >= today - 1`** rather than `= today`. A student who has not yet studied today still has yesterday's streak; showing `0` every morning before practice would be demoralising and wrong.
- **`longest_streak` uses `max(len)` over all islands**, independent of the current run — it is a personal record, not a current-state value.

### 6.3 XP and levels are derived, never stored

```sql
xp := correct * 10;
```

Level is the highest threshold not exceeding XP, using the same thresholds the UI already had in `src/constants` (`0, 500, 1500, 3000, 5000, 8000, 12000, 18000, 25000, 35000`).

Deriving rather than storing means XP can never drift out of sync with the answer log, and a change to the reward rate is retroactive and requires no migration. The trade-off is that XP is not independently adjustable — there is no way to award bonus XP for something not captured as a correct answer. That is accepted for v1; a future `bonus_events` row type would restore the capability.

### 6.4 The day series

`get_my_daily_activity` generates the window with `generate_series(...)` and left-joins the aggregate, so **quiet days appear as zeros** rather than being absent. Without this, a heatmap drawn from a sparse result would compress gaps and misrepresent consistency.

The aggregate is bounded:

```sql
where student_id = (select uid from v)
  and answered_on >= (select today - (span - 1) from v)
```

The first implementation aggregated the student's **entire history** and joined it to 30 days. Correct output, unbounded work. The bound lets Postgres use the `(student_id, answered_on)` index and stop at the window edge, keeping the screen's cost flat as history grows.

### 6.5 Client caching

`src/hooks/useProfileStats.ts` is the single consumer-facing entry point.

- Refetch on **focus**, not only on mount — the profile must be correct immediately after a session ends.
- Exposes `loading` (first load only) separately from `refreshing` (focus refetch / pull-to-refresh), so the UI can show a skeleton once but a subtle spinner thereafter.
- On error it retains the last known values rather than blanking the screen, and surfaces a non-blocking banner.

---

## 7. Privacy

The leaderboard is the only surface that exposes one student to another, and it is constrained in the database, not the client:

- `profiles.show_on_leaderboard` — students who opt out are filtered out **inside the RPC**, so their existence cannot be inferred from a gap in the client's rendering.
- **Display name is derived server-side** as first name plus last initial (`Aarav S.`). Full names, emails, and UUIDs are never returned.
- Only aggregates are exposed (attempted, correct, accuracy, XP). No question-level data, no timestamps, no school.
- Non-students (`admin`, `teacher`, `parent`) and inactive profiles are excluded.
- `is_me` is computed server-side by comparing to `auth.uid()`; the client is never told which row belongs to which student id.

The activity heatmap itself is **private**: RLS restricts `answer_events` to the owning student.

---

## 8. Failure modes and how they are handled

| Failure | Behaviour |
| --- | --- |
| Network down at answer time | Event stays queued; retried on next flush. UI is unaffected. |
| App killed mid-session | Answers already flushed are durable. Unflushed answers in the debounce window (≤1.2 s) are lost. |
| Duplicate submit / resumed paper | Deduped by `(student_id, source, source_ref, question_id)`. |
| Malformed batch element | Element filtered or degraded, rest of batch inserted. |
| RPC not deployed | All reads fail; profile renders its last-known/empty state with a banner rather than crashing. |
| Answer for a deleted question | `on delete cascade` removes the event, so the row can never reference a missing question. |

---

## 9. Known limitations

These are stated plainly because they are design debts, not oversights.

1. **Practice and paper use a client-generated `source_ref`.** If a student answers Q1, the app is killed, and they resume the paper (which starts a new client session), answering Q1 again produces a second row. Mock tests are immune because they use the server-side `test_attempts.id`. Fix: pass the `attemptId` for papers, and persist the practice session id alongside the local session state.

2. **No rollup table.** Every profile load aggregates the student's full history for totals and streaks. This is free at current volumes (~50–100 rows/student/day) and remains fine into the millions of rows, but `get_my_profile_stats` will eventually want a materialised total refreshed on write.

3. **Footprint is event-proportional.** Roughly 36M rows/year at 1,000 active students. Acceptable, but retention policy (e.g. archive rows older than the exam cycle with a pre-computed snapshot) will eventually be needed.

4. **XP has no bonus channel.** Derived XP cannot represent achievements, streak bonuses, or admin grants. `src/constants` still defines `XP_REWARDS.dailyGoalComplete`, `mockTestComplete`, `perfectScore` — these are currently unused because the derivation ignores them.

5. **Historical data was not backfilled.** Prior local-only progress was discarded rather than migrated, because the device counters were never trustworthy. Students active before this feature see zeros until they answer again.

6. **`selected_options` is the largest per-row cost.** Two option UUIDs ~ 72 bytes. Retained because `get_my_recent_answers` needs it to show "your answer vs the correct answer" in the Mistakes screen.

---

## 10. Verification

### Schema present

```sql
select count(*) from public.answer_events;
```

A `404 PGRST205` means the migration has not been applied. An empty result means the table exists and is empty.

### Capture working

```sql
select source, count(*) as rows, count(*) filter (where is_correct) as correct
  from public.answer_events
 group by source;
```

Answer one question in practice, one in a paper, and submit a short mock; all three `source` values should appear.

### Derived values agree

```sql
select public.get_my_profile_stats();
```

`attempted` must equal the row count above, `xp` must equal `correct × 10`, and `today_attempted` must match today's rows.

### Privacy

```sql
select public.get_leaderboard('week', 20);
```

Confirm no row contains a full surname, email, or student UUID, and that a profile with `show_on_leaderboard = false` is absent.

---

## 11. Summary of decisions

| Decision | Rationale |
| --- | --- |
| One event log, not per-flow tables | Single source of truth; enables unified metrics and future questions over old data |
| Append-only, RLS read-only to clients | Correctness and attribution enforced server-side |
| Correctness computed in the RPC | Client cannot forge a correct answer |
| Both `option_key` and UUID accepted | Avoids rewriting three flows to a single convention |
| `source_ref` + unique partial index | Idempotent writes; safe retries; replay-proof |
| `answered_on` bucketed in IST, server-side | Streaks break at local midnight; immune to device clock |
| XP derived, not stored | Cannot drift; retroactive; no migration to change the rate |
| Streak with yesterday grace | Avoids showing `0` before the day's practice |
| Client-side batched, write-behind queue | Non-blocking UX; survives abandonment and flaky networks |
| Server-derived display names, opt-out flag | Privacy enforced where the client cannot bypass it |
