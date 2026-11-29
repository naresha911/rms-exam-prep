// LiveAnalysis — in-session progress surface rendered on the Analysis tab.
// Pure presentation: all numbers arrive pre-derived from useSessionAnalysis so
// practice and mock-test sessions share one view.

import React from "react";
import { ScrollView, Text, View } from "react-native";
import { GradientProgressBar } from "../shared/GradientProgressBar";
import { QuestionPalette } from "./QuestionPalette";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { useThemedStyles, type ColorPalette } from "../../theme";
import { useResponsive } from "../../hooks/useResponsive";
import type { SessionAnalysis } from "./useSessionAnalysis";

interface LiveAnalysisProps {
    analysis: SessionAnalysis;
    /** 0-based index of the question the session is currently on. */
    currentIndex: number;
    /** 0–1 completion of the session. */
    progress: number;
    /** e.g. "Elapsed" or "Time left". */
    timeCaption: string;
    /** e.g. "12:40". */
    timeValue: string;
    onQuestionPress: (index: number) => void;
}

type StatTone = "neutral" | "correct" | "wrong" | "accuracy";

const STAT_CELL = {
    neutral: "statNeutral",
    correct: "statCorrect",
    wrong: "statWrong",
    accuracy: "statAccuracy",
} as const;

const STAT_VALUE = {
    neutral: "statValueNeutral",
    correct: "statValueCorrect",
    wrong: "statValueWrong",
    accuracy: "statValueAccuracy",
} as const;

function createStyles(colors: ColorPalette) {
    return {
        scrollView: {
            flex: 1,
        },
        scroll: {
            padding: SPACING[4],
            paddingBottom: SPACING[6],
        },
        column: {
            width: "100%" as const,
            maxWidth: 720,
            alignSelf: "center" as const,
        },
        columnTablet: {
            paddingVertical: SPACING[2],
        },
        scoreStrip: {
            flexDirection: "row" as const,
            gap: SPACING[2],
            marginBottom: SPACING[5],
        },
        statCell: {
            flex: 1,
            alignItems: "center" as const,
            justifyContent: "center" as const,
            paddingVertical: SPACING[3],
            borderRadius: BORDER_RADIUS.lg,
            borderWidth: 1,
        },
        statNeutral: {
            backgroundColor: colors.surfaceContainerLow,
            borderColor: colors.outlineVariant,
        },
        statCorrect: {
            backgroundColor: colors.successLight,
            borderColor: colors.successLight,
        },
        statWrong: {
            backgroundColor: colors.errorLight,
            borderColor: colors.errorLight,
        },
        statAccuracy: {
            backgroundColor: colors.primaryFixed,
            borderColor: colors.primaryFixed,
        },
        statValue: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.xl,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            fontVariant: ["tabular-nums"] as const,
        },
        statValueNeutral: { color: colors.onSurface },
        statValueCorrect: { color: colors.successText },
        statValueWrong: { color: colors.errorText },
        statValueAccuracy: { color: colors.onPrimaryFixedVariant },
        statLabel: {
            marginTop: 2,
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.textSecondary,
        },
        progressCard: {
            padding: SPACING[4],
            borderRadius: BORDER_RADIUS.xl,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            backgroundColor: colors.surfaceContainerLowest,
            marginBottom: SPACING[5],
        },
        progressHead: {
            flexDirection: "row" as const,
            alignItems: "baseline" as const,
            justifyContent: "space-between" as const,
            marginBottom: SPACING[3],
        },
        progressTitle: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
        },
        progressCount: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurfaceVariant,
            fontVariant: ["tabular-nums"] as const,
        },
        timeRow: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            justifyContent: "space-between" as const,
            marginTop: SPACING[3],
            paddingTop: SPACING[3],
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
        },
        timeCaption: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.sm,
            color: colors.textSecondary,
        },
        timeValue: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurface,
            fontVariant: ["tabular-nums"] as const,
        },
        paletteCard: {
            borderRadius: BORDER_RADIUS.xl,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            backgroundColor: colors.surfaceContainerLowest,
            overflow: "hidden" as const,
            marginBottom: SPACING[5],
        },
        sectionCard: {
            borderRadius: BORDER_RADIUS.xl,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            backgroundColor: colors.surfaceContainerLowest,
            padding: SPACING[4],
        },
        sectionTitle: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
            marginBottom: SPACING[3],
        },
        sectionRow: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            justifyContent: "space-between" as const,
            paddingVertical: SPACING[2],
            gap: SPACING[3],
        },
        sectionRowDivided: {
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
        },
        sectionName: {
            flex: 1,
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.sm,
            color: colors.onSurface,
        },
        sectionMeta: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.textSecondary,
            fontVariant: ["tabular-nums"] as const,
        },
        sectionAccuracy: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.primary,
            fontVariant: ["tabular-nums"] as const,
            minWidth: 44,
            textAlign: "right" as const,
        },
        hint: {
            marginTop: SPACING[4],
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.sm,
            color: colors.textSecondary,
            textAlign: "center" as const,
            lineHeight: 20,
        },
    };
}

