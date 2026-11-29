import React from 'react';
import { Image, Text, View } from 'react-native';
import { BORDER_RADIUS, SPACING, TYPOGRAPHY } from '../../../constants';
import { useColors, useThemedStyles, type ColorPalette } from '../../../theme';
import { QuestionCardShell } from '../QuestionCardShell';
import { FigureOptionTile } from '../FigureOptionTile';
import { StemText } from '../StemText';
import { InlineSvg, normaliseSvg } from '../FigureBlock';
import { shellFromShared } from '../shellHelpers';
import { MaterialIcon } from '../../ui/MaterialIcon';
import type { SharedQuestionProps } from '../types';

function createStyles(colors: ColorPalette) {
    return {
        panel: {
            backgroundColor: colors.surfaceContainerHigh,
            borderRadius: BORDER_RADIUS.xl,
            padding: SPACING[3],
            gap: SPACING[2],
        },
        label: {
            fontFamily: TYPOGRAPHY.fontFamily.semibold,
            fontSize: 12,
            fontWeight: '600' as const,
            color: colors.onSurfaceVariant,
        },
        row: {
            flexDirection: 'row' as const,
            gap: SPACING[2],
        },
        cell: {
            flex: 1,
            aspectRatio: 1,
            backgroundColor: colors.figurePlate,
            borderRadius: BORDER_RADIUS.lg,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            alignItems: 'center' as const,
            justifyContent: 'center' as const,
            padding: SPACING[1],
        },
        cellWide: {
            width: '100%' as const,
            height: 160,
            backgroundColor: colors.figurePlate,
            borderRadius: BORDER_RADIUS.lg,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            alignItems: 'center' as const,
            justifyContent: 'center' as const,
            padding: SPACING[2],
        },
        image: {
            width: '100%' as const,
            height: '100%' as const,
        },
        optionGrid: {
            flexDirection: 'row' as const,
            flexWrap: 'wrap' as const,
            marginHorizontal: -SPACING[1],
        },
        optionCell: {
            width: '50%' as const,
            padding: SPACING[1],
        },
    };
}

/** Non-verbal series: problem figures, then square option tiles. */
export const FigureSeries: React.FC<SharedQuestionProps> = (props) => {
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const shell = shellFromShared(props);
    const hintUris = (props.question.presentationHints?.problemFigureUris ?? []).filter(Boolean);
    // With no hint URIs, the question's own diagram is the figure shown above its
    // picture choices — that is how a reader-drawn stem figure reaches this variant.
    const stemPath = !hintUris.length ? props.question.diagram_path : null;
    const stemSvg =
        !hintUris.length && !stemPath && props.question.diagram_svg && normaliseSvg(props.question.diagram_svg)
            ? props.question.diagram_svg
            : null;
    const browseRevealed =
        props.mode === 'browse' &&
        (props.solveStatus === 'correct' || props.solveStatus === 'incorrect');
    const cells = hintUris.length > 0 && hintUris.length < 4
        ? [...hintUris, '']
        : hintUris.slice(0, 4);
    const sortedOptions = [...props.question.options].sort(
        (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0)
    );

    const context = stemSvg ? (
        <View style={styles.panel}>
            <Text style={styles.label}>Problem Figure</Text>
            <InlineSvg svg={stemSvg} width="100%" height={160} />
        </View>
    ) : stemPath ? (
        <View style={styles.panel}>
            <Text style={styles.label}>Problem Figure</Text>
            <View style={styles.cellWide}>
                <Image source={{ uri: stemPath }} style={styles.image} resizeMode="contain" />
            </View>
        </View>
    ) : cells.length > 0 ? (
        <View style={styles.panel}>
            <Text style={styles.label}>Problem Figures</Text>
            <View style={styles.row}>
                {cells.map((uri, index) => (
                    <View key={`${uri}-${index}`} style={styles.cell}>
                        {uri ? (
                            <Image source={{ uri }} style={styles.image} resizeMode="contain" />
                        ) : (
                            <MaterialIcon name="help" size={28} color={colors.primary} />
                        )}
                    </View>
                ))}
            </View>
        </View>
    ) : null;

    return (
        <QuestionCardShell
            {...shell}
            stem={<StemText>{props.question.question_text || ''}</StemText>}
            context={context}
        >
            <View style={styles.optionGrid}>
                {sortedOptions.map((option) => (
                    <View key={option.id} style={styles.optionCell}>
                        <FigureOptionTile
                            option={option}
                            selectedValue={props.selectedValue}
                            selectionMode={props.selectionMode}
                            mode={props.mode}
                            revealed={props.revealed}
                            browseRevealed={browseRevealed}
                            onSelect={props.onSelect}
                        />
                    </View>
                ))}
            </View>
        </QuestionCardShell>
    );
};

export default FigureSeries;
