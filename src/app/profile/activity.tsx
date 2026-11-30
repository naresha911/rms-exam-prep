// Progress Report — 30-day activity, section-wise progress, and recent tests.
// Backed by learning_sessions + learning_session_sections (no per-question rows).
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcon } from "../../components/ui/MaterialIcon";
import { EmptyState } from "../../components/ui/EmptyState";
import { ActivityHeatmap } from "../../components/profile/ActivityHeatmap";
import { StatTile } from "../../components/profile/StatTile";
import { fetchDailyActivity, fetchRecentSessions, resetLearningStats } from "../../lib/activity";
import { useProfileStats } from "../../hooks/useProfileStats";
import { useAppStore } from "../../store/useAppStore";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import type { DailyActivity, LearningSessionSummary, SubjectStat } from "../../types";

const SOURCE_ICON: Record<LearningSessionSummary["source"], "quiz" | "assignment" | "history_edu"> = {
    practice: "quiz",
    mock: "assignment",
    paper: "history_edu",
};

const SOURCE_LABEL: Record<LearningSessionSummary["source"], string> = {
    practice: "Practice",
    mock: "Mock test",
    paper: "Previous year paper",
};

function accuracyColor(colors: ColorPalette, accuracy: number): string {
    if (accuracy >= 80) return colors.success;
    if (accuracy >= 60) return colors.primary;
    if (accuracy >= 40) return colors.warning;
    return colors.error;
}

function trendLabel(subject: SubjectStat): string {
    if (subject.recent_accuracy == null || subject.prior_accuracy == null) {
        return "Not enough data yet";
    }
    const delta = subject.recent_accuracy - subject.prior_accuracy;
    if (delta >= 5) return `+${delta}% this week`;
    if (delta <= -5) return `${delta}% this week`;
    return "Steady this week";
}

function createStyles(colors: ColorPalette) {
    return {
        screen: { flex: 1, backgroundColor: colors.background },
        header: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            paddingHorizontal: SPACING[3],
            height: 56,
            borderBottomWidth: 1,
            borderBottomColor: colors.outlineVariant,
        },
        backButton: { width: 40, height: 40, alignItems: "center" as const, justifyContent: "center" as const },
        headerTitle: {
            flex: 1,
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.lg,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurface,
        },
        scrollContent: {
            padding: SPACING[4],
            gap: SPACING[4],
            paddingBottom: SPACING[8],
        },
        card: {
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            padding: SPACING[4],
            gap: SPACING[3],
        },
        cardTitle: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurface,
        },
        statRow: { flexDirection: "row" as const, gap: SPACING[3] },
        sectionRow: {
            gap: SPACING[2],
            paddingVertical: SPACING[3],
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
        },
        sectionRowFirst: { borderTopWidth: 0, paddingTop: 0 },
        sectionTop: { flexDirection: "row" as const, alignItems: "center" as const, gap: SPACING[2] },
        sectionName: {
            flex: 1,
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
        },
        sectionValue: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
        },
        track: {
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.surfaceContainer,
            overflow: "hidden" as const,
        },
        fill: { height: "100%" as const, borderRadius: 3 },
        sectionMeta: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            justifyContent: "space-between" as const,
        },
        sectionMetaText: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        trendRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 4 },
        sessionCard: {
            gap: SPACING[2],
            paddingVertical: SPACING[3],
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
        },
        sessionCardFirst: { borderTopWidth: 0, paddingTop: 0 },
        sessionTop: { flexDirection: "row" as const, alignItems: "center" as const, gap: SPACING[2] },
        sourceIcon: {
            width: 34,
            height: 34,
            borderRadius: 17,
            alignItems: "center" as const,
            justifyContent: "center" as const,
            backgroundColor: colors.primaryFixed,
        },
        sessionBody: { flex: 1, minWidth: 0 },
        sessionTitle: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
        },
        sessionWhen: {
            marginTop: 2,
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        sessionScore: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurface,
        },
        sessionSectionRow: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            gap: SPACING[2],
            paddingLeft: 42,
        },
        sessionSectionName: {
            flex: 1,
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        sessionSectionMeta: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        sessionSectionValue: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
        },
        emptyWrap: { paddingVertical: SPACING[6] },
        loadingWrap: { paddingVertical: SPACING[8], alignItems: "center" as const },
        resetCard: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            justifyContent: "center" as const,
            gap: SPACING[2],
            borderWidth: 1,
            borderColor: colors.error,
            borderRadius: BORDER_RADIUS["2xl"],
            paddingVertical: SPACING[3],
            paddingHorizontal: SPACING[4],
            backgroundColor: colors.surfaceContainerLowest,
        },
        resetCardDisabled: { opacity: 0.6 },
        resetText: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.error,
        },
    };
}

