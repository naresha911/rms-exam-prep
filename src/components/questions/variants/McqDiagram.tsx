import React from 'react';
import { View, Text } from 'react-native';
import { BORDER_RADIUS, SPACING, TYPOGRAPHY } from '../../../constants';
import { useThemedStyles, type ColorPalette } from '../../../theme';
import { QuestionCardShell } from '../QuestionCardShell';
import { OptionStack } from '../OptionStack';
import { StemText } from '../StemText';
import { shellFromShared, stemFigure } from '../shellHelpers';
import type { SharedQuestionProps } from '../types';

function createStyles(colors: ColorPalette) {
    return {
        well: {
            backgroundColor: colors.surfaceContainerHigh,
            borderRadius: BORDER_RADIUS.xl,
            padding: SPACING[3],
            alignItems: 'center' as const,
            gap: SPACING[2],
        },
        caption: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: 12,
            color: colors.onSurfaceVariant,
        },
    };
}

/** Shared diagram on a light plate, then full-width answer rows. */
export const McqDiagram: React.FC<SharedQuestionProps> = (props) => {
    const styles = useThemedStyles(createStyles);
    const shell = shellFromShared(props);
    const figure = stemFigure(props.question);
    const browseRevealed =
        props.mode === 'browse' &&
        (props.solveStatus === 'correct' || props.solveStatus === 'incorrect');

    return (
        <QuestionCardShell
            {...shell}
            stem={<StemText>{props.question.question_text || ''}</StemText>}
            context={
                figure ? (
                    <View style={styles.well}>
                        {figure}
                        <Text style={styles.caption}>Figure</Text>
                    </View>
                ) : null
            }
        >
            <OptionStack
                options={props.question.options}
                selectedValue={props.selectedValue}
                selectionMode={props.selectionMode}
                mode={props.mode}
                revealed={props.revealed}
                browseRevealed={browseRevealed}
                onSelect={props.onSelect}
            />
        </QuestionCardShell>
    );
};

export default McqDiagram;
