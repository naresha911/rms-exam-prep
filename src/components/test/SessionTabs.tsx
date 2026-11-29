// SessionTabs — segmented Session/Analysis control for an in-progress session.
// Renders only the chrome; the host screen owns all session state so switching
// tabs never resets the timer, answers, or question index.

import React from "react";
import { Pressable, Text, View } from "react-native";
import { MaterialIcon, type MaterialIconName } from "../ui/MaterialIcon";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { useColors, useThemedStyles, type ColorPalette } from "../../theme";

export type SessionTab = "session" | "analysis";

interface SessionTabsProps {
    value: SessionTab;
    onChange: (tab: SessionTab) => void;
    /** Live accuracy percentage, shown as a capsule on the Analysis segment. */
    accuracy: number;
    /** Capsule is hidden until the student has answered something. */
    attempted: number;
    isTablet?: boolean;
}

function createStyles(colors: ColorPalette) {
    return {
        bar: {
            flexDirection: "row" as const,
            backgroundColor: colors.surfaceContainer,
            borderRadius: BORDER_RADIUS.full,
            padding: SPACING[1],
            gap: SPACING[1],
        },
        barTablet: {
            maxWidth: 420,
            alignSelf: "center" as const,
        },
        segment: {
            flex: 1,
            minHeight: 44,
            flexDirection: "row" as const,
            alignItems: "center" as const,
            justifyContent: "center" as const,
            gap: SPACING[2],
            paddingHorizontal: SPACING[3],
            borderRadius: BORDER_RADIUS.full,
        },
        segmentActive: {
            backgroundColor: colors.surfaceContainerLowest,
        },
        segmentPressed: {
            opacity: 0.85,
        },
        label: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurfaceVariant,
        },
        labelActive: {
            color: colors.onSurface,
        },
        capsule: {
            alignItems: "center" as const,
            justifyContent: "center" as const,
            paddingHorizontal: SPACING[2],
            paddingVertical: 2,
            borderRadius: BORDER_RADIUS.full,
            backgroundColor: colors.primary,
        },
        capsuleText: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: 11,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onPrimary,
            fontVariant: ["tabular-nums"] as const,
        },
    };
}

const SEGMENTS: { key: SessionTab; label: string; icon: MaterialIconName }[] = [
    { key: "session", label: "Session", icon: "quiz" },
    { key: "analysis", label: "Analysis", icon: "insights" },
];

export function SessionTabs({
    value,
    onChange,
    accuracy,
    attempted,
    isTablet = false,
}: SessionTabsProps) {
    const styles = useThemedStyles(createStyles);
    const colors = useColors();

    return (
        <View style={[styles.bar, isTablet && styles.barTablet]} accessibilityRole="tablist">
            {SEGMENTS.map((segment) => {
                const active = value === segment.key;
                const showCapsule = segment.key === "analysis" && attempted > 0;
                return (
                    <Pressable
                        key={segment.key}
                        onPress={() => onChange(segment.key)}
                        style={({ pressed }) => [
                            styles.segment,
                            active && styles.segmentActive,
                            pressed && styles.segmentPressed,
                        ]}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={
                            showCapsule
                                ? `${segment.label}, ${accuracy}% accuracy`
                                : segment.label
                        }
                    >
                        <MaterialIcon
                            name={segment.icon}
                            size={18}
                            color={active ? colors.onSurface : colors.onSurfaceVariant}
                        />
                        <Text style={[styles.label, active && styles.labelActive]}>
                            {segment.label}
                        </Text>
                        {showCapsule ? (
                            <View style={styles.capsule}>
                                <Text style={styles.capsuleText}>{accuracy}%</Text>
                            </View>
                        ) : null}
                    </Pressable>
                );
            })}
        </View>
    );
}

export default SessionTabs;
