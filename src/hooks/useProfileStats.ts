// useProfileStats — single source of profile progress, read from the server.
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { fetchProfileStats, fetchSubjectStats } from '../lib/activity';
import { useAppStore } from '../store/useAppStore';
import type { ProfileStats, SubjectStat } from '../types';

interface UseProfileStatsResult {
    stats: ProfileStats | null;
    subjects: SubjectStat[];
    /** True only while the first load is in flight. */
    loading: boolean;
    /** True during a pull-to-refresh or focus refresh. */
    refreshing: boolean;
    error: string | null;
    refresh: () => Promise<void>;
}

const EMPTY_STATS: ProfileStats = {
    attempted: 0,
    correct: 0,
    wrong: 0,
    accuracy: 0,
    xp: 0,
    level: 1,
    level_name: 'Recruit',
    level_floor: 0,
    next_level_xp: 500,
    xp_into_level: 0,
    xp_for_level: 500,
    active_days: 0,
    streak: 0,
    longest_streak: 0,
    today_attempted: 0,
    today_correct: 0,
    today_wrong: 0,
    daily_goal: 20,
    goal_met: false,
    member_since: null,
};

export function useProfileStats(): UseProfileStatsResult {
    const isAuthenticated = useAppStore((state) => state.isAuthenticated);
    const setDailyGoal = useAppStore((state) => state.setDailyGoal);

    const [stats, setStats] = useState<ProfileStats | null>(null);
    const [subjects, setSubjects] = useState<SubjectStat[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!isAuthenticated) {
            setStats(EMPTY_STATS);
            setSubjects([]);
            setError(null);
            return;
        }

        setError(null);
        try {
            const [profileResult, subjectResult] = await Promise.all([
                fetchProfileStats(),
                fetchSubjectStats(),
            ]);

            if (profileResult.error) throw profileResult.error;

            const nextStats = profileResult.data ?? EMPTY_STATS;
            setStats(nextStats);
            setSubjects(subjectResult.error ? [] : subjectResult.data);

            // Keep the locally persisted goal aligned with the server value.
            if (!subjectResult.error && nextStats.daily_goal) {
                setDailyGoal(nextStats.daily_goal);
            }
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Could not load your progress');
            setStats((previous) => previous ?? EMPTY_STATS);
        }
    }, [isAuthenticated, setDailyGoal]);

    const refresh = useCallback(async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
    }, [load]);

    // Runs on first focus and whenever the tab regains focus (after a session).
    useFocusEffect(
        useCallback(() => {
            let cancelled = false;
            (async () => {
                setRefreshing(true);
                await load();
                if (!cancelled) {
                    setRefreshing(false);
                    setLoading(false);
                }
            })();
            return () => {
                cancelled = true;
            };
        }, [load])
    );

    return { stats, subjects, loading, refreshing, error, refresh };
}

export default useProfileStats;
