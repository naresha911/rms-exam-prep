// Achievements — milestones derived from real server-side progress.
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcon } from "../../components/ui/MaterialIcon";
import { useProfileStats } from "../../hooks/useProfileStats";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import type { ProfileStats, SubjectStat } from "../../types";

interface Milestone {
    id: string;
    icon: string;
    name: string;
    description: string;
    earned: boolean;
    progress?: { current: number; target: number };
}

function buildMilestones(stats: ProfileStats | null, subjects: SubjectStat[]): Milestone[] {
    const attempted = stats?.attempted ?? 0;
    const accuracy = stats?.accuracy ?? 0;
    const longest = stats?.longest_streak ?? 0;
    const activeDays = stats?.active_days ?? 0;
    const level = stats?.level ?? 1;

    return [
        {
            id: "first_question",
            icon: "🎯",
            name: "First Steps",
            description: "Answer your first question",
            earned: attempted >= 1,
            progress: { current: Math.min(attempted, 1), target: 1 },
        },
        {
            id: "questions_100",
            icon: "💯",
            name: "Century",
            description: "Answer 100 questions",
            earned: attempted >= 100,
            progress: { current: Math.min(attempted, 100), target: 100 },
        },
        {
            id: "questions_500",
            icon: "🌟",
            name: "Half Thousand",
            description: "Answer 500 questions",
            earned: attempted >= 500,
            progress: { current: Math.min(attempted, 500), target: 500 },
        },
        {
            id: "questions_1000",
            icon: "🏆",
            name: "Question Master",
            description: "Answer 1,000 questions",
            earned: attempted >= 1000,
            progress: { current: Math.min(attempted, 1000), target: 1000 },
        },
        {
            id: "streak_3",
            icon: "🔥",
            name: "On Fire",
            description: "Keep a 3-day streak",
            earned: longest >= 3,
            progress: { current: Math.min(longest, 3), target: 3 },
        },
        {
            id: "streak_7",
            icon: "💪",
            name: "Week Warrior",
            description: "Keep a 7-day streak",
            earned: longest >= 7,
            progress: { current: Math.min(longest, 7), target: 7 },
        },
        {
            id: "streak_30",
            icon: "👑",
            name: "Monthly Master",
            description: "Keep a 30-day streak",
            earned: longest >= 30,
            progress: { current: Math.min(longest, 30), target: 30 },
        },
        {
            id: "active_30",
            icon: "📅",
            name: "Committed",
            description: "Study on 30 separate days",
            earned: activeDays >= 30,
            progress: { current: Math.min(activeDays, 30), target: 30 },
        },
        {
            id: "accuracy_80",
            icon: "🎯",
            name: "Sharp Shooter",
            description: "Reach 80% overall accuracy",
            earned: accuracy >= 80,
            progress: { current: Math.min(accuracy, 80), target: 80 },
        },
        {
            id: "level_5",
            icon: "🎖️",
            name: "Champion",
            description: "Reach level 5",
            earned: level >= 5,
            progress: { current: Math.min(level, 5), target: 5 },
        },
        {
            id: "all_subjects",
            icon: "🎨",
            name: "All-Rounder",
            description: "Practise every subject at least once",
            earned:
                subjects.length > 0 && subjects.every((subject) => subject.attempted > 0),
            progress: {
                current: subjects.filter((subject) => subject.attempted > 0).length,
                target: Math.max(subjects.length, 1),
            },
        },
    ];
}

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
        summaryCard: {
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            padding: SPACING[4],
            gap: SPACING[3],
        },
        summaryTop: { flexDirection: "row" as const, alignItems: "center" as const, gap: SPACING[2] },
        summaryValue: {
            fontFamily: TYPOGRAPHY.fontFamily.extrabold,
            fontSize: TYPOGRAPHY.fontSize["2xl"],
            fontWeight: TYPOGRAPHY.fontWeight.extrabold,
            color: colors.onSurface,
        },
        summaryLabel: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            marginTop: 2,
        },
        track: {
            height: 8,
            borderRadius: 4,
            backgroundColor: colors.surfaceContainer,
            overflow: "hidden" as const,
        },
        fill: { height: "100%" as const, borderRadius: 4, backgroundColor: colors.success },
        sectionLabel: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            letterSpacing: 0.8,
            textTransform: "uppercase" as const,
            color: colors.onSurfaceVariant,
            marginLeft: SPACING[1],
            marginTop: SPACING[2],
        },
        milestoneCard: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            gap: SPACING[3],
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            padding: SPACING[4],
        },
        milestoneCardEarned: { backgroundColor: colors.successLight, borderColor: colors.success },
        badgeCircle: {
            width: 46,
            height: 46,
            borderRadius: 23,
            alignItems: "center" as const,
            justifyContent: "center" as const,
            backgroundColor: colors.surfaceContainer,
        },
        badgeCircleEarned: { backgroundColor: colors.surfaceContainerLowest },
        badgeEmoji: { fontSize: 24 },
        milestoneBody: { flex: 1, minWidth: 0, gap: 2 },
        milestoneName: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
        },
        milestoneDescription: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        progressTrack: {
            marginTop: 6,
            height: 5,
            borderRadius: 3,
            backgroundColor: colors.surfaceContainer,
            overflow: "hidden" as const,
        },
        progressFill: { height: "100%" as const, borderRadius: 3, backgroundColor: colors.primary },
    };
}

