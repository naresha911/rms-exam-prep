// Settings — only controls that actually do something.
import { Alert, Linking, Pressable, ScrollView, Switch, Text, View } from "react-native";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useRouter, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "../../components/ui/Button";
import { MaterialIcon, type MaterialIconName } from "../../components/ui/MaterialIcon";
import { useAppStore, isAutoShowSolution } from "../../store/useAppStore";
import { DAILY_GOALS, SPACING, TYPOGRAPHY, BORDER_RADIUS, SUPPORTED_LANGUAGES } from "../../constants";
import { fetchProfile, signOut, updateProfile } from "../../lib/supabase";
import { t } from "../../lib/i18n";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";

const PRIVACY_URL = "https://sainikprep.com/privacy";
const TERMS_URL = "https://sainikprep.com/terms";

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
        scrollContent: { padding: SPACING[4], paddingBottom: SPACING[8] },
        sectionLabel: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            color: colors.onSurfaceVariant,
            textTransform: "uppercase" as const,
            letterSpacing: 0.8,
            marginBottom: SPACING[2],
            marginLeft: SPACING[1],
            marginTop: SPACING[4],
        },
        card: {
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
        iconWrap: {
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: colors.surfaceContainerLow,
            alignItems: "center" as const,
            justifyContent: "center" as const,
        },
        body: { flex: 1, minWidth: 0 },
        title: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
        },
        subtitle: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            marginTop: 2,
        },
        goalRow: {
            flexDirection: "row" as const,
            flexWrap: "wrap" as const,
            gap: SPACING[2],
            paddingHorizontal: SPACING[4],
            paddingBottom: SPACING[4],
        },
        goalPill: {
            paddingHorizontal: SPACING[4],
            paddingVertical: 8,
            borderRadius: BORDER_RADIUS.full,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
        },
        goalPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
        goalText: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurfaceVariant,
        },
        goalTextActive: { color: colors.onPrimary },
        signOutButton: { borderColor: colors.error, marginTop: SPACING[6] },
        signOutLabel: { color: colors.error },
        disclaimer: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            textAlign: "center" as const,
            marginTop: SPACING[5],
            lineHeight: 16,
        },
    };
}

