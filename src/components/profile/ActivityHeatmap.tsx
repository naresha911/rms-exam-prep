// ActivityHeatmap — 30-day practice grid, one cell per day.
import { Text, View } from "react-native";
import { BORDER_RADIUS, SPACING, TYPOGRAPHY } from "../../constants";
import { useColors, useThemedStyles, type ColorPalette } from "../../theme";
import type { DailyActivity } from "../../types";

interface ActivityHeatmapProps {
    days: DailyActivity[];
    goal?: number;
}

function createStyles(colors: ColorPalette) {
    return {
        wrap: {
            gap: SPACING[2],
        },
        grid: {
            flexDirection: "row" as const,
            flexWrap: "wrap" as const,
            gap: 6,
        },
        cell: {
            width: 28,
            height: 28,
            borderRadius: BORDER_RADIUS.md,
        },
        empty: { backgroundColor: colors.surfaceContainer },
        low: { backgroundColor: colors.primaryFixed },
        mid: { backgroundColor: colors.primaryLight },
        high: { backgroundColor: colors.primary },
        legend: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            gap: 6,
            marginTop: SPACING[1],
        },
        legendText: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        legendCell: {
            width: 12,
            height: 12,
            borderRadius: 3,
        },
    };
}

export function ActivityHeatmap({ days, goal = 20 }: ActivityHeatmapProps) {
    const styles = useThemedStyles(createStyles);
    const colors = useColors();

    const intensity = (attempted: number) => {
        if (attempted <= 0) return styles.empty;
        if (attempted >= goal) return styles.high;
        if (attempted >= Math.max(2, Math.round(goal / 2))) return styles.mid;
        return styles.low;
    };

    return (
        <View style={styles.wrap}>
            <View style={styles.grid}>
                {days.map((day) => (
                    <View
                        key={day.date}
                        style={[styles.cell, intensity(day.attempted)]}
                        accessibilityLabel={`${day.date}: ${day.attempted} answered`}
                    />
                ))}
            </View>
            <View style={styles.legend}>
                <Text style={styles.legendText}>Less</Text>
                <View style={[styles.legendCell, styles.empty]} />
                <View style={[styles.legendCell, styles.low]} />
                <View style={[styles.legendCell, styles.mid]} />
                <View style={[styles.legendCell, styles.high]} />
                <Text style={styles.legendText}>More</Text>
                <Text style={[styles.legendText, { color: colors.onSurfaceVariant }]}>
                    · {goal} = daily goal
                </Text>
            </View>
        </View>
    );
}

export default ActivityHeatmap;
