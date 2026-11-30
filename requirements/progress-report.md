# Progress Report — Technical Paper (v2)

**Status:** Implemented in app code; schema (`requirements/sql/progress_report_v2.sql`, `requirements/sql/reset_learning_stats.sql`) deployed manually to the linked Supabase project.
**Supersedes:** the per-question `answer_events` storage in `requirements/activity-feature.md`.

---

## 1. Why this replaced the event log

The v1 Activity feature stored **one row per answered question** in `answer_events`. That is the right model for a small user base, but at a competitor-scale audience (~65,000 users) it grows to roughly **150M+ rows/year** once practice, mocks, and papers are included. Most of that detail is never read: the UI only needs "how did I do in each section of each test, and am I improving?"

v2 stores **one row per session** and **one row per section within that session**. A 125-question paper becomes ~5 rows instead of 125; a practice session becomes ~2 rows. A per-question "review every mistake" screen is intentionally dropped — the Mistakes screen now highlights **weak sections** instead.

---

## 2. Data model

### `public.learning_sessions` — one row per session

| column | notes |
| --- | --- |
| `student_id` | owner (RLS + cascade delete) |
| `source` | `practice` / `mock` / `paper` |
| `session_ref` | idempotency key: client UUID for practice, attempt id for mock/paper |
| `test_id`, `paper_id` | optional drill-down links (`on delete set null`) |
| `subject_id`, `topic_id` | practice subject/topic (nullable) |
| `title` | display label ("Mathematics", paper/test title) |
| `total_questions`, `attempted`, `correct` | session totals |
| `duration_seconds` | time spent |
| `answered_on` | IST calendar day, used for heatmap/streak/leaderboard |
| `completed_at` | ordering for "recent tests" |

Unique index `(student_id, source, session_ref)` makes retries and resubmits idempotent.

### `public.learning_session_sections` — one row per section

| column | notes |
| --- | --- |
| `session_id` | FK cascade |
| `section_key` | scoring bucket: `test_sections.name` → `paper_questions.section` → `subjects.name` → `'General'` |
| `subject_id`, `topic_id` | resolved when the section maps cleanly; nullable |
| `total_questions`, `attempted`, `correct` | per-section counts |

Unique index `(session_id, section_key)`.

A **subject-only test** (e.g. English only) is simply a session whose single section is `English`. A **topic test** stores the section as its subject and the `topic_id` on the session, so it rolls into subject progress now and can power topic analytics later. No special-casing.

---

## 3. Write path — `record_learning_session(p_payload jsonb)`

* `practice` / `mock`: the client sends every loaded question with its selected options. The server normalises `option_key` **or** option UUID, derives correctness from `question_options`, resolves the section, and aggregates.
* `paper`: the client sends only the attempt id. The server reads the authoritative `paper_attempt_answers` produced by `submit_paper_attempt`.

The function then upserts the session and **replaces** its section rows. Correctness is never trusted from the client, so XP and the leaderboard remain tamper-resistant — the same guarantee the v1 event log had.

Clients call it once per session:
* practice — on finish, and on exit if any answers were given;
* mock — on submit;
* paper — after submit.

---

## 4. Read path

The existing RPC names are preserved so the profile hook and most screens are unchanged:

| RPC | Source |
| --- | --- |
| `get_my_profile_stats()` | sums over `learning_sessions`; active days/streak from `distinct answered_on`; XP = `correct × 10` |
| `get_my_subject_stats()` | grouped by `section_key`, with 7-day vs prior-7-day accuracy |
| `get_my_daily_activity(p_days)` | day series over sessions |
| `get_leaderboard(p_period, p_limit)` | sessions grouped by student, privacy filters unchanged |
| `get_my_recent_sessions(p_limit)` | **new** — recent tests with their section breakdown |
| `reset_my_learning_stats()` | **new** — deletes the caller's `learning_sessions` (sections cascade); attempts/answers kept |

RLS: students can `select` only their own sessions/sections. There is no client insert/update/delete policy; writes go through the `security definer` RPC.

---

## 5. UI

* **Progress Report** (`/profile/activity`): 30-day heatmap, progress by section (accuracy + weekly trend), recent tests with per-section breakdown, and a guarded **Reset progress stats** action. Reset asks for confirmation and clears only the student's session summaries (XP, streak, heatmap, sections, recent tests, leaderboard contribution); test/paper attempts and answers are kept.
* **Weak areas** (`/profile/mistakes`): sections ordered by accuracy, with a "Practise this section" CTA.
* **Performance**: section accuracy and trend (previously subjects).
* Home/Me hero, Today's progress, XP, streak, achievements, and leaderboard are unchanged in shape.

---

## 6. Trade-offs

* Per-question review is gone; "Mistakes" is now section-level. Accepted to bound storage.
* A practice session killed before its exit/finish path runs is not recorded. This mirrors the old debounce loss, just coarser.
* Historical v1 data is not backfilled (counters were started fresh).
* If a future feature needs per-question review again, it should live in the attempt tables (`paper_attempt_answers`) for mocks/papers, not in a global event log.