function StatCell({
    label,
    value,
    tone,
}: {
    label: string;
    value: string;
    tone: StatTone;
}) {
    const styles = useThemedStyles(createStyles);
    return (
        <View
            style={[styles.statCell, styles[STAT_CELL[tone]]]}
            accessibilityLabel={`${label}: ${value}`}
        >
            <Text style={[styles.statValue, styles[STAT_VALUE[tone]]]}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
        </View>
    );
}

export function LiveAnalysis({
    analysis,
    currentIndex,
    progress,
    timeCaption,
    timeValue,
    onQuestionPress,
}: LiveAnalysisProps) {
    const styles = useThemedStyles(createStyles);
    const { isTablet } = useResponsive();

    const hint =
        analysis.attempted === 0
            ? "Answer your first question to see accuracy build up here."
            : analysis.remaining === 0
              ? "Every question is answered — check the ones marked in red before submitting."
              : `${analysis.remaining} question${
                    analysis.remaining === 1 ? "" : "s"
                } still to go.`;

    return (
        <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
        >
            <View style={[styles.column, isTablet && styles.columnTablet]}>
                <View style={styles.scoreStrip}>
                    <StatCell label="Attempted" value={String(analysis.attempted)} tone="neutral" />
                    <StatCell label="Correct" value={String(analysis.correct)} tone="correct" />
                    <StatCell label="Wrong" value={String(analysis.wrong)} tone="wrong" />
                    <StatCell label="Accuracy" value={`${analysis.accuracy}%`} tone="accuracy" />
                </View>

                <View style={styles.progressCard}>
                    <View style={styles.progressHead}>
                        <Text style={styles.progressTitle}>Session progress</Text>
                        <Text style={styles.progressCount}>
                            {analysis.attempted} / {analysis.total}
                        </Text>
                    </View>
                    <GradientProgressBar progress={progress} height={8} />
                    <View style={styles.timeRow}>
                        <Text style={styles.timeCaption}>{timeCaption}</Text>
                        <Text style={styles.timeValue}>{timeValue}</Text>
                    </View>
                </View>

                <View style={styles.paletteCard}>
                    <QuestionPalette
                        total={analysis.total}
                        current={currentIndex + 1}
                        states={analysis.states}
                        onQuestionPress={onQuestionPress}
                        legendVariant="compact"
                        scrollable={false}
                    />
                </View>

                {analysis.sections.length > 0 ? (
                    <View style={styles.sectionCard}>
                        <Text style={styles.sectionTitle}>Section breakdown</Text>
                        {analysis.sections.map((section, index) => (
                            <View
                                key={section.name}
                                style={[styles.sectionRow, index > 0 && styles.sectionRowDivided]}
                            >
                                <Text style={styles.sectionName} numberOfLines={1}>
                                    {section.name}
                                </Text>
                                <Text style={styles.sectionMeta}>
                                    {section.attempted}/{section.total}
                                </Text>
                                <Text style={styles.sectionAccuracy}>
                                    {section.accuracy}%
                                </Text>
                            </View>
                        ))}
                    </View>
                ) : null}

                <Text style={styles.hint}>{hint}</Text>
            </View>
        </ScrollView>
    );
}

export default LiveAnalysis;
