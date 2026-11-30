// Server-derived learning activity.
// Practice, mock, and paper sessions each record one session summary plus one
// row per section; all profile metrics are derived from those summaries.
import { supabase } from './supabase';
import type {
    DailyActivity,
    LeaderboardEntry,
    LeaderboardPeriod,
    LearningSessionSummary,
    ProfileStats,
    SubjectStat,
} from '../types';

/**
 * Session id used as `session_ref` so re-sending the same session is
 * idempotent. Not a security boundary — just a correlation key. Uses crypto
 * when available.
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

export interface LearningSessionInput {
    source: 'practice' | 'mock' | 'paper';
    sessionRef: string;
    testId?: string | null;
    paperId?: string | null;
    paperAttemptId?: string | null;
    subjectId?: number | null;
    topicId?: number | null;
    title?: string | null;
    durationSeconds?: number | null;
    /** Required for practice/mock; ignored for paper (server reads its answers). */
    questions?: { question_id: string; selected_options: string[] }[];
}

/**
 * Record a completed (or partially completed) session summary. The server
 * derives correctness and per-section aggregates, so callers never send
 * correct/wrong counts.
 */
export async function recordLearningSession(input: LearningSessionInput) {
    const payload = {
        source: input.source,
        session_ref: input.sessionRef,
        test_id: input.testId ?? null,
        paper_id: input.paperId ?? null,
        paper_attempt_id: input.paperAttemptId ?? null,
        subject_id: input.subjectId ?? null,
        topic_id: input.topicId ?? null,
        title: input.title ?? null,
        duration_seconds: input.durationSeconds ?? null,
        questions: input.questions ?? [],
    };

    return supabase.rpc('record_learning_session', { p_payload: payload });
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

export async function fetchRecentSessions(limit = 20) {
    const { data, error } = await supabase.rpc('get_my_recent_sessions', { p_limit: limit });
    return { data: (data ?? []) as LearningSessionSummary[], error };
}

/** Clears the caller's progress summaries (XP, streak, heatmap, sections, recent tests). */
export async function resetLearningStats() {
    return supabase.rpc('reset_my_learning_stats');
}

export async function fetchLeaderboard(period: LeaderboardPeriod = 'week', limit = 20) {
    const { data, error } = await supabase.rpc('get_leaderboard', {
        p_period: period,
        p_limit: limit,
    });
    return { data: (data ?? []) as LeaderboardEntry[], error };
}