function formatWhen(iso: string): string {
    const date = new Date(iso);
    const now = Date.now();
    const diffMinutes = Math.floor((now - date.getTime()) / 60000);
    if (diffMinutes < 1) return "just now";
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function ProgressReportScreen() {
    const router = useRouter();
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const isAuthenticated = useAppStore((state) => state.isAuthenticated);
    const { stats, subjects, refreshing: statsRefreshing, refresh: refreshStats } = useProfileStats();

    const [days, setDays] = useState<DailyActivity[]>([]);
    const [sessions, setSessions] = useState<LearningSessionSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [resetting, setResetting] = useState(false);

    const load = useCallback(async () => {
        if (!isAuthenticated) {
            setLoading(false);
            setRefreshing(false);
            return;
        }
        try {
            const [activityResult, sessionResult] = await Promise.all([
                fetchDailyActivity(30),
                fetchRecentSessions(20),
            ]);
            if (!activityResult.error) setDays(activityResult.data);
            if (!sessionResult.error) setSessions(sessionResult.data);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        setLoading(true);
        load();
    }, [load]);

    const totalAnswered = days.reduce((sum, day) => sum + day.attempted, 0);
    const totalCorrect = days.reduce((sum, day) => sum + day.correct, 0);
    const activeDays = days.filter((day) => day.attempted > 0).length;
    const sections = [...subjects]
        .filter((section) => section.attempted > 0)
        .sort((a, b) => a.name.localeCompare(b.name));

    const handleReset = () => {
        Alert.alert(
            "Reset progress?",
            "This permanently clears your XP, level, streak, activity heatmap, section stats, recent tests, and leaderboard contribution.\n\nYour test and paper attempts, answers, and account are kept.\n\nThis cannot be undone.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Reset",
                    style: "destructive",
                    onPress: async () => {
                        setResetting(true);
                        try {
                            const { error } = await resetLearningStats();
                            if (error) throw error;
                            await Promise.all([load(), refreshStats()]);
                            Alert.alert("Progress reset", "Your progress has been cleared.");
                        } catch (cause) {
                            Alert.alert(
                                "Reset failed",
                                cause instanceof Error ? cause.message : "Please try again.",
                            );
                        } finally {
                            setResetting(false);
                        }
                    },
                },
            ],
        );
    };

    return (
        <SafeAreaView style={styles.screen} edges={["top"]}>
            <View style={styles.header}>
                <Pressable
                    onPress={() => router.back()}
                    style={({ pressed }) => [styles.backButton, pressed ? layout.pressed : null]}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <MaterialIcon name="arrow_back" size={22} color={colors.onSurface} />
                </Pressable>
                <Text style={styles.headerTitle}>Progress Report</Text>
            </View>

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing || statsRefreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            void Promise.all([load(), refreshStats()]).finally(() => setRefreshing(false));
                        }}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                }
            >
                <View style={styles.card}>
                    <Text style={styles.cardTitle}>Last 30 days</Text>
                    <View style={styles.statRow}>
                        <StatTile icon="quiz" value={`${totalAnswered}`} label="Answered" />
                        <StatTile
                            icon="check_circle"
                            tone="success"
                            value={`${totalCorrect}`}
                            label="Correct"
                        />
                        <StatTile icon="calendar_month" value={`${activeDays}`} label="Active days" />
                    </View>
                    <ActivityHeatmap days={days} goal={stats?.daily_goal} />
                </View>

                <View style={styles.card}>
                    <Text style={styles.cardTitle}>Progress by section</Text>
                    {sections.length === 0 ? (
                        <View style={styles.emptyWrap}>
                            <EmptyState
                                variant="compact"
                                title="No section data yet"
                                description="Answer a few questions in practice or a mock test and your section-wise progress will appear here."
                                mascot="encouraging"
                                actionLabel="Start practising"
                                onAction={() => router.push("/(tabs)/practice")}
                            />
                        </View>
                    ) : (
                        sections.map((section, index) => {
                            const tone = accuracyColor(colors, section.accuracy);
                            return (
                                <View
                                    key={section.key}
                                    style={[styles.sectionRow, index === 0 ? styles.sectionRowFirst : null]}
                                >
                                    <View style={styles.sectionTop}>
                                        <Text style={styles.sectionName} numberOfLines={1}>
                                            {section.name}
                                        </Text>
                                        <Text style={[styles.sectionValue, { color: tone }]}>
                                            {section.accuracy}%
                                        </Text>
                                    </View>
                                    <View style={styles.track}>
                                        <View
                                            style={[
                                                styles.fill,
                                                { width: `${Math.min(section.accuracy, 100)}%`, backgroundColor: tone },
                                            ]}
                                        />
                                    </View>
                                    <View style={styles.sectionMeta}>
                                        <Text style={styles.sectionMetaText}>
                                            {section.correct}/{section.attempted} correct
                                        </Text>
                                        <View style={styles.trendRow}>
                                            <MaterialIcon
                                                name="trending_up"
                                                size={14}
                                                color={colors.onSurfaceVariant}
                                            />
                                            <Text style={styles.sectionMetaText}>{trendLabel(section)}</Text>
                                        </View>
                                    </View>
                                </View>
                            );
                        })
                    )}
                </View>

                <View style={styles.card}>
                    <Text style={styles.cardTitle}>Recent tests</Text>
                    {loading ? (
                        <View style={styles.loadingWrap}>
                            <ActivityIndicator color={colors.primary} />
                        </View>
                    ) : sessions.length === 0 ? (
                        <View style={styles.emptyWrap}>
                            <EmptyState
                                variant="compact"
                                title="No tests yet"
                                description="Finish a practice session, mock test, or previous-year paper and it will show up here with its section breakdown."
                                mascot="encouraging"
                                actionLabel="Start practising"
                                onAction={() => router.push("/(tabs)/practice")}
                            />
                        </View>
                    ) : (
                        sessions.map((session, index) => {
                            const tone = accuracyColor(colors, session.accuracy);
                            return (
                                <View
                                    key={session.id}
                                    style={[styles.sessionCard, index === 0 ? styles.sessionCardFirst : null]}
                                >
                                    <View style={styles.sessionTop}>
                                        <View style={styles.sourceIcon}>
                                            <MaterialIcon
                                                name={SOURCE_ICON[session.source]}
                                                size={18}
                                                color={colors.primary}
                                            />
                                        </View>
                                        <View style={styles.sessionBody}>
                                            <Text style={styles.sessionTitle} numberOfLines={1}>
                                                {session.title || SOURCE_LABEL[session.source]}
                                            </Text>
                                            <Text style={styles.sessionWhen}>
                                                {SOURCE_LABEL[session.source]} · {formatWhen(session.completed_at)}
                                            </Text>
                                        </View>
                                        <Text style={[styles.sessionScore, { color: tone }]}>
                                            {session.accuracy}%
                                        </Text>
                                    </View>
                                    {session.sections.map((section) => (
                                        <View key={section.section_key} style={styles.sessionSectionRow}>
                                            <Text style={styles.sessionSectionName} numberOfLines={1}>
                                                {section.section_key}
                                            </Text>
                                            <Text style={styles.sessionSectionMeta}>
                                                {section.attempted}/{section.total_questions}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.sessionSectionValue,
                                                    { color: accuracyColor(colors, section.accuracy) },
                                                ]}
                                            >
                                                {section.accuracy}%
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            );
                        })
                    )}
                </View>

                <Pressable
                    onPress={handleReset}
                    disabled={resetting}
                    style={({ pressed }) => [
                        styles.resetCard,
                        pressed && !resetting ? layout.pressed : null,
                        resetting ? styles.resetCardDisabled : null,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Reset progress stats"
                >
                    <MaterialIcon name="refresh" size={18} color={colors.error} />
                    <Text style={styles.resetText}>
                        {resetting ? "Resetting\u2026" : "Reset progress stats"}
                    </Text>
                </Pressable>
            </ScrollView>
        </SafeAreaView>
    );
}
