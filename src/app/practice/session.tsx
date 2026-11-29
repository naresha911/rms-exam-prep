// Practice Session — Stitch-aligned MCQ practice screen.
// Sticky header, progress bar, QuestionRenderer (practice mode), inline feedback, sticky CTA.
import { useEffect, useState } from "react";
import { View, Text, Pressable, ScrollView, Alert } from "react-native";
import { useLocalSearchParams, useRouter, Stack } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "../../components/ui/Button";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { GradientProgressBar } from "../../components/shared/GradientProgressBar";
import { EmptyState } from "../../components/ui/EmptyState";
import { MaterialIcon } from "../../components/ui/MaterialIcon";
import { QuestionRenderer, QuestionAssist } from "../../components/questions";
import { SessionTabs, type SessionTab } from "../../components/test/SessionTabs";
import { LiveAnalysis } from "../../components/test/LiveAnalysis";
import { useSessionAnalysis, type AnalysisQuestion } from "../../components/test/useSessionAnalysis";
import { fetchPracticeQuestions, toggleBookmark, reportQuestion } from "../../lib/supabase";
import { PracticeQuestion } from "../../types";
import { useAppStore, isAutoShowSolution } from "../../store/useAppStore";
import { SPACING, TYPOGRAPHY, BORDER_RADIUS, XP_REWARDS, SUBJECTS, getStandardIdFallback } from "../../constants";
import { layout, useColors, useThemedStyles, type ColorPalette } from "../../theme";
import { useResponsive } from "../../hooks/useResponsive";
import { trackEvent, trackPracticeCompletion, EVENTS } from "../../lib/analytics";

function createStyles(colors: ColorPalette) {
    return {
        container: {
            flex: 1,
            backgroundColor: colors.background,
        },
        header: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            justifyContent: "space-between" as const,
            paddingHorizontal: SPACING[4],
            height: 56,
            backgroundColor: colors.sessionHeader,
        },
        headerTablet: {
            paddingHorizontal: SPACING[6],
        },
        headerBtn: {
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: "center" as const,
            justifyContent: "center" as const,
        },
        headerBtnPressed: {
            backgroundColor: colors.sessionHeaderPill,
        },
        headerTitle: {
            flex: 1,
            textAlign: "center" as const,
            fontFamily: TYPOGRAPHY.fontFamily.bold,
            fontSize: TYPOGRAPHY.fontSize.lg,
            color: colors.onSessionHeader,
            fontWeight: TYPOGRAPHY.fontWeight.bold,
            marginHorizontal: SPACING[2],
        },
        headerActions: {
            flexDirection: "row" as const,
            alignItems: "center" as const,
            gap: SPACING[1],
        },
        tabBar: {
            paddingHorizontal: SPACING[4],
            paddingTop: SPACING[3],
            paddingBottom: SPACING[2],
            backgroundColor: colors.background,
        },
        tabBarTablet: {
            paddingHorizontal: SPACING[6],
        },
        scrollContent: {
            padding: SPACING[4],
            paddingBottom: SPACING[4],
            alignItems: "center" as const,
        },
        scrollContentTablet: {
            padding: SPACING[6],
        },
        contentColumn: {
            width: "100%" as const,
            maxWidth: 720,
        },
        progressSection: {
            marginBottom: SPACING[5],
        },
        progressBar: {
            borderRadius: BORDER_RADIUS.full,
            overflow: "hidden" as const,
        },
        optionsContainer: {
            gap: SPACING[3],
            marginBottom: SPACING[4],
        },
        bottomPadding: {
            height: SPACING[6],
        },
        ctaBar: {
            paddingHorizontal: SPACING[4],
            paddingTop: SPACING[4],
            backgroundColor: colors.background,
        },
        ctaBarInner: {
            width: "100%" as const,
            maxWidth: 720,
            alignSelf: "center" as const,
        },
    };
}

