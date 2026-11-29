/**
 * Mixed prose + TeX parsing for question stems, options, hints, and solutions.
 *
 * Ported from the question-card reader so the exam session renders the same
 * LaTeX the reviewer saw: JSON-mangled commands are recovered, `\( \)` / `\[ \]`
 * become `$`/`$$`, bare math such as `45=3\times5` is wrapped, and solutions can
 * carry bullet lists, comparison tables and `**bold**` runs.
 */

export type LatexSegment =
    | { type: 'text'; value: string }
    | { type: 'math'; value: string; display: boolean };

/** A run of inline prose/math on a single source line. */
export type MathLine = LatexSegment[];

/** One rendered unit inside a prose block. */
export type MathBlock =
    | { kind: 'para'; lines: MathLine[] }
    | { kind: 'bullets'; items: MathLine[] }
    | { kind: 'table'; header: MathLine[] | null; rows: MathLine[][] };

const TOKEN_RE =
    /(\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\\ce\{[^{}]+\}|\{math:[^}]+\})/g;

/** Command names a model legitimately writes in solution math. */
const LATEX_COMMANDS: ReadonlySet<string> = new Set([
    'frac', 'dfrac', 'tfrac', 'binom', 'choose', 'sqrt', 'root', 'begin', 'end',
    'text', 'textbf', 'textit', 'textrm', 'textsf', 'mathrm', 'mathbf', 'mathit',
    'mathsf', 'mathcal', 'boldsymbol', 'operatorname', 'quad', 'qquad', 'stackrel',
    'hat', 'bar', 'vec', 'dot', 'ddot', 'tilde', 'widehat', 'widetilde', 'overline',
    'underline', 'overbrace', 'underbrace',
    'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta',
    'theta', 'vartheta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'rho',
    'sigma', 'varsigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega',
    'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi',
    'Psi', 'Omega',
    'times', 'div', 'cdot', 'cdots', 'ast', 'star', 'pm', 'mp', 'circ', 'bullet',
    'oplus', 'otimes',
    'leq', 'geq', 'neq', 'nleq', 'ngeq', 'equiv', 'sim', 'simeq', 'cong', 'approx',
    'propto', 'subset', 'subseteq', 'supset', 'supseteq', 'cup', 'cap', 'setminus',
    'in', 'notin', 'mid', 'nmid', 'parallel', 'perp',
    'forall', 'exists', 'land', 'lor', 'wedge', 'vee', 'neg', 'emptyset', 'varnothing',
    'to', 'left', 'right', 'rightarrow', 'Rightarrow', 'leftarrow', 'Leftarrow',
    'leftrightarrow', 'Leftrightarrow', 'longrightarrow', 'mapsto', 'implies', 'iff',
    'uparrow', 'downarrow',
    'sum', 'prod', 'int', 'oint', 'lim', 'log', 'ln', 'exp', 'sin', 'cos', 'tan',
    'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'max', 'min', 'sup', 'inf',
    'deg', 'partial', 'nabla', 'infty',
    'ldots', 'vdots', 'ddots', 'dots', 'langle', 'rangle', 'lbrace', 'rbrace',
    'lceil', 'rceil', 'lfloor', 'rfloor', 'backslash',
    'angle', 'triangle', 'square', 'degree',
]);

/** Single-character JSON escapes that collide with LaTeX commands. */
const ESCAPE_LETTER_BY_CONTROL: Readonly<Record<string, string>> = {
    '\t': 't',
    '\n': 'n',
    '\r': 'r',
    '\f': 'f',
    '\b': 'b',
};

function lettersAfter(text: string, index: number): string {
    return /^[A-Za-z]+/.exec(text.slice(index))?.[0] ?? '';
}

function matchLatexCommand(run: string): string | null {
    if (!run) return null;
    if (LATEX_COMMANDS.has(run)) return run;
    for (let length = run.length - 1; length >= 2; length -= 1) {
        const head = run.slice(0, length);
        if (LATEX_COMMANDS.has(head)) return head;
    }
    return null;
}

function containsLatexCommand(text: string): boolean {
    let at = -1;
    while ((at = text.indexOf('\\', at + 1)) !== -1) {
        if (matchLatexCommand(lettersAfter(text, at + 1))) return true;
    }
    return false;
}

