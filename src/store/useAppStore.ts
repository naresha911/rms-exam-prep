// Zustand Store for Global App State
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { OnboardingData, PracticeQuestion, StudentProfile } from '../types';
import type { Appearance } from '../theme/palette';

// User preferences store
interface UserPreferences {
    notifications: boolean;
    sound: boolean;
    dailyGoal: number;
    preferredLanguage: string;
    /** Unset installs stay dark. The old unused `darkMode` flag is ignored. */
    appearance: Appearance;
    /** After answering, automatically open the worked solution. Default on. */
    autoShowSolution: boolean;
}

interface AppState {
    // User state
    user: StudentProfile | null;
    isAuthenticated: boolean;
    isLoading: boolean;

    // Onboarding
    onboardingComplete: boolean;
    onboardingData: OnboardingData;

    // Preferences
    preferences: UserPreferences;

    // Current practice session
    currentPracticeSession: {
        questions: PracticeQuestion[];
        currentIndex: number;
        answers: Record<string, string[]>;
        startTime: string;
    } | null;

    // Last practice activity (for Continue Learning card)
    lastPracticeActivity: {
        subjectId: number;
        subjectName: string;
        topicId: number | null;
        topicName: string;
        progress: number; // 0-100 percentage
        completedAt: string;
    } | null;

    // Actions
    setUser: (user: StudentProfile | null) => void;
    setAuthenticated: (isAuth: boolean) => void;
    setLoading: (isLoading: boolean) => void;

    // Onboarding actions
    setOnboardingComplete: (complete: boolean) => void;
    setOnboardingData: (data: Partial<OnboardingData>) => void;
    resetOnboarding: () => void;

    // Preferences actions
    updatePreferences: (prefs: Partial<UserPreferences>) => void;
    setDailyGoal: (goal: number) => void;

    // Practice session actions
    startPracticeSession: (questions: PracticeQuestion[]) => void;
    recordAnswer: (questionId: string, selectedOptions: string[]) => void;
    nextQuestion: () => void;
    endPracticeSession: () => PracticeQuestion[];

    // Last activity actions
    setLastPracticeActivity: (activity: { subjectId: number; subjectName: string; topicId: number | null; topicName: string; progress: number }) => void;

    // Reset
    resetStore: () => void;
}

// Default values
const defaultOnboardingData: OnboardingData = {
    targetClass: null,
    goal: null,
};

const defaultPreferences: UserPreferences = {
    notifications: true,
    sound: true,
    dailyGoal: 20,
    preferredLanguage: 'en',
    appearance: 'dark',
    autoShowSolution: true,
};

export const useAppStore = create<AppState>()(
    persist(
        (set, get) => ({
            // Initial state
            user: null,
            isAuthenticated: false,
            isLoading: false,

            onboardingComplete: false,
            onboardingData: defaultOnboardingData,

            preferences: defaultPreferences,

            currentPracticeSession: null,

            lastPracticeActivity: null,

            // Actions
            setUser: (user) => set({ user }),

            setAuthenticated: (isAuth) => set({ isAuthenticated: isAuth }),

            setLoading: (isLoading) => set({ isLoading }),

            setOnboardingComplete: (complete) => set({ onboardingComplete: complete }),

            setOnboardingData: (data) => set((state) => ({
                onboardingData: { ...state.onboardingData, ...data },
            })),

            resetOnboarding: () => set({
                onboardingComplete: false,
                onboardingData: defaultOnboardingData,
            }),

            updatePreferences: (prefs) => set((state) => ({
                preferences: { ...state.preferences, ...prefs },
            })),

            setDailyGoal: (goal) => set((state) => {
                const safeGoal = Math.max(1, Math.round(goal));
                if (state.preferences.dailyGoal === safeGoal) return state;
                return {
                    preferences: { ...state.preferences, dailyGoal: safeGoal },
                };
            }),

            startPracticeSession: (questions) => set({
                currentPracticeSession: {
                    questions,
                    currentIndex: 0,
                    answers: {},
                    startTime: new Date().toISOString(),
                },
            }),

            recordAnswer: (questionId, selectedOptions) => set((state) => {
                if (!state.currentPracticeSession) return state;

                return {
                    currentPracticeSession: {
                        ...state.currentPracticeSession,
                        answers: {
                            ...state.currentPracticeSession.answers,
                            [questionId]: selectedOptions,
                        },
                    },
                };
            }),

            nextQuestion: () => set((state) => {
                if (!state.currentPracticeSession) return state;

                const nextIndex = state.currentPracticeSession.currentIndex + 1;
                const hasMore = nextIndex < state.currentPracticeSession.questions.length;

                return {
                    currentPracticeSession: {
                        ...state.currentPracticeSession,
                        currentIndex: hasMore ? nextIndex : state.currentPracticeSession.currentIndex,
                    },
                };
            }),

            endPracticeSession: () => {
                const state = get();
                const session = state.currentPracticeSession;

                set({ currentPracticeSession: null });

                return session?.questions || [];
            },

            setLastPracticeActivity: (activity) => set({
                lastPracticeActivity: {
                    ...activity,
                    completedAt: new Date().toISOString(),
                },
            }),

            resetStore: () => set({
                user: null,
                isAuthenticated: false,
                onboardingComplete: false,
                onboardingData: defaultOnboardingData,
                preferences: defaultPreferences,
                currentPracticeSession: null,
                lastPracticeActivity: null,
            }),
        }),
        {
            name: 'app-storage',
            storage: createJSONStorage(() => AsyncStorage),
            partialize: (state) => ({
                // Only persist these fields
                onboardingComplete: state.onboardingComplete,
                onboardingData: state.onboardingData,
                preferences: state.preferences,
                lastPracticeActivity: state.lastPracticeActivity,
            }),
            merge: (persistedState, currentState) => {
                const persisted = (persistedState || {}) as Partial<AppState>;
                return {
                    ...currentState,
                    ...persisted,
                    preferences: {
                        ...defaultPreferences,
                        ...(persisted.preferences || {}),
                    },
                };
            },
        }
    )
);

// Export type for convenience
export type AppStore = typeof useAppStore;

export const isAutoShowSolution = (prefs?: UserPreferences | null) =>
    prefs?.autoShowSolution !== false;

export default useAppStore;
