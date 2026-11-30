// Profile hub — hero dashboard, today's progress, and account actions.
// Tab route is `me` (not `profile`) to avoid clashing with `/profile/*` stack screens.
// Every metric is server-derived from session summaries via useProfileStats.
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ProfileHero } from "../../components/profile/ProfileHero";
import { TodayCard } from "../../components/profile/TodayCard";
import { StatTile } from "../../components/profile/StatTile";
import { MaterialIcon, type MaterialIconName } from "../../components/ui/MaterialIcon";
import { useAppStore } from "../../store/useAppStore";
import { useProfileStats } from "../../hooks/useProfileStats";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import { signOut } from "../../lib/supabase";

type MenuIcon = MaterialIconName;

function createStyles(colors: ColorPalette) {
    return {
        container: {
            flex: 1,
            backgroundColor: colors.background,
        },
        scrollContent: {
            paddingHorizontal: SPACING[4],
            paddingBottom: SPACING[8],
            paddingTop: SPACING[3],
            gap: SPACING[4],
            width: "100%" as const,
            maxWidth: 720,
            alignSelf: "center" as const,
        },
        section: {
            gap: SPACING[2],
        },
        sectionTitle: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            letterSpacing: 0.8,
            textTransform: "uppercase" as const,
            marginLeft: SPACING[1],
        },
        statRow: {
            flexDirection: "row" as const,
            gap: SPACING[3],
        },
        menuCard: {
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            overflow: "hidden" as const,
        },
        menuItem: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            minHeight: 62,
            paddingVertical: SPACING[3],
            paddingHorizontal: SPACING[4],
        },
        menuItemBorder: {
            borderBottomWidth: 1,
            borderBottomColor: colors.outlineVariant,
        },
        menuItemPressed: {
            backgroundColor: colors.surfaceVariant,
        },
        menuIconWrap: {
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: colors.primaryFixed,
            alignItems: "center" as const,
            justifyContent: "center" as const,
            marginRight: SPACING[3],
        },
        menuIconError: { backgroundColor: colors.errorLight },
        menuIconSecondary: { backgroundColor: colors.secondaryContainer },
        menuIconSuccess: { backgroundColor: colors.successLight },
        menuContent: {
            flex: 1,
            minWidth: 0,
        },
        menuTitle: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.base,
            color: colors.onSurface,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
        },
        menuSubtitle: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            marginTop: 2,
        },
        menuValue: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurfaceVariant,
            marginRight: SPACING[1],
        },
        signOutCard: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            justifyContent: "center" as const,
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.error,
            minHeight: 52,
            paddingVertical: SPACING[3],
            gap: SPACING[2],
        },
        signOutText: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.base,
            color: colors.error,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
        },
        disclaimer: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            textAlign: "center" as const,
            lineHeight: 18,
        },
        errorBanner: {
            borderRadius: BORDER_RADIUS.lg,
            backgroundColor: colors.errorLight,
            padding: SPACING[3],
        },
        errorText: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.error,
        },
    };
}

function MenuItem({
    icon,
    title,
    subtitle,
    value,
    onPress,
    isLast = false,
    tone = "primary",
}: {
    icon: MenuIcon;
    title: string;
    subtitle: string;
    value?: string;
    onPress: () => void;
    isLast?: boolean;
    tone?: "primary" | "error" | "secondary" | "success";
}) {
    const styles = useThemedStyles(createStyles);
    const colors = useColors();

    const iconWrapStyle =
        tone === "error"
            ? styles.menuIconError
            : tone === "secondary"
              ? styles.menuIconSecondary
              : tone === "success"
                ? styles.menuIconSuccess
                : null;
    const iconColor =
        tone === "error"
            ? colors.error
            : tone === "secondary"
              ? colors.secondary
              : tone === "success"
                ? colors.success
                : colors.primary;

    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [
                styles.menuItem,
                !isLast ? styles.menuItemBorder : null,
                pressed ? styles.menuItemPressed : null,
            ]}
            accessibilityRole="button"
            accessibilityLabel={title}
        >
            <View style={[styles.menuIconWrap, iconWrapStyle]}>
                <MaterialIcon name={icon} size={20} color={iconColor} />
            </View>
            <View style={styles.menuContent}>
                <Text style={styles.menuTitle}>{title}</Text>
                <Text style={styles.menuSubtitle}>{subtitle}</Text>
            </View>
            {value ? <Text style={styles.menuValue}>{value}</Text> : null}
            <MaterialIcon name="chevron_right" size={22} color={colors.onSurfaceVariant} />
        </Pressable>
    );
}

