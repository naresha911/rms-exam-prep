// ProfileHero — identity + level progress for the profile dashboard.
import { Pressable, Text, View } from "react-native";
import { Avatar } from "../ui/Avatar";
import { MaterialIcon } from "../ui/MaterialIcon";
import { BORDER_RADIUS, SPACING, TYPOGRAPHY, formatAdmissionClass } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import type { ProfileStats, StudentProfile } from "../../types";

interface ProfileHeroProps {
    user: StudentProfile | null;
    stats: ProfileStats | null;
    onPressEdit: () => void;
    onPressSettings: () => void;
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
        topRow: {
            gap: SPACING[3],
        },
        identity: {
            flex: 1,
            minWidth: 0,
        },
        name: {
            fontFamily: TYPOGRAPHY.fontFamily.extrabold,
            fontSize: TYPOGRAPHY.fontSize.xl,
            fontWeight: TYPOGRAPHY.fontWeight.extrabold,
            color: colors.onSurface,
            letterSpacing: -0.3,
        },
        classPill: {
            alignSelf: "flex-start" as const,
            marginTop: 4,
            paddingHorizontal: SPACING[2] + 2,
            paddingVertical: 3,
            borderRadius: BORDER_RADIUS.full,
            backgroundColor: colors.primaryFixed,
        },
        classPillText: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onPrimaryFixed,
        },
        editHint: {
            marginTop: 6,
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.primary,
        },
        iconButton: {
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: colors.surfaceContainerLow,
            alignItems: "center" as const,
            justifyContent: "center" as const,
        },
        levelRow: {
            marginTop: SPACING[4],
            gap: SPACING[2],
        },
        levelBadge: {
            height: 26,
            minWidth: 26,
            paddingHorizontal: 7,
            borderRadius: 13,
            backgroundColor: colors.primary,
            alignItems: "center" as const,
            justifyContent: "center" as const,
        },
        levelBadgeText: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onPrimary,
        },
        levelName: {
            flex: 1,
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurface,
        },
        xpText: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        track: {
            marginTop: SPACING[2],
            height: 8,
            borderRadius: 4,
            backgroundColor: colors.surfaceContainer,
            overflow: "hidden" as const,
        },
        fill: {
            height: "100%" as const,
            borderRadius: 4,
            backgroundColor: colors.xpGold,
        },
        levelCaption: {
            marginTop: 6,
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
    };
}

export function ProfileHero({ user, stats, onPressEdit, onPressSettings }: ProfileHeroProps) {
    const styles = useThemedStyles(createStyles);
    const colors = useColors();

    const levelName = stats?.level_name ?? "Recruit";
    const level = stats?.level ?? 1;
    const xp = stats?.xp ?? 0;
    const xpForLevel = stats?.xp_for_level ?? 0;
    const xpIntoLevel = stats?.xp_into_level ?? 0;
    const ratio = xpForLevel > 0 ? Math.min(xpIntoLevel / xpForLevel, 1) : 1;
    const remaining = Math.max(xpForLevel - xpIntoLevel, 0);

    return (
        <View style={styles.card}>
            <View style={[layout.row, styles.topRow]}>
                <Pressable
                    onPress={onPressEdit}
                    style={({ pressed }) => [layout.row, { flex: 1, minWidth: 0 }, pressed ? layout.pressed : null]}
                    accessibilityRole="button"
                    accessibilityLabel="Edit profile"
                >
                    <Avatar
                        name={user?.full_name || "Student"}
                        uri={user?.avatar_url}
                        size={64}
                        backgroundColor={colors.primary}
                    />
                    <View style={[styles.identity, { marginLeft: SPACING[3] }]}>
                        <Text style={styles.name} numberOfLines={1}>
                            {user?.full_name || "Student"}
                        </Text>
                        <View style={styles.classPill}>
                            <Text style={styles.classPillText}>
                                {user?.target_class ? `AISSEE ${formatAdmissionClass(user.target_class)}` : "AISSEE Prep"}
                            </Text>
                        </View>
                        <Text style={styles.editHint}>Edit profile</Text>
                    </View>
                </Pressable>
                <Pressable
                    onPress={onPressSettings}
                    style={({ pressed }) => [styles.iconButton, pressed ? layout.pressed : null]}
                    accessibilityRole="button"
                    accessibilityLabel="Settings"
                >
                    <MaterialIcon name="settings" size={20} color={colors.onSurface} />
                </Pressable>
            </View>

            <View style={styles.levelRow}>
                <View style={layout.rowBetween}>
                    <View style={[layout.row, { gap: SPACING[2], flex: 1 }]}>
                        <View style={styles.levelBadge}>
                            <Text style={styles.levelBadgeText}>{level}</Text>
                        </View>
                        <Text style={styles.levelName} numberOfLines={1}>
                            {levelName}
                        </Text>
                        <Text style={styles.xpText}>{xp.toLocaleString("en-IN")} XP</Text>
                    </View>
                </View>
                <View style={styles.track}>
                    <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }]} />
                </View>
                <Text style={styles.levelCaption}>
                    {xpForLevel > 0
                        ? `${remaining.toLocaleString("en-IN")} XP to the next rank`
                        : "Top rank reached"}
                </Text>
            </View>
        </View>
    );
}

export default ProfileHero;
