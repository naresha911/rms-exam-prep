// TodayCard — today's practice progress against the daily goal.
import { Text, View } from "react-native";
import { MaterialIcon } from "../ui/MaterialIcon";
import { BORDER_RADIUS, SPACING, TYPOGRAPHY } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import type { ProfileStats } from "../../types";

interface TodayCardProps {
    stats: ProfileStats | null;
}

function createStyles(colors: ColorPalette) {
    return {
        card: {
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            backgroundColor: colors.surfaceContainerLowest,
            padding: SPACING[4],
        },
        headerRow: {
            gap: SPACING[2],
        },
        title: {
            flex: 1,
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurface,
        },
        goalPill: {
            paddingHorizontal: SPACING[2] + 2,
            paddingVertical: 3,
            borderRadius: BORDER_RADIUS.full,
        },
        goalPillMet: { backgroundColor: colors.successLight },
        goalPillPending: { backgroundColor: colors.surfaceContainer },
        goalTextMet: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.success,
        },
        goalTextPending: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurfaceVariant,
        },
        body: {
            marginTop: SPACING[4],
            gap: SPACING[4],
        },
        ringColumn: {
            width: 96,
            alignItems: "center" as const,
        },
        value: {
            fontFamily: TYPOGRAPHY.fontFamily.extrabold,
            fontSize: TYPOGRAPHY.fontSize["2xl"],
            fontWeight: TYPOGRAPHY.fontWeight.extrabold,
            color: colors.onSurface,
        },
        valueCaption: {
            marginTop: 2,
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        breakdown: {
            flex: 1,
            gap: SPACING[2],
        },
        chip: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            gap: 6,
            paddingVertical: 6,
            paddingHorizontal: SPACING[2] + 2,
            borderRadius: BORDER_RADIUS.lg,
        },
        chipCorrect: { backgroundColor: colors.successLight },
        chipWrong: { backgroundColor: colors.errorLight },
        chipNeutral: { backgroundColor: colors.surfaceContainer },
        chipValue: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
        },
        chipLabel: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        hint: {
            marginTop: SPACING[3],
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
    };
}

export function TodayCard({ stats }: TodayCardProps) {
    const styles = useThemedStyles(createStyles);
    const colors = useColors();

    const attempted = stats?.today_attempted ?? 0;
    const correct = stats?.today_correct ?? 0;
    const wrong = stats?.today_wrong ?? 0;
    const goal = stats?.daily_goal ?? 20;
    const met = stats?.goal_met ?? false;
    const ratio = goal > 0 ? Math.min(attempted / goal, 1) : 0;
    const remaining = Math.max(goal - attempted, 0);

    return (
        <View style={styles.card}>
            <View style={[layout.rowBetween, styles.headerRow]}>
                <Text style={styles.title}>Today's progress</Text>
                <View style={[styles.goalPill, met ? styles.goalPillMet : styles.goalPillPending]}>
                    <Text style={met ? styles.goalTextMet : styles.goalTextPending}>
                        {met ? "Goal met" : `Goal ${goal}`}
                    </Text>
                </View>
            </View>

            <View style={[layout.row, styles.body]}>
                <View style={styles.ringColumn}>
                    <Text style={styles.value}>{attempted}</Text>
                    <Text style={styles.valueCaption}>of {goal}</Text>
                </View>
                <View style={styles.breakdown}>
                    <View style={styles.chip}>
                        <MaterialIcon name="trending_up" size={16} color={colors.onSurfaceVariant} />
                        <Text style={[styles.chipValue, { color: colors.onSurface }]}>
                            {Math.round(ratio * 100)}%
                        </Text>
                        <Text style={styles.chipLabel}>of daily goal</Text>
                    </View>
                    <View style={[layout.row, { gap: SPACING[2] }]}>
                        <View style={[styles.chip, styles.chipCorrect, { flex: 1 }]}>
                            <MaterialIcon name="check_circle" size={16} color={colors.success} filled />
                            <Text style={[styles.chipValue, { color: colors.success }]}>{correct}</Text>
                            <Text style={styles.chipLabel}>correct</Text>
                        </View>
                        <View style={[styles.chip, styles.chipWrong, { flex: 1 }]}>
                            <MaterialIcon name="cancel" size={16} color={colors.error} filled />
                            <Text style={[styles.chipValue, { color: colors.error }]}>{wrong}</Text>
                            <Text style={styles.chipLabel}>wrong</Text>
                        </View>
                    </View>
                </View>
            </View>

            <Text style={styles.hint}>
                {met
                    ? "Daily target complete — anything more is a bonus."
                    : `${remaining} question${remaining === 1 ? "" : "s"} left to hit today's target.`}
            </Text>
        </View>
    );
}

export default TodayCard;
