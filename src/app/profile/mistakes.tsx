// Weak areas — sections with the lowest accuracy, derived from session summaries.
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcon } from "../../components/ui/MaterialIcon";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatTile } from "../../components/profile/StatTile";
import { useProfileStats } from "../../hooks/useProfileStats";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import type { SubjectStat } from "../../types";

function accuracyColor(colors: ColorPalette, accuracy: number): string {
    if (accuracy >= 80) return colors.success;
    if (accuracy >= 60) return colors.primary;
    if (accuracy >= 40) return colors.warning;
    return colors.error;
}

function trendLabel(section: SubjectStat): string {
    if (section.recent_accuracy == null || section.prior_accuracy == null) {
        return "Not enough data yet";
    }
    const delta = section.recent_accuracy - section.prior_accuracy;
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
        listContent: { padding: SPACING[4], gap: SPACING[3], paddingBottom: SPACING[8] },
        statRow: { flexDirection: "row" as const, gap: SPACING[3] },
        intro: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            marginLeft: SPACING[1],
        },
        card: {
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            padding: SPACING[4],
            gap: SPACING[2],
        },
        cardTop: { flexDirection: "row" as const, alignItems: "center" as const, gap: SPACING[2] },
        sectionName: {
            flex: 1,
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
        },
        accuracy: {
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
        cardMetaRow: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            justifyContent: "space-between" as const,
        },
        cardMeta: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        practiseButton: {
            marginTop: SPACING[1],
            flexDirection: "row" as const,
            alignItems: "center" as const,
            justifyContent: "center" as const,
            gap: SPACING[1],
            paddingVertical: SPACING[2],
            borderRadius: BORDER_RADIUS.lg,
            backgroundColor: colors.primaryFixed,
        },
        practiseText: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.primary,
        },
        loadingWrap: { paddingVertical: 48, alignItems: "center" as const },
    };
}

export default function WeakAreasScreen() {
    const router = useRouter();
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const { subjects, loading, refreshing, refresh } = useProfileStats();

    const weak = [...subjects]
        .filter((section) => section.attempted > 0)
        .sort((a, b) => a.accuracy - b.accuracy);
    const focusCount = weak.filter((section) => section.accuracy < 60).length;
    const lowest = weak[0]?.accuracy ?? 0;

    const practise = (section: SubjectStat) => {
        if (section.subject_id != null) {
            router.push(`/practice/session?subjectId=${section.subject_id}&count=10`);
        } else {
            router.push("/(tabs)/practice");
        }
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
                <Text style={styles.headerTitle}>Weak areas</Text>
            </View>

            {loading && weak.length === 0 ? (
                <View style={styles.loadingWrap}>
                    <Text style={styles.intro}>Loading your sections…</Text>
                </View>
            ) : weak.length === 0 ? (
                <EmptyState
                    title="Nothing to work on yet"
                    description="Answer questions in practice, a mock test, or a paper and your weakest sections will show up here."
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
                            onRefresh={refresh}
                            tintColor={colors.primary}
                            colors={[colors.primary]}
                        />
                    }
                >
                    <View style={styles.statRow}>
                        <StatTile
                            icon="warning"
                            tone="streak"
                            value={`${focusCount}`}
                            label="Below 60%"
                        />
                        <StatTile
                            icon="trending_down"
                            value={`${lowest}%`}
                            label="Lowest accuracy"
                        />
                    </View>
                    <Text style={styles.intro}>
                        Sections are ordered by accuracy. A little focused practice moves you up fastest.
                    </Text>

                    {weak.map((section) => {
                        const tone = accuracyColor(colors, section.accuracy);
                        return (
                            <View key={section.key} style={styles.card}>
                                <View style={styles.cardTop}>
                                    <Text style={styles.sectionName}>{section.name}</Text>
                                    <Text style={[styles.accuracy, { color: tone }]}>
                                        {section.accuracy}%
                                    </Text>
                                </View>
                                <View style={styles.track}>
                                    <View
                                        style={[
                                            styles.fill,
                                            {
                                                width: `${Math.min(section.accuracy, 100)}%`,
                                                backgroundColor: tone,
                                            },
                                        ]}
                                    />
                                </View>
                                <View style={styles.cardMetaRow}>
                                    <Text style={styles.cardMeta}>
                                        {section.correct}/{section.attempted} correct
                                    </Text>
                                    <Text style={styles.cardMeta}>{trendLabel(section)}</Text>
                                </View>
                                <Pressable
                                    onPress={() => practise(section)}
                                    style={({ pressed }) => [
                                        styles.practiseButton,
                                        pressed ? layout.pressed : null,
                                    ]}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Practise ${section.name}`}
                                >
                                    <Text style={styles.practiseText}>Practise this section</Text>
                                    <MaterialIcon name="arrow_forward" size={16} color={colors.primary} />
                                </Pressable>
                            </View>
                        );
                    })}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}
