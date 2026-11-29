import React from 'react';
import { Text, View, StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { MathView } from 'expo-mathjax';
import {
    hasBlockContent,
    parseMathBlocks,
    parseLatexSegments,
    type LatexSegment,
    type MathLine,
} from '../../utils/latex';

interface LatexTextProps {
    content?: string | null;
    color: string;
    fontSize?: number;
    fontFamily?: string;
    fontWeight?: TextStyle['fontWeight'];
    lineHeight?: number;
    style?: StyleProp<TextStyle>;
    containerStyle?: StyleProp<ViewStyle>;
    align?: 'left' | 'center';
}

type InlineRun = { kind: 'inline'; segments: LatexSegment[] };
type DisplayRun = { kind: 'display'; value: string };

function groupSegments(segments: LatexSegment[]): Array<InlineRun | DisplayRun> {
    const blocks: Array<InlineRun | DisplayRun> = [];
    let inline: LatexSegment[] = [];

    const flush = () => {
        if (!inline.length) return;
        blocks.push({ kind: 'inline', segments: inline });
        inline = [];
    };

    for (const segment of segments) {
        if (segment.type === 'math' && segment.display) {
            flush();
            blocks.push({ kind: 'display', value: segment.value });
        } else {
            inline.push(segment);
        }
    }
    flush();
    return blocks;
}

/** `**bold**` runs inside a prose segment, so solutions keep their emphasis. */
const BOLD_RE = /\*\*([^*\n]+)\*\*/g;

const TextWithBold: React.FC<{
    value: string;
    style: StyleProp<TextStyle>;
    boldWeight: TextStyle['fontWeight'];
}> = ({ value, style, boldWeight }) => {
    if (!value.includes('**')) return <Text style={style}>{value}</Text>;

    const parts: React.ReactNode[] = [];
    let last = 0;
    let match: RegExpExecArray | null;
    BOLD_RE.lastIndex = 0;
    while ((match = BOLD_RE.exec(value)) !== null) {
        if (match.index > last) parts.push(value.slice(last, match.index));
        parts.push(
            <Text key={`b-${match.index}`} style={[style, { fontWeight: boldWeight }]}>
                {match[1]}
            </Text>,
        );
        last = match.index + match[0].length;
    }
    if (last < value.length) parts.push(value.slice(last));
    return <Text style={style}>{parts}</Text>;
};

/** Renders mixed prose and TeX. Inline math stays on the text line; display math is its own block. */
export const LatexText: React.FC<LatexTextProps> = ({
    content,
    color,
    fontSize = 16,
    fontFamily,
    fontWeight,
    lineHeight,
    style,
    containerStyle,
    align = 'left',
}) => {
    const text = content ?? '';
    const textStyle: TextStyle = {
        color,
        fontSize,
        fontFamily,
        fontWeight,
        lineHeight: lineHeight ?? Math.round(fontSize * 1.4),
        textAlign: align,
    };

    if (!text) return null;

    const renderLine = (segments: MathLine, key: string) => {
        const blocks = groupSegments(segments);
        return (
            <View key={key} style={styles.inlineRow}>
                {blocks.map((block, blockIndex) => {
                    if (block.kind === 'display') {
                        return (
                            <View key={`${key}-d-${blockIndex}`} style={styles.displayMath}>
                                <MathView tex={block.value} display color={color} fontSize={fontSize + 2} />
                            </View>
                        );
                    }
                    return block.segments.map((segment, segmentIndex) => {
                        if (segment.type === 'text') {
                            if (!segment.value) return null;
                            return (
                                <TextWithBold
                                    key={`${key}-t-${blockIndex}-${segmentIndex}`}
                                    value={segment.value}
                                    style={[textStyle, styles.inlineText, style]}
                                    boldWeight={fontWeight === '700' ? '800' : '700'}
                                />
                            );
                        }
                        return (
                            <View
                                key={`${key}-m-${blockIndex}-${segmentIndex}`}
                                style={styles.inlineMath}
                            >
                                <MathView
                                    tex={segment.value}
                                    display={false}
                                    color={color}
                                    fontSize={fontSize}
                                />
                            </View>
                        );
                    });
                })}
            </View>
        );
    };

    // Plain prose with no math, lists, tables or emphasis stays a single Text node.
    if (!hasBlockContent(text)) {
        return <Text style={[textStyle, style]}>{text}</Text>;
    }

    const blocks = parseMathBlocks(text);
    const alignStyle = align === 'center' ? styles.alignCenter : styles.alignLeft;

    return (
        <View style={[styles.stack, alignStyle, containerStyle]}>
            {blocks.map((block, index) => {
                if (block.kind === 'bullets') {
                    return (
                        <View key={`b-${index}`} style={styles.list}>
                            {block.items.map((item, itemIndex) => (
                                <View key={`b-${index}-${itemIndex}`} style={styles.bulletRow}>
                                    <Text style={[textStyle, styles.bulletMark]}>•</Text>
                                    <View style={styles.bulletBody}>
                                        {renderLine(item, `b-${index}-${itemIndex}`)}
                                    </View>
                                </View>
                            ))}
                        </View>
                    );
                }

                if (block.kind === 'table') {
                    return (
                        <View key={`t-${index}`} style={styles.table}>
                            {block.header ? (
                                <View style={[styles.tableRow, styles.tableHeaderRow]}>
                                    {block.header.map((cell, cellIndex) => (
                                        <View key={`th-${cellIndex}`} style={styles.tableCell}>
                                            {renderLine(
                                                cell.map((segment) =>
                                                    segment.type === 'text'
                                                        ? { ...segment, value: segment.value.trim() }
                                                        : segment,
                                                ),
                                                `th-${index}-${cellIndex}`,
                                            )}
                                        </View>
                                    ))}
                                </View>
                            ) : null}
                            {block.rows.map((row, rowIndex) => (
                                <View key={`tr-${rowIndex}`} style={styles.tableRow}>
                                    {row.map((cell, cellIndex) => (
                                        <View key={`td-${cellIndex}`} style={styles.tableCell}>
                                            {renderLine(cell, `td-${index}-${rowIndex}-${cellIndex}`)}
                                        </View>
                                    ))}
                                </View>
                            ))}
                        </View>
                    );
                }

                return (
                    <View key={`p-${index}`} style={styles.paragraph}>
                        {block.lines.map((line, lineIndex) => renderLine(line, `p-${index}-${lineIndex}`))}
                    </View>
                );
            })}
        </View>
    );
};

const styles = StyleSheet.create({
    stack: {
        width: '100%',
        gap: 4,
    },
    alignLeft: {
        alignItems: 'flex-start',
    },
    alignCenter: {
        alignItems: 'center',
    },
    paragraph: {
        width: '100%',
        gap: 2,
    },
    inlineRow: {
        width: '100%',
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
    },
    inlineText: {
        flexShrink: 1,
    },
    inlineMath: {
        marginHorizontal: 2,
        justifyContent: 'center',
    },
    displayMath: {
        width: '100%',
        alignItems: 'center',
        marginVertical: 8,
    },
    list: {
        width: '100%',
        gap: 4,
    },
    bulletRow: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 6,
    },
    bulletBody: {
        flex: 1,
    },
    bulletMark: {
        minWidth: 10,
    },
    table: {
        width: '100%',
        borderWidth: 1,
        borderColor: 'rgba(127,127,127,0.35)',
        borderRadius: 6,
        overflow: 'hidden',
    },
    tableRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    tableHeaderRow: {
        backgroundColor: 'rgba(127,127,127,0.12)',
    },
    tableCell: {
        flex: 1,
        paddingHorizontal: 8,
        paddingVertical: 6,
    },
});

export default LatexText;
