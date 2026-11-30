/**
 * 最小 Markdown 结构与行内解析。
 *
 * 需求：把 AGENTS.md 渲染成结构化数据交给 Angular 模板，
 * 不使用 innerHTML，杜绝执行文件中的脚本；只覆盖标题、列表、代码块、
 * 行内代码与粗体这些规范文件常用语法。
 */

/** 行内片段，模板只输出 text 或 code/bold，不生成 HTML。 */
export interface InlineSegment {
  readonly bold: boolean;
  readonly code: boolean;
  readonly text: string;
}

/** 块级节点。 */
export type MarkdownBlock =
  | { readonly kind: 'heading'; readonly level: number; readonly segments: readonly InlineSegment[] }
  | { readonly kind: 'code'; readonly text: string }
  | { readonly kind: 'list'; readonly items: readonly (readonly InlineSegment[])[] }
  | { readonly kind: 'paragraph'; readonly segments: readonly InlineSegment[] };

/** 解析 Markdown 为块序列。 */
export function parseMarkdown(source: string): readonly MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const lines = source.split(/\r?\n/);
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? '';
    if (line.trim() === '') {
      index += 1;
      continue;
    }
    if (line.startsWith('```')) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? '').startsWith('```')) {
        code.push(lines[index] ?? '');
        index += 1;
      }
      index += 1;
      blocks.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading !== null) {
      blocks.push({
        kind: 'heading',
        level: (heading[1] ?? '#').length,
        segments: parseInline(heading[2] ?? ''),
      });
      index += 1;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: (readonly InlineSegment[])[] = [];
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index] ?? '')) {
        items.push(parseInline((lines[index] ?? '').replace(/^\s*[-*]\s+/, '')));
        index += 1;
      }
      blocks.push({ kind: 'list', items });
      continue;
    }
    const paragraph: string[] = [];
    while (
      index < lines.length &&
      (lines[index] ?? '').trim() !== '' &&
      !(lines[index] ?? '').startsWith('```') &&
      /^(#{1,6})\s+/.test(lines[index] ?? '') === false &&
      /^\s*[-*]\s+/.test(lines[index] ?? '') === false
    ) {
      paragraph.push(lines[index] ?? '');
      index += 1;
    }
    blocks.push({ kind: 'paragraph', segments: parseInline(paragraph.join(' ')) });
  }
  return blocks;
}

/** 解析行内代码与粗体；其余作为纯文本。 */
export function parseInline(text: string): readonly InlineSegment[] {
  const segments: InlineSegment[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      segments.push({ bold: false, code: false, text: text.slice(cursor, start) });
    }
    const token = match[0] ?? '';
    if (token.startsWith('`')) {
      segments.push({ bold: false, code: true, text: token.slice(1, -1) });
    } else {
      segments.push({ bold: true, code: false, text: token.slice(2, -2) });
    }
    cursor = start + token.length;
  }
  if (cursor < text.length) {
    segments.push({ bold: false, code: false, text: text.slice(cursor) });
  }
  return segments;
}
