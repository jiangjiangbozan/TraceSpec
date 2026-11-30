/** 最小 Markdown 解析器单测。 */
import { parseInline, parseMarkdown } from './markdown';

describe('markdown parser', () => {
  it('解析标题、列表与代码块', () => {
    const blocks = parseMarkdown('# 标题\n\n- 甲\n- 乙\n\n```\ncode\n```');
    expect(blocks.map((block) => block.kind)).toEqual(['heading', 'list', 'code']);
    const list = blocks[1];
    expect(list?.kind === 'list' && list.items.length).toBe(2);
  });

  it('行内代码与粗体解析为片段，不产生 HTML', () => {
    const segments = parseInline('用 `git` 做**分析**');
    expect(segments.some((segment) => segment.code && segment.text === 'git')).toBeTrue();
    expect(segments.some((segment) => segment.bold && segment.text === '分析')).toBeTrue();
    expect(segments.every((segment) => !segment.text.includes('<'))).toBeTrue();
  });

  it('脚本标签作为纯文本保留，不执行', () => {
    const blocks = parseMarkdown('<script>alert(1)</script>');
    const paragraph = blocks[0];
    expect(paragraph?.kind === 'paragraph' && paragraph.segments[0]?.text).toBe('<script>alert(1)</script>');
  });
});