/** Put back backslashes a careless `JSON.parse` turned into control characters. */
function recoverBrokenLatex(text: string): string {
    if (!/[\t\n\r\f\b]/.test(text)) return text;
    let out = '';
    for (let index = 0; index < text.length; index += 1) {
        const ch = text[index]!;
        const letter = ESCAPE_LETTER_BY_CONTROL[ch];
        if (!letter) {
            out += ch;
            continue;
        }
        const run = lettersAfter(text, index + 1);
        if (run && LATEX_COMMANDS.has(letter + run)) {
            out += `\\${letter}${run}`;
            index += run.length;
            continue;
        }
        out += ch;
    }
    return out;
}

/** Turn a double-escaped `\n` back into a real newline without damaging `\nu` etc. */
function restoreLiteralLineBreaks(text: string): string {
    if (!text.includes('\\n') && !text.includes('\\r')) return text;
    let out = '';
    for (let index = 0; index < text.length; index += 1) {
        const ch = text[index]!;
        const next = text[index + 1];
        if (ch === '\\' && (next === 'n' || next === 'r')) {
            if (!matchLatexCommand(lettersAfter(text, index + 1))) {
                out += '\n';
                const crlf = next === 'r' && text[index + 2] === '\\' && text[index + 3] === 'n';
                index += crlf ? 3 : 1;
                continue;
            }
        }
        out += ch;
    }
    return out;
}

/** Index just past the `$...$` region opening at `start`, or -1 when unclosed. */
function closingDollar(text: string, start: number): number {
    const display = text.startsWith('$$', start);
    const delimiter = display ? '$$' : '$';
    let at = start + delimiter.length;
    while (at < text.length) {
        if (text[at] === '\\' && text[at + 1] === '$') {
            at += 2;
            continue;
        }
        if (text.startsWith(delimiter, at)) {
            if (display) return at + 2;
            if (text.startsWith('$$', at)) {
                at += 2;
                continue;
            }
            return at + 1;
        }
        at += 1;
    }
    return -1;
}

/** Rewrite `\( ... \)` / `\[ ... \]` as `$...$` / `$$...$$`. */
function convertToDollarMathDelimiters(text: string): string {
    if (!text.includes('\\')) return text;
    let out = '';
    let index = 0;
    while (index < text.length) {
        const ch = text[index]!;
        if (ch === '$') {
            const end = closingDollar(text, index);
            if (end === -1) {
                out += text.slice(index);
                break;
            }
            out += text.slice(index, end);
            index = end;
            continue;
        }
        if (ch === '\\' && text.startsWith('\\[', index)) {
            const close = text.indexOf('\\]', index + 2);
            if (close !== -1) {
                out += `$$${text.slice(index + 2, close)}$$`;
                index = close + 2;
                continue;
            }
        }
        if (ch === '\\' && text.startsWith('\\(', index)) {
            const close = text.indexOf('\\)', index + 2);
            if (close !== -1) {
                out += `$${text.slice(index + 2, close)}$`;
                index = close + 2;
                continue;
            }
        }
        out += ch;
        index += 1;
    }
    return out;
}

/** Punctuation that never belongs to the end of a bare math run. */
const TRAILING_PUNCTUATION = /[.,;:!?]+$/;

/** Wrap whitespace-separated runs containing a LaTeX command in `$...$`. */
function wrapBareLatex(text: string): string {
    if (!text.includes('\\')) return text;
    return text
        .split(/(\s+)/)
        .map((part) => {
            if (!part || /^\s/.test(part)) return part;
            if (part.includes('$') || !containsLatexCommand(part)) return part;
            const trail = TRAILING_PUNCTUATION.exec(part)?.[0] ?? '';
            const body = trail ? part.slice(0, part.length - trail.length) : part;
            if (!containsLatexCommand(body)) return part;
            return `$${body}$${trail}`;
        })
        .join('');
}

/**
 * Normalise raw solution/stem text before it is split into `$` math runs.
 * Recovers JSON-mangled commands, restores escaped newlines, and converts
 * bracket/paren delimiters to the `$` form the tokenizer understands.
 */
export function normalizeLatexText(value?: string | null): string {
    const text = value ?? '';
    if (!text) return text;
    return convertToDollarMathDelimiters(recoverBrokenLatex(restoreLiteralLineBreaks(text)));
}

