// Performance — subject accuracy and trend, all derived from answer_events.
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcon } from "../../components/ui/MaterialIcon";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatTile } from "../../components/profile/StatTile";
import { useProfileStats } from "../../hooks/useProfileStats";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import type { SubjectStat } from "../../types";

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
        overallCard: {
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            padding: SPACING[4],
            gap: SPACING[3],
        },
        overallTop: { flexDirection: "row" as const, alignItems: "flex-end" as const, gap: SPACING[2] },
        overallValue: {
            fontFamily: TYPOGRAPHY.fontFamily.extrabold,
            fontSize: 32,
            fontWeight: TYPOGRAPHY.fontWeight.extrabold,
            lineHeight: 36,
        },
        overallPercent: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            paddingBottom: 5,
        },
        overallLabel: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        statRow: { flexDirection: "row" as const, gap: SPACING[3] },
        sectionLabel: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            letterSpacing: 0.8,
            textTransform: "uppercase" as const,
            color: colors.onSurfaceVariant,
            marginLeft: SPACING[1],
        },
        subjectCard: {
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            padding: SPACING[4],
            gap: SPACING[2],
        },
        subjectTop: { flexDirection: "row" as const, alignItems: "center" as const, gap: SPACING[2] },
        subjectName: {
            flex: 1,
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
        },
        subjectValue: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
        },
        track: {
            height: 8,
            borderRadius: 4,
            backgroundColor: colors.surfaceContainer,
            overflow: "hidden" as const,
        },
        fill: { height: "100%" as const, borderRadius: 4 },
        subjectMeta: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        trendRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 4 },
        trendText: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        loadingWrap: { paddingVertical: 48, alignItems: "center" as const },
        emptyWrap: { paddingVertical: SPACING[6] },
    };
}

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

export default function PerformanceScreen() {
    const router = useRouter();
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const { stats, subjects, loading, refreshing, error, refresh } = useProfileStats();

    const overall = stats?.accuracy ?? 0;
    const ranked = [...subjects].sort((a, b) => a.accuracy - b.accuracy);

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
                <Text style={styles.headerTitle}>Performance</Text>
            </View>

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={refresh}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                }
            >
                {loading && !stats ? (
                    <View style={styles.loadingWrap}>
                        <ActivityIndicator color={colors.primary} />
                    </View>
                ) : (
                    <>
                        <View style={styles.overallCard}>
                            <View style={styles.overallTop}>
                                <Text style={[styles.overallValue, { color: accuracyColor(colors, overall) }]}>
                                    {overall}%
                                </Text>
                                <Text style={[styles.overallPercent, { color: accuracyColor(colors, overall) }]}>
                                    overall accuracy
                                </Text>
                            </View>
                            <Text style={styles.overallLabel}>
                                Across practice, mock tests, and previous-year papers.
                            </Text>
                            <View style={styles.statRow}>
                                <StatTile icon="quiz" value={`${stats?.attempted ?? 0}`} label="Answered" />
                                <StatTile
                                    icon="check_circle"
                                    tone="success"
                                    value={`${stats?.correct ?? 0}`}
                                    label="Correct"
                                />
                                <StatTile
                                    icon="cancel"
                                    tone="streak"
                                    value={`${stats?.wrong ?? 0}`}
                                    label="Wrong"
                                />
                            </View>
                        </View>

                        {error ? (
                            <Text style={[styles.subjectMeta, { color: colors.error }]}>{error}</Text>
                        ) : null}

                        {ranked.length === 0 ? (
                            <View style={styles.emptyWrap}>
                                <EmptyState
                                    title="No performance data yet"
                                    description="Answer questions in practice or a mock test and your subject breakdown will appear here."
                                    mascot="encouraging"
                                    actionLabel="Start practising"
                                    onAction={() => router.push("/(tabs)/practice")}
                                />
                            </View>
                        ) : (
                            <>
                                <Text style={styles.sectionLabel}>Subjects</Text>
                                {ranked.map((subject) => (
                                    <View key={subject.subject_id} style={styles.subjectCard}>
                                        <View style={styles.subjectTop}>
                                            <Text style={styles.subjectName}>{subject.name}</Text>
                                            <Text
                                                style={[
                                                    styles.subjectValue,
                                                    { color: accuracyColor(colors, subject.accuracy) },
                                                ]}
                                            >
                                                {subject.accuracy}%
                                            </Text>
                                        </View>
                                        <View style={styles.track}>
                                            <View
                                                style={[
                                                    styles.fill,
                                                    {
                                                        width: `${Math.min(subject.accuracy, 100)}%`,
                                                        backgroundColor: accuracyColor(
                                                            colors,
                                                            subject.accuracy
                                                        ),
                                                    },
                                                ]}
                                            />
                                        </View>
                                        <View style={layout.rowBetween}>
                                            <Text style={styles.subjectMeta}>
                                                {subject.correct}/{subject.attempted} correct
                                            </Text>
                                            <View style={styles.trendRow}>
                                                <MaterialIcon
                                                    name="trending_up"
                                                    size={14}
                                                    color={colors.onSurfaceVariant}
                                                />
                                                <Text style={styles.trendText}>{trendLabel(subject)}</Text>
                                            </View>
                                        </View>
                                    </View>
                                ))}
                            </>
                        )}
                    </>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}
