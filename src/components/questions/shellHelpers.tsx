import React from 'react';
import type { ReactNode } from 'react';
import type { SharedQuestionProps, QuestionSolveStatus } from './types';
import { FigureBlock, normaliseSvg } from './FigureBlock';

/**
 * A question's own figure, for variants that do not draw a dedicated plate.
 * Returns null when there is no raster crop and no usable SVG, so the shell
 * context slot stays empty instead of showing an empty box.
 */
export function stemFigure(question: SharedQuestionProps['question']): ReactNode {
    const svg = question.diagram_svg && normaliseSvg(question.diagram_svg) ? question.diagram_svg : null;
    if (!question.diagram_path && !svg) return null;
    return <FigureBlock image_path={question.diagram_path} svg={svg} />;
}

/** Map shared props → shell header/footer fields. */
export function shellFromShared(props: SharedQuestionProps) {
    const {
        question,
        showBookmark = false,
        isBookmarked,
        onToggleBookmark,
        showFooter = false,
        footerCtaLabel,
        onFooterCta,
        solveStatus,
        revealed,
        mode,
        selectedValue,
        counterTotal,
        headerAction,
        sectionLabel,
    } = props;

    let footerStatus: QuestionSolveStatus | null = solveStatus ?? null;
    if (!footerStatus && mode === 'practice' && revealed) {
        const correct = question.options.find((o) => o.is_correct);
        const correctVal =
            props.selectionMode === 'option_id' ? correct?.id : correct?.option_key;
        footerStatus =
            selectedValue && correctVal && selectedValue === correctVal
                ? 'correct'
                : selectedValue
                  ? 'incorrect'
                  : 'unattempted';
    }

    return {
        counterNumber: props.questionNumber,
        counterTotal,
        headerAction,
        sectionLabel,
        showBookmark,
        isBookmarked,
        onToggleBookmark,
        showFooter,
        footerStatus,
        footerMarks: footerStatus === 'correct' ? question.marks : null,
        footerCtaLabel,
        onFooterCta,
    };
}