export default function SettingsScreen() {
    const router = useRouter();
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const { resetStore, user, preferences, updatePreferences, setDailyGoal } = useAppStore();

    const [autoShowSolution, setAutoShowSolution] = useState(isAutoShowSolution(preferences));
    const [selectedLanguage, setSelectedLanguage] = useState(
        preferences?.preferredLanguage || SUPPORTED_LANGUAGES[0].code
    );
    const [dailyGoal, setLocalDailyGoal] = useState(preferences?.dailyGoal ?? 20);
    const [showOnLeaderboard, setShowOnLeaderboard] = useState(true);
    const [loading, setLoading] = useState(false);
    const appearance = preferences.appearance;

    // Leaderboard visibility lives on the server profile, not local prefs.
    useEffect(() => {
        let cancelled = false;
        if (!user?.id) return;
        fetchProfile(user.id)
            .then(({ data }) => {
                if (cancelled || !data) return;
                if (typeof data.show_on_leaderboard === "boolean") {
                    setShowOnLeaderboard(data.show_on_leaderboard);
                }
                if (typeof data.daily_goal === "number") {
                    setLocalDailyGoal(data.daily_goal);
                    setDailyGoal(data.daily_goal);
                }
            })
            .catch(() => {
                // Best effort; the toggles keep their optimistic values.
            });
        return () => {
            cancelled = true;
        };
    }, [user?.id, setDailyGoal]);

    const persistProfile = async (updates: { daily_goal?: number; show_on_leaderboard?: boolean }) => {
        if (!user?.id) return;
        const { error } = await updateProfile(user.id, updates);
        if (error) {
            Alert.alert("Couldn't save", "Please check your connection and try again.");
        }
    };

    const handleAutoShowSolution = (value: boolean) => {
        setAutoShowSolution(value);
        updatePreferences({ autoShowSolution: value });
    };

    const handleLanguageChange = (langCode: string) => {
        setSelectedLanguage(langCode);
        updatePreferences({ preferredLanguage: langCode });
    };

    const handleGoalChange = (goal: number) => {
        setLocalDailyGoal(goal);
        setDailyGoal(goal);
        persistProfile({ daily_goal: goal });
    };

    const handleLeaderboardToggle = (value: boolean) => {
        setShowOnLeaderboard(value);
        persistProfile({ show_on_leaderboard: value });
    };

    const handleSignOut = () => {
        Alert.alert("Sign Out", "Are you sure you want to sign out?", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Sign Out",
                style: "destructive",
                onPress: async () => {
                    setLoading(true);
                    await signOut();
                    resetStore();
                    router.replace("/(onboarding)/welcome");
                },
            },
        ]);
    };

    const openLink = (url: string) => {
        WebBrowser.openBrowserAsync(url).catch(() => {
            Linking.openURL(url).catch(() =>
                Alert.alert("Couldn't open link", "Please try again later.")
            );
        });
    };

    const switchTrack = { false: colors.outlineVariant, true: colors.primaryLight };
    const switchThumb = (on: boolean) => (on ? colors.primary : colors.backgroundTertiary);

    const SettingRow = ({
        icon,
        title,
        subtitle,
        right,
        onPress,
        isLast,
    }: {
        icon: MaterialIconName;
        title: string;
        subtitle?: string;
        right?: ReactNode;
        onPress?: () => void;
        isLast?: boolean;
    }) => (
        <Pressable
            onPress={onPress}
            disabled={!onPress}
            style={({ pressed }) => [
                styles.row,
                !isLast ? styles.rowBorder : null,
                pressed && onPress ? layout.pressed : null,
            ]}
            accessibilityRole={onPress ? "button" : undefined}
            accessibilityLabel={title}
        >
            <View style={styles.iconWrap}>
                <MaterialIcon name={icon} size={18} color={colors.primary} />
            </View>
            <View style={styles.body}>
                <Text style={styles.title}>{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            {right}
        </Pressable>
    );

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
                <Text style={styles.headerTitle}>Settings</Text>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <Text style={[styles.sectionLabel, { marginTop: 0 }]}>Account</Text>
                <View style={styles.card}>
                    <SettingRow
                        icon="person_outline"
                        title="Edit Profile"
                        subtitle="Name, target class, and school"
                        right={<MaterialIcon name="chevron_right" size={22} color={colors.onSurfaceVariant} />}
                        onPress={() => router.push("/profile/edit")}
                    />
                    <SettingRow
                        icon="calendar_month"
                        title="Daily goal"
                        subtitle={`${dailyGoal} questions per day`}
                        isLast
                    />
                    <View style={styles.goalRow}>
                        {DAILY_GOALS.map((goal) => (
                            <Pressable
                                key={goal}
                                onPress={() => handleGoalChange(goal)}
                                style={[styles.goalPill, goal === dailyGoal ? styles.goalPillActive : null]}
                                accessibilityRole="button"
                                accessibilityLabel={`Set daily goal to ${goal} questions`}
                            >
                                <Text style={[styles.goalText, goal === dailyGoal ? styles.goalTextActive : null]}>
                                    {goal}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                </View>

                <Text style={styles.sectionLabel}>Experience</Text>
                <View style={styles.card}>
                    <SettingRow
                        icon="menu_book"
                        title={t("settings.autoShowSolution")}
                        subtitle={t("settings.autoShowSolutionHint")}
                        right={
                            <Switch
                                value={autoShowSolution}
                                onValueChange={handleAutoShowSolution}
                                trackColor={switchTrack}
                                thumbColor={switchThumb(autoShowSolution)}
                            />
                        }
                    />
                    <SettingRow
                        icon="visibility"
                        title="Appearance"
                        subtitle={appearance === "dark" ? "Dark" : "Light"}
                        right={
                            <Switch
                                value={appearance === "dark"}
                                onValueChange={(value) =>
                                    updatePreferences({ appearance: value ? "dark" : "light" })
                                }
                                trackColor={switchTrack}
                                thumbColor={switchThumb(appearance === "dark")}
                            />
                        }
                    />
                    <SettingRow
                        icon="menu_book"
                        title="App Language"
                        subtitle={
                            SUPPORTED_LANGUAGES.find((lang) => lang.code === selectedLanguage)?.name ||
                            "English"
                        }
                        right={<MaterialIcon name="chevron_right" size={22} color={colors.onSurfaceVariant} />}
                        onPress={() =>
                            Alert.alert(
                                "Select Language",
                                "Choose your preferred language",
                                SUPPORTED_LANGUAGES.map((lang) => ({
                                    text: lang.name,
                                    onPress: () => handleLanguageChange(lang.code),
                                }))
                            )
                        }
                        isLast
                    />
                </View>

                <Text style={styles.sectionLabel}>Privacy</Text>
                <View style={styles.card}>
                    <SettingRow
                        icon="groups"
                        title="Show me on the leaderboard"
                        subtitle="Other cadets see your first name and study totals only"
                        right={
                            <Switch
                                value={showOnLeaderboard}
                                onValueChange={handleLeaderboardToggle}
                                trackColor={switchTrack}
                                thumbColor={switchThumb(showOnLeaderboard)}
                            />
                        }
                    />
                    <SettingRow
                        icon="shield"
                        title="Privacy Policy"
                        subtitle="How we handle your data"
                        right={<MaterialIcon name="chevron_right" size={22} color={colors.onSurfaceVariant} />}
                        onPress={() => openLink(PRIVACY_URL)}
                    />
                    <SettingRow
                        icon="info"
                        title="Terms of Service"
                        subtitle="App usage terms"
                        right={<MaterialIcon name="chevron_right" size={22} color={colors.onSurfaceVariant} />}
                        onPress={() => openLink(TERMS_URL)}
                        isLast
                    />
                </View>

                <Text style={styles.sectionLabel}>About</Text>
                <View style={styles.card}>
                    <SettingRow
                        icon="help"
                        title="Help & Support"
                        subtitle="FAQs and contact us"
                        right={<MaterialIcon name="chevron_right" size={22} color={colors.onSurfaceVariant} />}
                        onPress={() => router.push("/profile/help" as Href)}
                    />
                    <SettingRow
                        icon="info"
                        title="App Version"
                        subtitle="1.0.0"
                        isLast
                    />
                </View>

                <Button
                    title="Sign Out"
                    variant="outline"
                    onPress={handleSignOut}
                    style={styles.signOutButton}
                    textStyle={styles.signOutLabel}
                    loading={loading}
                />

                <Text style={styles.disclaimer}>
                    Sainik Prep is an independent educational application and is not affiliated with
                    NTA, Sainik Schools Society, or the Government of India.
                </Text>
            </ScrollView>
        </SafeAreaView>
    );
}
