// useSessionAnalysis — derives live progress stats for a running session.
// Pure derivation from in-memory session state; no fetching, no React state.
// Both practice and mock-test screens normalize their question/answer shapes
// into these inputs so one analysis surface serves every session type.

import { useMemo } from "react";

/** Per-question status used by the analysis navigator and legend. */
export type SessionQuestionState =
    | "unanswered"
    | "skipped"
    | "marked"
    | "correct"
    | "wrong";

export interface AnalysisQuestion {
    id: string;
    /** Value compared against the student's answer to decide correctness. */
    correctAnswer: string;
    /** Optional exam section name; omitted in practice mode. */
    section?: string | null;
}

export interface SectionBreakdown {
    name: string;
    total: number;
    attempted: number;
    correct: number;
    accuracy: number;
}

export interface SessionAnalysis {
    total: number;
    attempted: number;
    correct: number;
    wrong: number;
    unanswered: number;
    skipped: number;
    marked: number;
    /** Questions with no answer yet, whether the student passed them or not. */
    remaining: number;
    /** 0–100, rounded. Zero when nothing has been attempted yet. */
    accuracy: number;
    /** Index → state, for the question navigator. */
    states: Record<number, SessionQuestionState>;
    /** Only present when questions carry section names. */
    sections: SectionBreakdown[];
}

export interface SessionAnalysisInput {
    questions: AnalysisQuestion[];
    /** questionId → the answer value the student picked. */
    answers: Record<string, string>;
    /** Question ids the student flagged for review. */
    marked?: ReadonlySet<string>;
    currentIndex?: number;
}

/**
 * A question counts as attempted once it has an answer. It counts as skipped
 * when the student moved past it without answering. Questions ahead of the
 * cursor are unanswered. Marked questions keep their mark, and still count
 * toward attempted/correct when they were answered.
 */
export function deriveSessionAnalysis({
    questions,
    answers,
    marked,
    currentIndex = 0,
}: SessionAnalysisInput): SessionAnalysis {
    const states: Record<number, SessionQuestionState> = {};
    const sections = new Map<string, SectionBreakdown>();

    let attempted = 0;
    let correct = 0;
    let skipped = 0;
    let markedCount = 0;

    questions.forEach((question, index) => {
        const answer = answers[question.id];
        const isMarked = marked?.has(question.id) ?? false;
        const hasAnswer = answer !== undefined && answer !== null && answer !== "";
        const isCorrect = hasAnswer && answer === question.correctAnswer;

        if (hasAnswer) {
            attempted += 1;
            if (isCorrect) correct += 1;
        } else if (index < currentIndex) {
            skipped += 1;
        }
        if (isMarked) markedCount += 1;

        if (isMarked) states[index] = "marked";
        else if (hasAnswer) states[index] = isCorrect ? "correct" : "wrong";
        else if (index < currentIndex) states[index] = "skipped";
        else states[index] = "unanswered";

        if (question.section) {
            const bucket = sections.get(question.section) ?? {
                name: question.section,
                total: 0,
                attempted: 0,
                correct: 0,
                accuracy: 0,
            };
            bucket.total += 1;
            if (hasAnswer) bucket.attempted += 1;
            if (isCorrect) bucket.correct += 1;
            sections.set(question.section, bucket);
        }
    });

    return {
        total: questions.length,
        attempted,
        correct,
        wrong: attempted - correct,
        unanswered: questions.length - attempted - skipped,
        skipped,
        marked: markedCount,
        remaining: questions.length - attempted,
        accuracy: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
        states,
        sections: [...sections.values()].map((bucket) => ({
            ...bucket,
            accuracy:
                bucket.attempted > 0
                    ? Math.round((bucket.correct / bucket.attempted) * 100)
                    : 0,
        })),
    };
}

export function useSessionAnalysis(input: SessionAnalysisInput): SessionAnalysis {
    return useMemo(
        () => deriveSessionAnalysis(input),
        [input.questions, input.answers, input.marked, input.currentIndex],
    );
}

export default useSessionAnalysis;
