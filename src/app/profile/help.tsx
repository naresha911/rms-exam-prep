// Help & Support — contact channels, quick answers, and legal links.
import { Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcon, type MaterialIconName } from "../../components/ui/MaterialIcon";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";

const SUPPORT_EMAIL = "support@sainikprep.com";
const BUG_EMAIL = "bugs@sainikprep.com";
const PRIVACY_URL = "https://sainikprep.com/privacy";
const TERMS_URL = "https://sainikprep.com/terms";

const FAQS = [
    {
        q: "How is my XP calculated?",
        a: "You earn 10 XP for every correct answer. XP is counted on our servers, so it stays with your account across devices.",
    },
    {
        q: "Why did my streak reset?",
        a: "A streak counts consecutive days with at least one answer. Miss a full day and it starts again from 1.",
    },
    {
        q: "Do mock tests and papers count?",
        a: "Yes. Practice, mock tests, and previous-year papers all feed the same totals on your profile.",
    },
    {
        q: "How do I change my daily goal?",
        a: "Open Settings → Daily goal and pick a target. Today's progress card updates immediately.",
    },
];

function openLink(url: string) {
    WebBrowser.openBrowserAsync(url).catch(() => {
        Linking.openURL(url).catch(() =>
            Alert.alert("Couldn't open link", "Please try again later.")
        );
    });
}

function openMail(reason: string, title: string) {
    Linking.openURL(`mailto:${reason}`).catch(() =>
        Alert.alert(title, `Email us at ${reason}`)
    );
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
        scrollContent: {
            padding: SPACING[4],
            gap: SPACING[4],
            paddingBottom: SPACING[8],
        },
        card: {
            backgroundColor: colors.surfaceContainerLowest,
            borderRadius: BORDER_RADIUS["2xl"],
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            overflow: "hidden" as const,
        },
        sectionLabel: {
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.xs,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            letterSpacing: 0.8,
            textTransform: "uppercase" as const,
            color: colors.onSurfaceVariant,
            marginLeft: SPACING[1],
            marginBottom: SPACING[2],
        },
        row: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            gap: SPACING[3],
            paddingVertical: SPACING[3],
            paddingHorizontal: SPACING[4],
            minHeight: 62,
        },
        rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.outlineVariant },
        iconWrap: {
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: colors.primaryFixed,
            alignItems: "center" as const,
            justifyContent: "center" as const,
        },
        rowBody: { flex: 1, minWidth: 0 },
        rowTitle: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.base,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
        },
        rowSubtitle: {
            marginTop: 2,
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
        },
        faqItem: {
            paddingVertical: SPACING[3],
            paddingHorizontal: SPACING[4],
            gap: 4,
        },
        faqQ: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: TYPOGRAPHY.fontSize.sm,
            fontWeight: TYPOGRAPHY.fontWeight.semibold,
            color: colors.onSurface,
        },
        faqA: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            lineHeight: 18,
            color: colors.onSurfaceVariant,
        },
        footer: {
            fontFamily: TYPOGRAPHY.fontFamily.regular,
            fontSize: TYPOGRAPHY.fontSize.xs,
            color: colors.onSurfaceVariant,
            textAlign: "center" as const,
            lineHeight: 18,
        },
    };
}

export default function HelpScreen() {
    const router = useRouter();
    const styles = useThemedStyles(createStyles);
    const colors = useColors();

    const ActionRow = ({
        icon,
        title,
        subtitle,
        onPress,
        isLast,
    }: {
        icon: MaterialIconName;
        title: string;
        subtitle: string;
        onPress: () => void;
        isLast?: boolean;
    }) => (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [
                styles.row,
                !isLast ? styles.rowBorder : null,
                pressed ? layout.pressed : null,
            ]}
            accessibilityRole="button"
            accessibilityLabel={title}
        >
            <View style={styles.iconWrap}>
                <MaterialIcon name={icon} size={20} color={colors.primary} />
            </View>
            <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>{title}</Text>
                <Text style={styles.rowSubtitle}>{subtitle}</Text>
            </View>
            <MaterialIcon name="chevron_right" size={22} color={colors.onSurfaceVariant} />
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
                <Text style={styles.headerTitle}>Help & Support</Text>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <View>
                    <Text style={styles.sectionLabel}>Contact us</Text>
                    <View style={styles.card}>
                        <ActionRow
                            icon="email"
                            title="Email support"
                            subtitle={SUPPORT_EMAIL}
                            onPress={() => openMail(SUPPORT_EMAIL, "Email support")}
                        />
                        <ActionRow
                            icon="send"
                            title="Report a problem"
                            subtitle={`Send bug details to ${BUG_EMAIL}`}
                            onPress={() => openMail(BUG_EMAIL, "Report a problem")}
                            isLast
                        />
                    </View>
                </View>

                <View>
                    <Text style={styles.sectionLabel}>Quick answers</Text>
                    <View style={styles.card}>
                        {FAQS.map((faq, index) => (
                            <View
                                key={faq.q}
                                style={[styles.faqItem, index < FAQS.length - 1 ? styles.rowBorder : null]}
                            >
                                <Text style={styles.faqQ}>{faq.q}</Text>
                                <Text style={styles.faqA}>{faq.a}</Text>
                            </View>
                        ))}
                    </View>
                </View>

                <View>
                    <Text style={styles.sectionLabel}>Legal</Text>
                    <View style={styles.card}>
                        <ActionRow
                            icon="shield"
                            title="Privacy Policy"
                            subtitle="How we handle your data"
                            onPress={() => openLink(PRIVACY_URL)}
                        />
                        <ActionRow
                            icon="info"
                            title="Terms of Service"
                            subtitle="App usage terms"
                            onPress={() => openLink(TERMS_URL)}
                            isLast
                        />
                    </View>
                </View>

                <Text style={styles.footer}>
                    Sainik Prep is an independent educational application and is not affiliated with
                    NTA, Sainik Schools Society, or the Government of India.
                </Text>
            </ScrollView>
        </SafeAreaView>
    );
}
