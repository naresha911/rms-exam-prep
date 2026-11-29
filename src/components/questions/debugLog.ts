import type { QuestionContentFlags, QuestionPresentation, QuestionRenderItem, QuestionUiMode } from './types';
import { getContentFlags } from './resolvePresentation';

const PREFIX = '[QuestionUI]';

/**
 * Dev-only logging for which presentation path is active.
 * Filter Metro/console with: QuestionUI
 */
export function logQuestionPresentation(params: {
    source: string;
    question: Pick<QuestionRenderItem, 'id' | 'question_type' | 'has_diagram' | 'diagram_path' | 'diagram_svg' | 'tags'> & {
        options?: { option_text?: string; option_image_path?: string | null; option_svg?: string | null }[];
        question_text?: string;
        presentationHints?: QuestionRenderItem['presentationHints'];
    };
    mode?: QuestionUiMode;
    presentation?: QuestionPresentation;
    selectionMode?: string;
    questionNumber?: number;
    extra?: Record<string, unknown>;
}): void {
    if (typeof __DEV__ === 'undefined' || !__DEV__) return;

    const flags: QuestionContentFlags | null = params.question
        ? getContentFlags(params.question as QuestionRenderItem)
        : null;

    // eslint-disable-next-line no-console
    console.log(PREFIX, {
        source: params.source,
        questionId: params.question.id,
        questionNumber: params.questionNumber,
        question_type: params.question.question_type,
        presentation: params.presentation ?? '(unresolved)',
        mode: params.mode,
        selectionMode: params.selectionMode,
        flags,
        // Figures are drawn either as a raster crop or as inline SVG, so log both
        // sources — a question with only SVG still has a figure to render.
        hasDiagramSvg: !!params.question.diagram_svg,
        hasOptionSvg: !!params.question.options?.some((o) => !!o.option_svg),
        stemPreview: (params.question.question_text || '').slice(0, 80),
        ...params.extra,
    });
}
