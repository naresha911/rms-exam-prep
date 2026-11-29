// Mistakes — recent wrong answers from answer_events, grouped by subject.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcon } from "../../components/ui/MaterialIcon";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatTile } from "../../components/profile/StatTile";
import { LatexText } from "../../components/questions/LatexText";
import { fetchRecentAnswers } from "../../lib/activity";
import { useAppStore } from "../../store/useAppStore";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import type { RecentAnswer } from "../../types";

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
        listContent: { padding: SPACING[4], gap: SPACING[3], paddingBottom: SPACING[8] },
        statRow: { flexDirection: "row" as const, gap: SPACING[3] },
        intro: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        card: {
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            padding: SPACING[4],
            gap: SPACING[3],
        },
        tagRow: { flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const },
        tag: {
            paddingHorizontal: SPACING[2],
            paddingVertical: 3,
            borderRadius: BORDER_RADIUS.full,
            backgroundColor: colors.errorLight,
        },
        tagText: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.error,
        },
        when: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        answers: { gap: SPACING[2] },
        answerBox: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            gap: SPACING[2],
            padding: SPACING[3],
            borderRadius: BORDER_RADIUS.lg,
            borderWidth: 1,
        },
        wrongBox: { backgroundColor: colors.errorLight, borderColor: colors.error },
        rightBox: { backgroundColor: colors.successLight, borderColor: colors.success },
        answerBody: { flex: 1, minWidth: 0 },
        answerCaption: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
        },
        wrongCaption: { color: colors.error },
        rightCaption: { color: colors.success },
        answerText: {
            marginTop: 2,
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.sm,
            color: colors.onSurface,
        },
        expandButton: { paddingVertical: SPACING[1] },
        expandLabel: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.primary,
        },
        explanation: {
            padding: SPACING[3],
            backgroundColor: colors.infoLight,
            borderRadius: BORDER_RADIUS.lg,
        },
        explanationTitle: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.info,
            marginBottom: 4,
        },
        loadingWrap: { paddingVertical: 48, alignItems: "center" as const },
    };
}

function formatWhen(iso: string): string {
    const date = new Date(iso);
    const diffDays = Math.floor((Date.now() - date.getTime()) / 86400000);
    if (diffDays <= 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays} days ago`;
    return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function MistakesScreen() {
    const router = useRouter();
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const isAuthenticated = useAppStore((state) => state.isAuthenticated);

    const [mistakes, setMistakes] = useState<RecentAnswer[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [expandedId, setExpandedId] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!isAuthenticated) {
            setLoading(false);
            setRefreshing(false);
            return;
        }
        try {
            const { data, error } = await fetchRecentAnswers({ limit: 60, onlyWrong: true });
            if (!error) setMistakes(data);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [isAuthenticated]);

    useEffect(() => {
        setLoading(true);
        load();
    }, [load]);

    const subjectCount = useMemo(
        () => new Set(mistakes.map((mistake) => mistake.subject_name)).size,
        [mistakes]
    );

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
                <Text style={styles.headerTitle}>Mistakes</Text>
            </View>

            {loading ? (
                <View style={styles.loadingWrap}>
                    <ActivityIndicator color={colors.primary} />
                </View>
            ) : mistakes.length === 0 ? (
                <EmptyState
                    title="No mistakes yet"
                    description="Questions you get wrong in practice, mocks, or papers will appear here so you can review them."
                    mascot="celebrating"
                    actionLabel="Start practising"
                    onAction={() => router.push("/(tabs)/practice")}
                />
            ) : (
                <ScrollView
                    contentContainerStyle={styles.listContent}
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
                    <View style={styles.statRow}>
                        <StatTile icon="cancel" tone="streak" value={`${mistakes.length}`} label="Wrong answers" />
                        <StatTile icon="menu_book" value={`${subjectCount}`} label="Subjects" />
                    </View>
                    <Text style={styles.intro}>
                        Review what went wrong — understanding each mistake is the fastest way to improve.
                    </Text>

                    {mistakes.map((item) => {
                        const isExpanded = expandedId === item.id;
                        const selectedLabel = item.selected_options?.[0]?.toUpperCase() ?? "Not answered";

                        return (
                            <View key={item.id} style={styles.card}>
                                <View style={styles.tagRow}>
                                    <View style={styles.tag}>
                                        <Text style={styles.tagText}>{item.subject_name}</Text>
                                    </View>
                                    <Text style={styles.when}>{formatWhen(item.answered_at)}</Text>
                                </View>

                                <LatexText
                                    content={item.question_text || "Question text unavailable"}
                                    color={colors.onSurface}
                                    fontSize={TYPOGRAPHY.fontSize.base}
                                    fontWeight="600"
                                />

                                <View style={styles.answers}>
                                    <View style={[styles.answerBox, styles.wrongBox]}>
                                        <MaterialIcon name="cancel" size={16} color={colors.error} filled />
                                        <View style={styles.answerBody}>
                                            <Text style={[styles.answerCaption, styles.wrongCaption]}>
                                                Your answer
                                            </Text>
                                            <Text style={styles.answerText}>{selectedLabel}</Text>
                                        </View>
                                    </View>
                                    <View style={[styles.answerBox, styles.rightBox]}>
                                        <MaterialIcon name="check_circle" size={16} color={colors.success} filled />
                                        <View style={styles.answerBody}>
                                            <Text style={[styles.answerCaption, styles.rightCaption]}>
                                                Correct answer
                                            </Text>
                                            <Text style={styles.answerText}>
                                                {(item.correct_answer || "Unavailable").toUpperCase()}
                                            </Text>
                                        </View>
                                    </View>
                                </View>

                                {item.explanation ? (
                                    <>
                                        <Pressable
                                            onPress={() => setExpandedId(isExpanded ? null : item.id)}
                                            style={({ pressed }) => [styles.expandButton, pressed ? layout.pressed : null]}
                                            accessibilityRole="button"
                                        >
                                            <Text style={styles.expandLabel}>
                                                {isExpanded ? "Hide explanation" : "Show explanation"}
                                            </Text>
                                        </Pressable>
                                        {isExpanded ? (
                                            <View style={styles.explanation}>
                                                <Text style={styles.explanationTitle}>
                                                    Why this is the correct answer
                                                </Text>
                                                <LatexText
                                                    content={item.explanation}
                                                    color={colors.onSurfaceVariant}
                                                    fontSize={TYPOGRAPHY.fontSize.sm}
                                                    lineHeight={20}
                                                />
                                            </View>
                                        ) : null}
                                    </>
                                ) : null}
                            </View>
                        );
                    })}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}
