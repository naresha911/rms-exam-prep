// QuestionPalette — question navigator for mock tests matching Stitch mock_test_interface.
// Circular indicators: success-green=answered, error=skipped, warning-amber=marked for review,
// primary=current (with ring), outline=unanswered.
// Per Stitch: sticky sidebar on tablet (md+), FAB on mobile, legend footer.

import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SPACING, TYPOGRAPHY } from "../../constants";
import { layout, useThemedStyles, type ColorPalette } from "../../theme";

export type PaletteState =
    | "unanswered"
    | "answered"
    | "skipped"
    | "marked"
    | "correct"
    | "wrong"
    | "current";

interface QuestionPaletteProps {
    total: number;
    current?: number;       // 1-based
    states?: Record<number, PaletteState>; // map of question index → state
    onQuestionPress?: (index: number) => void;
    /** "full" (default) keeps the wide-rail layout; "compact" tightens the grid for the analysis tab. */
    legendVariant?: "full" | "compact";
    /** Set false when the palette already sits inside a scrollable parent. */
    scrollable?: boolean;
    style?: any;
}

const BUBBLE = {
    unanswered: "bubbleUnanswered",
    answered: "bubbleAnswered",
    skipped: "bubbleSkipped",
    marked: "bubbleMarked",
    correct: "bubbleCorrect",
    wrong: "bubbleWrong",
    current: "bubbleCurrent",
} as const;

const LEGEND = [
    { key: "answered", label: "Answered", dot: "legendAnswered" },
    { key: "correct", label: "Correct", dot: "legendCorrect" },
    { key: "wrong", label: "Wrong", dot: "legendWrong" },
    { key: "skipped", label: "Skipped", dot: "legendSkipped" },
    { key: "marked", label: "Marked for Review", dot: "legendMarked" },
    { key: "unanswered", label: "Unanswered", dot: "legendUnanswered" },
] as const;

const COMPACT_LEGEND_KEYS = ["correct", "wrong", "marked", "unanswered"] as const;

function createStyles(colors: ColorPalette) {
    return {
        container: {
            padding: SPACING[4],
        },
        header: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.base,
            color: colors.onSurface,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            marginBottom: SPACING[4],
        },
        grid: {
            flexDirection: "row" as const,
            flexWrap: "wrap" as const,
            gap: SPACING[2],
        },
        bubble: {
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: "center" as const,
            justifyContent: "center" as const,
            backgroundColor: "transparent",
            borderWidth: 2,
        },
        bubbleUnanswered: { borderColor: colors.outlineVariant },
        bubbleAnswered: { borderColor: colors["success-green"] },
        bubbleSkipped: { borderColor: colors.outline },
        bubbleMarked: { borderColor: colors["warning-amber"] },
        bubbleCorrect: {
            borderColor: colors.success,
            backgroundColor: colors.successLight,
        },
        bubbleWrong: {
            borderColor: colors.error,
            backgroundColor: colors.errorLight,
        },
        bubbleCurrent: {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
            shadowColor: colors.primary,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.3,
            shadowRadius: 4,
            elevation: 4,
        },
        bubbleCurrentCorrect: {
            backgroundColor: colors.success,
            borderColor: colors.success,
        },
        bubbleCurrentWrong: {
            backgroundColor: colors.error,
            borderColor: colors.error,
        },
        bubbleText: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurfaceVariant,
        },
        bubbleTextCurrent: {
            color: colors.onPrimary,
        },
        legend: {
            marginTop: SPACING[4],
            paddingTop: SPACING[4],
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
            gap: SPACING[2],
        },
        legendItem: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            gap: SPACING[2],
        },
        legendDot: {
            width: 12,
            height: 12,
            borderRadius: 6,
        },
        legendAnswered: { backgroundColor: colors["success-green"] },
        legendCorrect: { backgroundColor: colors.success },
        legendWrong: { backgroundColor: colors.error },
        legendSkipped: { backgroundColor: colors.outline },
        legendMarked: { backgroundColor: colors["warning-amber"] },
        legendUnanswered: {
            backgroundColor: "transparent",
            borderWidth: 2,
            borderColor: colors.outlineVariant,
        },
        legendCompact: {
            flexDirection: "row" as const,
            flexWrap: "wrap" as const,
            gap: SPACING[3],
        },
        legendLabel: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
        },
    };
}

export const QuestionPalette: React.FC<QuestionPaletteProps> = ({
    total,
    current = 1,
    states = {},
    onQuestionPress,
    legendVariant = "full",
    scrollable = true,
    style,
}) => {
    const styles = useThemedStyles(createStyles);

    const getState = (idx: number): PaletteState => {
        if (idx + 1 === current) return "current";
        return states[idx] ?? "unanswered";
    };

    const legendItems =
        legendVariant === "compact"
            ? LEGEND.filter((item) =>
                  (COMPACT_LEGEND_KEYS as readonly string[]).includes(item.key),
              )
            : LEGEND;

    const bubbles = Array.from({ length: total }, (_, i) => {
        const state = getState(i);
        const isCurrent = state === "current";
        const underlying = states[i];
        return (
            <Pressable
                key={i}
                onPress={() => onQuestionPress?.(i)}
                style={({ pressed }) => [
                    styles.bubble,
                    styles[BUBBLE[state]],
                    isCurrent && underlying === "correct" && styles.bubbleCurrentCorrect,
                    isCurrent && underlying === "wrong" && styles.bubbleCurrentWrong,
                    pressed && layout.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Question ${i + 1}, ${underlying ?? "unanswered"}`}
            >
                <Text style={[styles.bubbleText, isCurrent && styles.bubbleTextCurrent]}>
                    {i + 1}
                </Text>
            </Pressable>
        );
    });

    return (
        <View style={[styles.container, style]}>
            <Text style={styles.header}>Question Palette</Text>
            {scrollable ? (
                <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
                    {bubbles}
                </ScrollView>
            ) : (
                <View style={styles.grid}>{bubbles}</View>
            )}

            <View style={[styles.legend, legendVariant === "compact" && styles.legendCompact]}>
                {legendItems.map((item) => (
                    <View key={item.key} style={styles.legendItem}>
                        <View style={[styles.legendDot, styles[item.dot]]} />
                        <Text style={styles.legendLabel}>{item.label}</Text>
                    </View>
                ))}
            </View>
        </View>
    );
};

export default QuestionPalette;
