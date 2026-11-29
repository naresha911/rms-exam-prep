// StatTile — compact metric tile used in the profile stat strip.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { MaterialIcon, type MaterialIconName } from "../ui/MaterialIcon";
import { BORDER_RADIUS, SPACING, TYPOGRAPHY } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";

interface StatTileProps {
    icon: MaterialIconName;
    value: string;
    label: string;
    tone?: "primary" | "streak" | "xp" | "success";
}

const ICON_BG = {
    primary: "iconBgPrimary",
    streak: "iconBgStreak",
    xp: "iconBgXp",
    success: "iconBgSuccess",
} as const;

function createStyles(colors: ColorPalette) {
    return {
        tile: {
            flex: 1,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            backgroundColor: colors.surfaceContainerLowest,
            paddingVertical: SPACING[3],
            paddingHorizontal: SPACING[2],
            alignItems: "center" as const,
        },
        iconWrap: {
            width: 34,
            height: 34,
            borderRadius: 17,
            alignItems: "center" as const,
            justifyContent: "center" as const,
            marginBottom: SPACING[2],
        },
        iconBgPrimary: { backgroundColor: colors.primaryFixed },
        iconBgStreak: { backgroundColor: colors.tertiaryLight },
        iconBgXp: { backgroundColor: colors.warningLight },
        iconBgSuccess: { backgroundColor: colors.successLight },
        value: {
            fontFamily: TYPOGRAPHY.fontFamily.extrabold,
            fontSize: TYPOGRAPHY.fontSize.lg,
            fontWeight: TYPOGRAPHY.fontWeight.extrabold,
            color: colors.onSurface,
        },
        label: {
            marginTop: 2,
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            textAlign: "center" as const,
        },
    };
}

function toneColor(colors: ColorPalette, tone: NonNullable<StatTileProps["tone"]>) {
    if (tone === "streak") return colors.streakFire;
    if (tone === "xp") return colors.xpGold;
    if (tone === "success") return colors.success;
    return colors.primary;
}

export function StatTile({ icon, value, label, tone = "primary" }: StatTileProps) {
    const styles = useThemedStyles(createStyles);
    const colors = useColors();

    return (
        <View style={styles.tile}>
            <View style={[styles.iconWrap, styles[ICON_BG[tone]]]}>
                <MaterialIcon name={icon} size={18} color={toneColor(colors, tone)} filled />
            </View>
            <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
                {value}
            </Text>
            <Text style={styles.label} numberOfLines={2}>
                {label}
            </Text>
        </View>
    );
}

export default StatTile;
