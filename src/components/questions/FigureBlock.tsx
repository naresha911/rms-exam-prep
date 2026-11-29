import React from 'react';
import { Image, Text, View, StyleSheet } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { BORDER_RADIUS, SPACING, TYPOGRAPHY } from '../../constants';
import { useColors, useThemedStyles, type ColorPalette } from '../../theme';

/**
 * A figure drawn by the paper reader arrives as inline SVG text, and cropped
 * figures as a storage path. Both are shown on a light plate so line art stays
 * legible in dark mode, with the description under it as a caption.
 */
export interface FigureSource {
    /** Storage path or public URL for a raster crop. */
    image_path?: string | null;
    /** Inline SVG markup for a generated figure. */
    svg?: string | null;
    /** Plain-language description printed under the figure. */
    description?: string | null;
}

/**
 * Trim the parts of an SVG that react-native-svg cannot parse: the XML prolog,
 * doctype, and any `class`/`style`-heavy foreign markup. MathJax/reader SVGs are
 * already plain shapes, so this only normalises the root element.
 */
export function normaliseSvg(svg: string): string | null {
    const trimmed = svg.trim();
    if (!trimmed.includes('<svg')) return null;
    const start = trimmed.indexOf('<svg');
    const body = trimmed.slice(start);
    return body.includes('</svg>') || body.endsWith('/>') ? body : `${body}</svg>`;
}

/** Width / height of an SVG's own viewport, from `viewBox` or its size attributes. */
function svgAspectRatio(xml: string): number | null {
    const viewBox = /viewBox\s*=\s*["']\s*[-0-9.]+\s+[-0-9.]+\s+([0-9.]+)\s+([0-9.]+)/i.exec(xml);
    if (viewBox) {
        const w = Number(viewBox[1]);
        const h = Number(viewBox[2]);
        if (w > 0 && h > 0) return w / h;
    }
    const width = /\bwidth\s*=\s*["']([0-9.]+)/i.exec(xml);
    const height = /\bheight\s*=\s*["']([0-9.]+)/i.exec(xml);
    if (width && height) {
        const w = Number(width[1]);
        const h = Number(height[1]);
        if (w > 0 && h > 0) return w / h;
    }
    return null;
}

/**
 * Renders inline SVG that fills the width of its slot, sizing its height from
 * the drawing's own aspect ratio unless the caller pins one.
 *
 * The wrapper takes a definite width and lets Yoga compute the height, so the
 * `<svg>` is never asked to size itself from a content-sized parent — that
 * circularity is what collapsed the figure to a thin sliver inside a centred
 * flex column. SvgXml then fills the box and its `viewBox` scales the drawing
 * to fit.
 */
export const InlineSvg: React.FC<{
    svg: string;
    width?: number | string;
    height?: number;
    color?: string;
}> = ({ svg, width = '100%', height, color }) => {
    const xml = normaliseSvg(svg);
    if (!xml) return null;

    const ratio = svgAspectRatio(xml);
    const boxStyle = height
        ? { width, height }
        : ratio
          ? { width, aspectRatio: ratio }
          : { width, height: 180 };

    return (
        <View style={[styles.svgBox, boxStyle]}>
            <SvgXml xml={xml} width="100%" height="100%" color={color} />
        </View>
    );
};

/** A single labelled figure block (question stem figure, solution figure). */
export const FigureBlock: React.FC<FigureSource & { label?: string }> = ({
    image_path,
    svg,
    description,
    label,
}) => {
    const styles = useThemedStyles(createStyles);
    const colors = useColors();
    const hasImage = !!image_path;
    const hasSvg = !!svg && !!normaliseSvg(svg);
    if (!hasImage && !hasSvg && !description) return null;

    return (
        <View style={styles.figure}>
            {hasImage ? (
                <Image
                    source={{ uri: image_path as string }}
                    style={styles.image}
                    resizeMode="contain"
                />
            ) : hasSvg ? (
                <View style={styles.svgPlate}>
                    <InlineSvg svg={svg as string} color={colors.onSurface} />
                </View>
            ) : null}
            {description ? (
                <Text style={styles.caption}>
                    {label ? `${label}: ` : ''}
                    {description}
                </Text>
            ) : null}
        </View>
    );
};

const styles = StyleSheet.create({
    // A definite width keeps the SVG viewport from collapsing against a
    // content-sized parent; the height comes from aspectRatio or a pinned value.
    svgBox: {
        alignSelf: 'stretch',
    },
});

function createStyles(colors: ColorPalette) {
    return {
        figure: {
            // Definite width: the parent may centre its children, and a content
            // -sized figure cannot resolve a percentage child width.
            width: '100%' as const,
            gap: SPACING[2],
        },
        image: {
            width: '100%' as const,
            height: 180,
            borderRadius: BORDER_RADIUS.lg,
            backgroundColor: colors.figurePlate,
        },
        svgPlate: {
            width: '100%' as const,
            borderRadius: BORDER_RADIUS.lg,
            backgroundColor: colors.figurePlate,
            padding: SPACING[2],
            alignItems: 'center' as const,
            justifyContent: 'center' as const,
        },
        caption: {
            fontFamily: TYPOGRAPHY.fontFamily.medium,
            fontSize: 12,
            color: colors.onSurfaceVariant,
        },
    };
}

export default FigureBlock;