export default function AchievementsScreen() {
    const router = useRouter();
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const { stats, subjects } = useProfileStats();

    const milestones = buildMilestones(stats, subjects);
    const earned = milestones.filter((milestone) => milestone.earned);
    const pending = milestones.filter((milestone) => !milestone.earned);
    const ratio = milestones.length > 0 ? earned.length / milestones.length : 0;

    const MilestoneCard = ({ milestone }: { milestone: Milestone }) => {
        const progressRatio = milestone.progress
            ? Math.min(milestone.progress.current / milestone.progress.target, 1)
            : milestone.earned
              ? 1
              : 0;

        return (
            <View style={[styles.milestoneCard, milestone.earned ? styles.milestoneCardEarned : null]}>
                <View style={[styles.badgeCircle, milestone.earned ? styles.badgeCircleEarned : null]}>
                    {milestone.earned ? (
                        <Text style={styles.badgeEmoji}>{milestone.icon}</Text>
                    ) : (
                        <MaterialIcon name="lock" size={20} color={colors.onSurfaceVariant} />
                    )}
                </View>
                <View style={styles.milestoneBody}>
                    <Text style={styles.milestoneName}>{milestone.name}</Text>
                    <Text style={styles.milestoneDescription}>{milestone.description}</Text>
                    {milestone.earned ? null : milestone.progress ? (
                        <>
                            <View style={styles.progressTrack}>
                                <View style={[styles.progressFill, { width: `${Math.round(progressRatio * 100)}%` }]} />
                            </View>
                            <Text style={styles.milestoneDescription}>
                                {milestone.progress.current}/{milestone.progress.target}
                            </Text>
                        </>
                    ) : null}
                </View>
                {milestone.earned ? (
                    <MaterialIcon name="verified" size={20} color={colors.success} filled />
                ) : null}
            </View>
        );
    };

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
                <Text style={styles.headerTitle}>Achievements</Text>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <View style={styles.summaryCard}>
                    <View style={styles.summaryTop}>
                        <Text style={styles.summaryValue}>
                            {earned.length}/{milestones.length}
                        </Text>
                        <Text style={styles.summaryLabel}>milestones unlocked</Text>
                    </View>
                    <View style={styles.track}>
                        <View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }]} />
                    </View>
                </View>

                {earned.length > 0 ? (
                    <>
                        <Text style={styles.sectionLabel}>Earned</Text>
                        {earned.map((milestone) => (
                            <MilestoneCard key={milestone.id} milestone={milestone} />
                        ))}
                    </>
                ) : null}

                {pending.length > 0 ? (
                    <>
                        <Text style={styles.sectionLabel}>In progress</Text>
                        {pending.map((milestone) => (
                            <MilestoneCard key={milestone.id} milestone={milestone} />
                        ))}
                    </>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
}