function formatElapsed(totalSeconds: number) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export default function PracticeSessionScreen() {
    const router = useRouter();
    const { subjectId, topicId, count } = useLocalSearchParams<{
        subjectId: string;
        topicId?: string;
        count: string;
    }>();
    const { user, addXP, updateDailyProgress, updateStreak, checkDailyGoal, unlockBadge, setLastPracticeActivity, preferences } = useAppStore();
    const colors = useColors();
    const styles = useThemedStyles(createStyles);
    const insets = useSafeAreaInsets();
    const { isTablet } = useResponsive();

    const [loading, setLoading] = useState(true);
    const [questions, setQuestions] = useState<PracticeQuestion[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [selectedOption, setSelectedOption] = useState<string | null>(null);
    const [showFeedback, setShowFeedback] = useState(false);
    const [isCorrect, setIsCorrect] = useState(false);
    const [correctCount, setCorrectCount] = useState(0);
    const [sessionStartTime] = useState(Date.now());
    const [isBookmarked, setIsBookmarked] = useState(false);
    const [activeTab, setActiveTab] = useState<SessionTab>("session");
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    // option_key per answered question, kept for the live analysis surface
    const [answers, setAnswers] = useState<Record<string, string>>({});

    const questionCount = parseInt(count || "10", 10);
    const subjectIdNum = parseInt(subjectId || "0", 10);
    const topicIdNum = topicId ? parseInt(topicId, 10) : undefined;

    // Get subject name for header
    const allSubjects = [...SUBJECTS.class5, ...SUBJECTS.class8];
    const subject = allSubjects.find((s) => s.id === subjectIdNum);
    const subjectName = subject?.name || "Practice";

    useEffect(() => {
        loadQuestions();
        trackEvent(EVENTS.PRACTICE_STARTED, { subjectId: subjectIdNum, topicId: topicIdNum ?? null, count: questionCount });
    }, []);

    useEffect(() => {
        if (loading) return;
        const tick = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
        return () => clearInterval(tick);
    }, [loading]);

    const loadQuestions = async () => {
        setLoading(true);
        try {
            const { data, error } = await fetchPracticeQuestions(
                subjectIdNum,
                topicIdNum,
                getStandardIdFallback(user?.target_class),
                undefined,
                questionCount
            );

            if (error) {
                Alert.alert("Error", "Failed to load questions. Please try again.");
                return;
            }

            if (data && data.length > 0) {
                const transformedQuestions: PracticeQuestion[] = data.map((q: any) => ({
                    ...q,
                    question_text: q.question_translations?.[0]?.question_text || "",
                    hint: q.question_translations?.[0]?.hint || null,
                    explanation: q.question_translations?.[0]?.explanation || "",
                    explanation_diagram_path: q.question_translations?.[0]?.explanation_diagram_path || null,
                    explanation_diagram_svg: q.question_translations?.[0]?.explanation_diagram_svg || null,
                    options: (q.question_options || []).map((opt: any) => ({
                        ...opt,
                        option_text: opt.option_translations?.[0]?.option_text || "",
                        option_image_path: opt.option_translations?.[0]?.option_image_path ?? null,
                        option_svg: opt.option_translations?.[0]?.option_svg ?? null,
                    })),
                }));
                setQuestions(transformedQuestions);
            } else {
                setQuestions([]);
            }
        } catch (e: any) {
            console.error("Error loading questions:", e);
            setQuestions([]);
        } finally {
            setLoading(false);
        }
    };

    const currentQuestion = questions[currentIndex];
    const isLastQuestion = currentIndex === questions.length - 1;
    const progress = (currentIndex + 1) / questions.length;

    const analysisQuestions: AnalysisQuestion[] = questions.map((question) => ({
        id: question.id,
        correctAnswer:
            question.options.find((opt) => opt.is_correct)?.option_key ?? "",
    }));
    const analysis = useSessionAnalysis({
        questions: analysisQuestions,
        answers,
        currentIndex,
    });
    const elapsedLabel = formatElapsed(elapsedSeconds);

    const handleSelectOption = (optionKey: string) => {
        if (showFeedback) return;
        setSelectedOption(optionKey);
    };

    const handleSubmit = () => {
        if (showFeedback) return;
        if (!selectedOption) {
            Alert.alert("Select an answer", "Please select an option to continue.");
            return;
        }

        const correctOption = currentQuestion.options.find((opt) => opt.is_correct);
        const correct = correctOption && selectedOption === correctOption.option_key;

        setIsCorrect(correct || false);
        setShowFeedback(true);
        setAnswers((prev) => ({ ...prev, [currentQuestion.id]: selectedOption }));

        if (correct) {
            setCorrectCount((c) => c + 1);
            addXP(XP_REWARDS.correctAnswer);
        }

        updateDailyProgress(1, correct || false);
        updateStreak();
        trackEvent(EVENTS.QUESTION_ANSWERED, { subjectId: subjectIdNum, isCorrect: correct ?? false, questionIndex: currentIndex });

        if (correct) {
            unlockBadge("first_question");
        }
    };

    const handleToggleBookmark = async () => {
        if (!user?.id || !currentQuestion) return;
        const { error } = await toggleBookmark(user.id, currentQuestion.id);
        if (!error) {
            setIsBookmarked((prev) => !prev);
        }
    };

    const handleReport = () => {
        if (!currentQuestion) return;
        Alert.alert(
            'Report Question',
            'Why are you reporting this question?',
            [
                { text: 'Wrong answer', onPress: () => submitReport('wrong_answer') },
                { text: 'Typo', onPress: () => submitReport('typo') },
                { text: 'Bad image', onPress: () => submitReport('bad_image') },
                { text: 'Duplicate', onPress: () => submitReport('duplicate') },
                { text: 'Cancel', style: 'cancel' },
            ]
        );
    };

    const submitReport = async (reason: string) => {
        if (!user?.id || !currentQuestion) return;
        const { error } = await reportQuestion(currentQuestion.id, user.id, reason);
        if (!error) {
            Alert.alert('Thank you', 'Your report has been submitted.');
        }
    };

    const handleNext = () => {
        if (isLastQuestion) {
            handleFinish();
        } else {
            setCurrentIndex((i) => i + 1);
            setSelectedOption(null);
            setShowFeedback(false);
            setIsCorrect(false);
        }
    };

    /** Jump from the analysis tab: restore that question exactly as it was left. */
    const handleJumpToQuestion = (index: number) => {
        const target = questions[index];
        const priorAnswer = target ? answers[target.id] : undefined;
        setCurrentIndex(index);
        setSelectedOption(priorAnswer ?? null);
        setShowFeedback(priorAnswer !== undefined);
        setIsCorrect(
            priorAnswer !== undefined &&
                priorAnswer === target?.options.find((opt) => opt.is_correct)?.option_key,
        );
        setActiveTab("session");
    };

    const handleFinish = () => {
        if (checkDailyGoal()) {
            addXP(XP_REWARDS.dailyGoalComplete);
            unlockBadge("daily_goal_complete");
        }

        const subject = allSubjects.find((s) => s.id === subjectIdNum);
        setLastPracticeActivity({
            subjectId: subjectIdNum,
            subjectName: subject?.name || "Practice",
            topicId: topicIdNum || null,
            topicName: subject?.name || "Practice",
            progress: Math.round((correctCount / questions.length) * 100),
        });
        trackPracticeCompletion(subjectIdNum, correctCount, questions.length, correctCount * XP_REWARDS.correctAnswer);

        router.replace({
            pathname: "/practice/result",
            params: {
                correct: correctCount.toString(),
                total: questions.length.toString(),
                time: Math.floor((Date.now() - sessionStartTime) / 1000).toString(),
            },
        });
    };

    if (loading) {
        return <LoadingSpinner fullScreen message="Loading questions..." />;
    }

    if (questions.length === 0) {
        return (
            <SafeAreaView style={styles.container}>
                <Stack.Screen
                    options={{
                        headerShown: true,
                        title: "Practice",
                        headerShadowVisible: false,
                    }}
                />
                <EmptyState
                    title="No questions found"
                    description="Looks like this topic doesn't have any questions yet. Why not try a different topic and keep up the great work!"
                    mascot="encouraging"
                    actionLabel="Go Back"
                    onAction={() => router.back()}
                />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />

            {/* Stitch-style sticky header */}
            <View style={[styles.header, isTablet ? styles.headerTablet : null]}>
                <Pressable
                    onPress={() => router.back()}
                    style={({ pressed }) => [styles.headerBtn, pressed ? styles.headerBtnPressed : null]}
                    accessibilityLabel="Exit practice"
                >
                    <MaterialIcon name="close" size={24} color={colors.onSurface} />
                </Pressable>

                <Text style={styles.headerTitle} numberOfLines={1}>
                    {subjectName}
                </Text>

                <View style={styles.headerActions}>
                    <Pressable
                        onPress={handleToggleBookmark}
                        style={({ pressed }) => [styles.headerBtn, pressed ? styles.headerBtnPressed : null]}
                        accessibilityLabel={isBookmarked ? "Remove bookmark" : "Bookmark question"}
                    >
                        <MaterialIcon
                            name={isBookmarked ? "bookmark" : "bookmark_border"}
                            size={22}
                            color={isBookmarked ? colors.primaryLight : colors.onSessionHeader}
                        />
                    </Pressable>
                    <Pressable
                        onPress={handleReport}
                        style={({ pressed }) => [styles.headerBtn, pressed ? styles.headerBtnPressed : null]}
                        accessibilityLabel="Report issue"
                    >
                        <MaterialIcon name="flag" size={22} color={colors.onSessionHeader} />
                    </Pressable>
                </View>
            </View>

            <View style={[styles.tabBar, isTablet ? styles.tabBarTablet : null]}>
                <SessionTabs
                    value={activeTab}
                    onChange={setActiveTab}
                    accuracy={analysis.accuracy}
                    attempted={analysis.attempted}
                    isTablet={isTablet}
                />
            </View>

            {activeTab === "analysis" ? (
                <LiveAnalysis
                    analysis={analysis}
                    currentIndex={currentIndex}
                    progress={progress}
                    timeCaption="Elapsed"
                    timeValue={elapsedLabel}
                    onQuestionPress={handleJumpToQuestion}
                />
            ) : (
                <>
                    {/* Main scrollable content */}
                    <ScrollView
                        style={layout.fill}
                        contentContainerStyle={[
                            styles.scrollContent,
                            isTablet ? styles.scrollContentTablet : null,
                        ]}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        <View style={styles.contentColumn}>
                            {/* Progress bar */}
                            <View style={styles.progressSection}>
                                <GradientProgressBar progress={progress} height={8} style={styles.progressBar} />
                            </View>

                            {/* Question presentation — shared variants via QuestionRenderer */}
                            <View style={styles.optionsContainer}>
                                <QuestionRenderer
                                    question={currentQuestion}
                                    mode="practice"
                                    selectionMode="option_key"
                                    selectedValue={selectedOption}
                                    revealed={showFeedback}
                                    onSelect={handleSelectOption}
                                    questionNumber={currentIndex + 1}
                                    counterTotal={questions.length}
                                    showBookmark={false}
                                    showFooter={false}
                                    debugSource="PracticeSession"
                                />
                            </View>

                            <QuestionAssist
                                key={currentQuestion.id}
                                hint={currentQuestion.hint}
                                solution={currentQuestion.explanation}
                                solutionDiagramUri={currentQuestion.explanation_diagram_path}
                                solutionDiagramSvg={currentQuestion.explanation_diagram_svg}
                                answered={showFeedback}
                                revealed={showFeedback}
                                isCorrect={isCorrect}
                                correctOptionLabel={currentQuestion.options.find((opt) => opt.is_correct)?.option_key?.toUpperCase()}
                                autoShowSolution={isAutoShowSolution(preferences)}
                            />

                            {/* Bottom padding for sticky CTA */}
                            <View style={styles.bottomPadding} />
                        </View>
                    </ScrollView>

                    {/* Stitch-style sticky bottom CTA — Session tab only */}
                    <View style={[styles.ctaBar, { paddingBottom: Math.max(insets.bottom, SPACING[4]) }]}>
                        <View style={styles.ctaBarInner}>
                            {showFeedback ? (
                                <Button
                                    title={isLastQuestion ? "See Results" : "Next Question"}
                                    onPress={handleNext}
                                    fullWidth
                                    size="lg"
                                    iconRight="arrow_forward"
                                />
                            ) : (
                                <Button
                                    title="Check Answer"
                                    onPress={handleSubmit}
                                    fullWidth
                                    size="lg"
                                    disabled={!selectedOption}
                                />
                            )}
                        </View>
                    </View>
                </>
            )}
        </SafeAreaView>
    );
}
