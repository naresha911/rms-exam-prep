// Leaderboard — real weekly/all-time ranking across students.
// Only public fields are returned by the server (name + counts), and students
// can opt out from Settings.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcon } from "../../components/ui/MaterialIcon";
import { EmptyState } from "../../components/ui/EmptyState";
import { fetchLeaderboard } from "../../lib/activity";
import { useAppStore } from "../../store/useAppStore";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import type { LeaderboardEntry, LeaderboardPeriod } from "../../types";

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
        scrollContent: { padding: SPACING[4], gap: SPACING[3], paddingBottom: SPACING[8] },
        segment: {
            flexDirection: "row" as const,
            backgroundColor: colors.surfaceContainer,
            borderRadius: BORDER_RADIUS.full,
            padding: 3,
        },
        segmentItem: {
            flex: 1,
            paddingVertical: 8,
            borderRadius: BORDER_RADIUS.full,
            alignItems: "center" as const,
        },
        segmentItemActive: { backgroundColor: colors.primary },
        segmentText: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurfaceVariant,
        },
        segmentTextActive: { color: colors.onPrimary },
        caption: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            marginLeft: SPACING[1],
        },
        listCard: {
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            overflow: "hidden" as const,
        },
        row: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            gap: SPACING[3],
            paddingVertical: SPACING[3],
            paddingHorizontal: SPACING[4],
            minHeight: 60,
        },
        rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.outlineVariant },
        rank: {
            width: 28,
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurfaceVariant,
            textAlign: "center" as const,
        },
        rankTop: { color: colors.xpGold },
        body: { flex: 1, minWidth: 0 },
        name: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
        },
        meta: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            marginTop: 2,
        },
        value: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurface,
        },
        valueLabel: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: 10,
            color: colors.onSurfaceVariant,
            textAlign: "right" as const,
        },
        loadingWrap: { paddingVertical: 48, alignItems: "center" as const },
    };
}

export default function LeaderboardScreen() {
    const router = useRouter();
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const isAuthenticated = useAppStore((state) => state.isAuthenticated);

    const [period, setPeriod] = useState<LeaderboardPeriod>("week");
    const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const load = useCallback(async () => {
        if (!isAuthenticated) {
            setLoading(false);
            setRefreshing(false);
            return;
        }
        try {
            const { data, error } = await fetchLeaderboard(period, 20);
            if (!error) setEntries(data);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [isAuthenticated, period]);

    useEffect(() => {
        setLoading(true);
        load();
    }, [load]);

    const myEntry = entries.find((entry) => entry.is_me);
    const others = entries.filter((entry) => !entry.is_me);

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
                <Text style={styles.headerTitle}>Leaderboard</Text>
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
                <View style={styles.segment}>
                    <Pressable
                        onPress={() => setPeriod("week")}
                        style={[styles.segmentItem, period === "week" ? styles.segmentItemActive : null]}
                        accessibilityRole="button"
                    >
                        <Text
                            style={[styles.segmentText, period === "week" ? styles.segmentTextActive : null]}
                        >
                            This week
                        </Text>
                    </Pressable>
                    <Pressable
                        onPress={() => setPeriod("all")}
                        style={[styles.segmentItem, period === "all" ? styles.segmentItemActive : null]}
                        accessibilityRole="button"
                    >
                        <Text
                            style={[styles.segmentText, period === "all" ? styles.segmentTextActive : null]}
                        >
                            All time
                        </Text>
                    </Pressable>
                </View>

                <Text style={styles.caption}>
                    Ranked by correct answers. Ties go to the cadet who answered more questions.
                </Text>

                {loading ? (
                    <View style={styles.loadingWrap}>
                        <ActivityIndicator color={colors.primary} />
                    </View>
                ) : entries.length === 0 ? (
                    <EmptyState
                        title="No rankings yet"
                        description={
                            period === "week"
                                ? "Nobody has answered questions this week. Be the first on the board."
                                : "Once cadets start practising, the all-time board will fill up."
                        }
                        mascot="encouraging"
                        actionLabel="Start practising"
                        onAction={() => router.push("/(tabs)/practice")}
                    />
                ) : (
                    <>
                        <View style={styles.listCard}>
                            {others.map((entry, index) => (
                                <View
                                    key={`${entry.rank}-${entry.display_name}-${index}`}
                                    style={[styles.row, index < others.length - 1 ? styles.rowBorder : null]}
                                >
                                    <Text style={[styles.rank, entry.rank <= 3 ? styles.rankTop : null]}>
                                        {entry.rank}
                                    </Text>
                                    <View style={styles.body}>
                                        <Text style={styles.name} numberOfLines={1}>
                                            {entry.display_name}
                                        </Text>
                                        <Text style={styles.meta}>
                                            {entry.correct}/{entry.attempted} correct · {entry.accuracy}%
                                        </Text>
                                    </View>
                                    <View>
                                        <Text style={styles.value}>{entry.xp.toLocaleString("en-IN")}</Text>
                                        <Text style={styles.valueLabel}>XP</Text>
                                    </View>
                                </View>
                            ))}
                        </View>

                        {myEntry ? (
                            <View style={[styles.listCard, { backgroundColor: colors.primaryFixed }]}>
                                <View style={styles.row}>
                                    <Text style={[styles.rank, styles.rankTop]}>{myEntry.rank}</Text>
                                    <View style={styles.body}>
                                        <Text style={styles.name}>You</Text>
                                        <Text style={styles.meta}>
                                            {myEntry.correct}/{myEntry.attempted} correct ·{" "}
                                            {myEntry.accuracy}%
                                        </Text>
                                    </View>
                                    <View>
                                        <Text style={styles.value}>
                                            {myEntry.xp.toLocaleString("en-IN")}
                                        </Text>
                                        <Text style={styles.valueLabel}>XP</Text>
                                    </View>
                                </View>
                            </View>
                        ) : null}
                    </>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}