function unwrapMath(token: string): LatexSegment {
    if (token.startsWith('$$') && token.endsWith('$$')) {
        return { type: 'math', value: token.slice(2, -2).trim(), display: true };
    }
    if (token.startsWith('\\[') && token.endsWith('\\]')) {
        return { type: 'math', value: token.slice(2, -2).trim(), display: true };
    }
    if (token.startsWith('\\(') && token.endsWith('\\)')) {
        return { type: 'math', value: token.slice(2, -2).trim(), display: false };
    }
    if (token.startsWith('$') && token.endsWith('$')) {
        return { type: 'math', value: token.slice(1, -1).trim(), display: false };
    }
    if (token.startsWith('\\ce{') && token.endsWith('}')) {
        return { type: 'math', value: token, display: false };
    }
    const chip = token.match(/^\{math:([^}]+)\}$/);
    if (chip) {
        return { type: 'math', value: chip[1]!.trim(), display: false };
    }
    return { type: 'text', value: token };
}

function tokenize(text: string): LatexSegment[] {
    if (!text) return [];
    TOKEN_RE.lastIndex = 0;
    const segments: LatexSegment[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = TOKEN_RE.exec(text)) !== null) {
        if (match.index > lastIndex) {
            segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
        }
        segments.push(unwrapMath(match[0]));
        lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
        segments.push({ type: 'text', value: text.slice(lastIndex) });
    }

    return segments;
}

/** Tokenize, then wrap any undelimited LaTeX left in the prose runs. */
function splitInline(text: string): LatexSegment[] {
    return tokenize(text).flatMap((segment) =>
        segment.type === 'text' ? tokenize(wrapBareLatex(segment.value)) : [segment],
    );
}

export function parseLatexSegments(input?: string | null): LatexSegment[] {
    const text = normalizeLatexText(input);
    if (!text) return [];
    const segments = splitInline(text);
    return segments.length ? segments : [{ type: 'text', value: text }];
}

export function containsLatex(input?: string | null): boolean {
    if (!input) return false;
    TOKEN_RE.lastIndex = 0;
    return TOKEN_RE.test(input);
}

/** True when the text needs block-level layout (bullets, tables, bold, newlines). */
export function hasBlockContent(input?: string | null): boolean {
    if (!input) return false;
    const text = normalizeLatexText(input);
    return (
        containsLatex(text) ||
        /\*\*[^*\n]+\*\*/.test(text) ||
        /(^|\n)\s*[-*•]\s+\S/.test(text) ||
        /(^|\n)\s*\|.*\|\s*($|\n)/.test(text) ||
        text.includes('\n')
    );
}

function isTableRow(line: string): boolean {
    const trimmed = line.trim();
    return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2;
}

function isTableSeparator(line: string): boolean {
    return /^\|(\s*:?-{2,}:?\s*\|)+$/.test(line.trim());
}

function isBullet(line: string): boolean {
    return /^\s*[-*•]\s+\S/.test(line);
}

function stripBullet(line: string): string {
    return line.trim().replace(/^[-*•]\s+/, '');
}

function tableCells(row: string): MathLine[] {
    return row
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((cell) => splitInline(cell.trim()));
}

/** Split prose into paragraphs, bullet lists and `| … |` tables. */
export function parseMathBlocks(input?: string | null): MathBlock[] {
    const text = normalizeLatexText(input);
    if (!text) return [];
    const blocks: MathBlock[] = [];
    const lines = text.split('\n');
    let index = 0;

    while (index < lines.length) {
        if (isTableRow(lines[index]!)) {
            const rows: string[] = [];
            while (index < lines.length && isTableRow(lines[index]!)) rows.push(lines[index++]!);
            const hasHeader = rows.length > 1 && isTableSeparator(rows[1]!);
            const parsed = (hasHeader ? rows.filter((_, i) => i !== 1) : rows).map(tableCells);
            blocks.push({
                kind: 'table',
                header: hasHeader ? (parsed.shift() ?? null) : null,
                rows: parsed,
            });
            continue;
        }

        if (isBullet(lines[index]!)) {
            const items: MathLine[] = [];
            while (index < lines.length && isBullet(lines[index]!)) {
                items.push(splitInline(stripBullet(lines[index++]!)));
            }
            blocks.push({ kind: 'bullets', items });
            continue;
        }

        const paragraph: MathLine[] = [];
        while (index < lines.length && !isTableRow(lines[index]!) && !isBullet(lines[index]!)) {
            paragraph.push(splitInline(lines[index++]!));
        }
        blocks.push({ kind: 'para', lines: paragraph });
    }

    return blocks;
}

export function hasTextContent(value?: string | null): boolean {
    return !!value && value.trim().length > 0;
}