export default function ProfileScreen() {
    const router = useRouter();
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const { user, resetStore } = useAppStore();
    const { stats, loading, refreshing, error, refresh } = useProfileStats();

    const handleSignOut = () => {
        Alert.alert(
            "Sign Out",
            "Are you sure you want to sign out?",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Sign Out",
                    style: "destructive",
                    onPress: async () => {
                        await signOut();
                        resetStore();
                        router.replace("/(onboarding)/welcome");
                    },
                },
            ]
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={["top"]}>
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing || (loading && !stats)}
                        onRefresh={refresh}
                        tintColor={colors.primary}
                        colors={[colors.primary]}
                    />
                }
            >
                <ProfileHero
                    user={user}
                    stats={stats}
                    onPressEdit={() => router.push("/profile/edit")}
                    onPressSettings={() => router.push("/profile/settings")}
                />

                {error ? (
                    <View style={styles.errorBanner}>
                        <Text style={styles.errorText}>{error}</Text>
                    </View>
                ) : null}

                <TodayCard stats={stats} />

                <View style={styles.statRow}>
                    <StatTile
                        icon="star"
                        tone="xp"
                        value={(stats?.xp ?? 0).toLocaleString("en-IN")}
                        label="Total XP"
                    />
                    <StatTile
                        icon="local_fire_department"
                        tone="streak"
                        value={`${stats?.streak ?? 0}`}
                        label="Day streak"
                    />
                    <StatTile
                        icon="calendar_month"
                        tone="primary"
                        value={`${stats?.active_days ?? 0}`}
                        label="Active days"
                    />
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Progress</Text>
                    <View style={styles.menuCard}>
                        <MenuItem
                            icon="insights"
                            title="Performance"
                            subtitle="Accuracy across subjects"
                            value={`${stats?.accuracy ?? 0}%`}
                            onPress={() => router.push("/profile/performance")}
                        />
                        <MenuItem
                            icon="military_tech"
                            title="Leaderboard"
                            subtitle="See where you rank this week"
                            onPress={() => router.push("/profile/leaderboard")}
                        />
                        <MenuItem
                            icon="insights"
                            title="Progress Report"
                            subtitle="Section-wise progress and recent tests"
                            value={`${stats?.attempted ?? 0} answered`}
                            onPress={() => router.push("/profile/activity" as Href)}
                            isLast
                        />
                    </View>
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Learning</Text>
                    <View style={styles.menuCard}>
                        <MenuItem
                            icon="warning"
                            tone="error"
                            title="Weak areas"
                            subtitle="Sections that need focus"
                            value={`${stats?.wrong ?? 0}`}
                            onPress={() => router.push("/profile/mistakes")}
                        />
                        <MenuItem
                            icon="emoji_events"
                            tone="success"
                            title="Achievements"
                            subtitle="Milestones you've unlocked"
                            onPress={() => router.push("/profile/achievements")}
                            isLast
                        />
                    </View>
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Account</Text>
                    <View style={styles.menuCard}>
                        <MenuItem
                            icon="settings"
                            title="Settings"
                            subtitle="Daily goal, appearance, language"
                            onPress={() => router.push("/profile/settings")}
                        />
                        <MenuItem
                            icon="help"
                            title="Help & Support"
                            subtitle="FAQs and contact us"
                            onPress={() => router.push("/profile/help" as Href)}
                            isLast
                        />
                    </View>
                </View>

                <Pressable
                    onPress={handleSignOut}
                    style={({ pressed }) => [pressed ? layout.pressed : null]}
                    accessibilityRole="button"
                    accessibilityLabel="Sign out"
                >
                    <View style={styles.signOutCard}>
                        <MaterialIcon name="logout" size={20} color={colors.error} />
                        <Text style={styles.signOutText}>Sign Out</Text>
                    </View>
                </Pressable>

                <Text style={styles.disclaimer}>
                    This is an independent educational application and is not affiliated with NTA,
                    Sainik Schools Society, or the Government of India.
                </Text>
            </ScrollView>
        </SafeAreaView>
    );
}
