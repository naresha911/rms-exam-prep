// Activity — practice history heatmap plus recent answers.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcon } from "../../components/ui/MaterialIcon";
import { EmptyState } from "../../components/ui/EmptyState";
import { ActivityHeatmap } from "../../components/profile/ActivityHeatmap";
import { StatTile } from "../../components/profile/StatTile";
import { fetchDailyActivity, fetchRecentAnswers } from "../../lib/activity";
import { useAppStore } from "../../store/useAppStore";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import type { DailyActivity, RecentAnswer } from "../../types";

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
        filterRow: { flexDirection: "row" as const, gap: SPACING[2] },
        filterPill: {
            paddingHorizontal: SPACING[3],
            paddingVertical: 6,
            borderRadius: BORDER_RADIUS.full,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
        },
        filterPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
        filterText: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurfaceVariant,
        },
        filterTextActive: { color: colors.onPrimary },
        row: {
            flexDirection: "row" as const,
            alignItems: "flex-start" as const,
            gap: SPACING[2],
            paddingVertical: SPACING[3],
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
        },
        rowFirst: { borderTopWidth: 0 },
        dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
        dotCorrect: { backgroundColor: colors.success },
        dotWrong: { backgroundColor: colors.error },
        rowBody: { flex: 1, minWidth: 0, gap: 2 },
        rowQuestion: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.sm,
            color: colors.onSurface,
        },
        rowMeta: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        answerLine: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.success,
        },
        emptyWrap: { paddingVertical: SPACING[6] },
        loadingWrap: { paddingVertical: SPACING[8], alignItems: "center" as const },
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

export default function ActivityScreen() {
    const router = useRouter();
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const isAuthenticated = useAppStore((state) => state.isAuthenticated);

    const [days, setDays] = useState<DailyActivity[]>([]);
    const [answers, setAnswers] = useState<RecentAnswer[]>([]);
    const [onlyWrong, setOnlyWrong] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async () => {
        if (!isAuthenticated) {
            setLoading(false);
            return;
        }
        try {
            const [activityResult, answerResult] = await Promise.all([
                fetchDailyActivity(30),
                fetchRecentAnswers({ limit: 40, onlyWrong }),
            ]);
            if (!activityResult.error) setDays(activityResult.data);
            if (!answerResult.error) setAnswers(answerResult.data);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [isAuthenticated, onlyWrong]);

    useEffect(() => {
        setLoading(true);
        load();
    }, [load]);

    const totalAnswered = days.reduce((sum, day) => sum + day.attempted, 0);
    const totalCorrect = days.reduce((sum, day) => sum + day.correct, 0);
    const activeDays = days.filter((day) => day.attempted > 0).length;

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
                <Text style={styles.headerTitle}>Activity</Text>
            </View>

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            load();
                        }}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                }
            >
                <View style={styles.card}>
                    <Text style={styles.cardTitle}>Last 30 days</Text>
                    <View style={styles.statRow}>
                        <StatTile
                            icon="quiz"
                            value={`${totalAnswered}`}
                            label="Answered"
                        />
                        <StatTile
                            icon="check_circle"
                            tone="success"
                            value={`${totalCorrect}`}
                            label="Correct"
                        />
                        <StatTile
                            icon="calendar_month"
                            value={`${activeDays}`}
                            label="Active days"
                        />
                    </View>
                    <ActivityHeatmap days={days} />
                </View>

                <View style={styles.card}>
                    <View style={[layout.rowBetween]}>
                        <Text style={styles.cardTitle}>Recent answers</Text>
                    </View>
                    <View style={styles.filterRow}>
                        <Pressable
                            onPress={() => setOnlyWrong(false)}
                            style={[styles.filterPill, !onlyWrong ? styles.filterPillActive : null]}
                            accessibilityRole="button"
                        >
                            <Text style={[styles.filterText, !onlyWrong ? styles.filterTextActive : null]}>
                                All
                            </Text>
                        </Pressable>
                        <Pressable
                            onPress={() => setOnlyWrong(true)}
                            style={[styles.filterPill, onlyWrong ? styles.filterPillActive : null]}
                            accessibilityRole="button"
                        >
                            <Text style={[styles.filterText, onlyWrong ? styles.filterTextActive : null]}>
                                Wrong only
                            </Text>
                        </Pressable>
                    </View>

                    {loading ? (
                        <View style={styles.loadingWrap}>
                            <ActivityIndicator color={colors.primary} />
                        </View>
                    ) : answers.length === 0 ? (
                        <View style={styles.emptyWrap}>
                            <EmptyState
                                variant="compact"
                                title="No answers yet"
                                description="Answer a few questions in practice, a mock test, or a paper and they'll show up here."
                                mascot="encouraging"
                                actionLabel="Start practising"
                                onAction={() => router.push("/(tabs)/practice")}
                            />
                        </View>
                    ) : (
                        answers.map((answer, index) => (
                            <View
                                key={answer.id}
                                style={[styles.row, index === 0 ? styles.rowFirst : null]}
                            >
                                <View
                                    style={[
                                        styles.dot,
                                        answer.is_correct ? styles.dotCorrect : styles.dotWrong,
                                    ]}
                                />
                                <View style={styles.rowBody}>
                                    <Text style={styles.rowQuestion} numberOfLines={2}>
                                        {answer.question_text || "Question unavailable"}
                                    </Text>
                                    <Text style={styles.rowMeta}>
                                        {answer.subject_name} · {formatWhen(answer.answered_at)}
                                    </Text>
                                    {!answer.is_correct && answer.correct_answer ? (
                                        <Text style={styles.answerLine}>
                                            Correct answer: {answer.correct_answer.toUpperCase()}
                                        </Text>
                                    ) : null}
                                </View>
                            </View>
                        ))
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}
