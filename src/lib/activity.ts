// Server-derived learning activity.
// All profile metrics come from public.answer_events through these RPCs so
// practice, mock, and paper answers all feed the same numbers.
import { supabase } from './supabase';
import type {
    AnswerEventInput,
    DailyActivity,
    LeaderboardEntry,
    LeaderboardPeriod,
    ProfileStats,
    RecentAnswer,
    SubjectStat,
} from '../types';

/**
 * Session id used as `source_ref` so re-sending the same answer is idempotent.
 * Not a security boundary — just a correlation key. Uses crypto when available.
 */
export function createSessionRef(): string {
    const globalCrypto = globalThis.crypto as Crypto | undefined;
    if (globalCrypto?.randomUUID) return globalCrypto.randomUUID();

    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
        const random = (Math.random() * 16) | 0;
        const value = char === 'x' ? random : (random & 0x3) | 0x8;
        return value.toString(16);
    });
}

export async function recordAnswerEvents(events: AnswerEventInput[]) {
    if (events.length === 0) return { data: { recorded: 0 }, error: null };

    const payload = events.map((event) => ({
        question_id: event.question_id,
        selected_options: event.selected_options,
        source: event.source,
        source_ref: event.source_ref ?? null,
    }));

    return supabase.rpc('record_answer_events', { p_events: payload });
}

/**
 * Batching queue for answer events.
 *
 * Answers must reach the server even when the cadet abandons a session, so we
 * flush shortly after the first answer instead of waiting for "submit".
 * Failures are retried on the next flush; the `source_ref` unique index makes
 * re-sending safe.
 */
const PENDING: AnswerEventInput[] = [];
const FLUSH_DELAY_MS = 1200;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let inFlight = false;

function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
        flushTimer = null;
        void flushAnswerEvents();
    }, FLUSH_DELAY_MS);
}

export function queueAnswerEvent(event: AnswerEventInput) {
    PENDING.push(event);
    scheduleFlush();
}

export async function flushAnswerEvents(): Promise<void> {
    if (inFlight || PENDING.length === 0) return;

    inFlight = true;
    const batch = PENDING.splice(0, PENDING.length);
    try {
        const { error } = await recordAnswerEvents(batch);
        if (error) {
            // Keep them for the next attempt rather than losing the answers.
            PENDING.unshift(...batch);
            console.warn('Failed to record answers:', error.message);
        }
    } catch (cause) {
        PENDING.unshift(...batch);
        console.warn('Failed to record answers:', cause);
    } finally {
        inFlight = false;
        if (PENDING.length > 0) scheduleFlush();
    }
}

export async function fetchProfileStats() {
    const { data, error } = await supabase.rpc('get_my_profile_stats');
    return { data: (data ?? null) as ProfileStats | null, error };
}

export async function fetchSubjectStats() {
    const { data, error } = await supabase.rpc('get_my_subject_stats');
    return { data: (data ?? []) as SubjectStat[], error };
}

export async function fetchDailyActivity(days = 30) {
    const { data, error } = await supabase.rpc('get_my_daily_activity', { p_days: days });
    return { data: (data ?? []) as DailyActivity[], error };
}

export async function fetchRecentAnswers(options?: {
    limit?: number;
    onlyWrong?: boolean;
}) {
    const { data, error } = await supabase.rpc('get_my_recent_answers', {
        p_limit: options?.limit ?? 50,
        p_only_wrong: options?.onlyWrong ?? false,
    });
    return { data: (data ?? []) as RecentAnswer[], error };
}

export async function fetchLeaderboard(period: LeaderboardPeriod = 'week', limit = 20) {
    const { data, error } = await supabase.rpc('get_leaderboard', {
        p_period: period,
        p_limit: limit,
    });
    return { data: (data ?? []) as LeaderboardEntry[], error };
}
