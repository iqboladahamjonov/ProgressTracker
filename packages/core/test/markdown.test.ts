import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../src';

/** Rendered HTML without the newlines markdown-it puts between block tags. */
const md = (s: string) => renderMarkdown(s).replace(/>\n/g, '>').trim();

describe('markdown: examples from the 1.1 renderer', () => {
  it('renders bold, italic, links, line breaks and lists the same way', () => {
    expect(md('**+45 (take off 2h30 *from* experiments)**')).toBe(
      '<p><strong>+45 (take off 2h30 <em>from</em> experiments)</strong></p>',
    );
    expect(md('[Test Link](http://porganized.com)')).toBe(
      '<p><a href="http://porganized.com" target="_blank" rel="noopener noreferrer">Test Link</a></p>',
    );
    expect(md('a\nb\n\n- x\n- y')).toBe('<p>a<br>b</p><ul><li>x</li><li>y</li></ul>');
    expect(md('1. one\n2. two')).toBe('<ol><li>one</li><li>two</li></ol>');
    expect(md('`a*b*`')).toBe('<p><code>a*b*</code></p>');
  });
  it('does not mangle underscores inside link URLs', () => {
    expect(md('[a](https://x.com/_a_b_)')).toContain('href="https://x.com/_a_b_"');
  });
});

describe('markdown: safety', () => {
  it('shows raw HTML as text', () => {
    const html = md('<script>alert(1)</script>\n\n<b onclick="x()">hi</b> <iframe src="https://e.com"></iframe>');
    expect(html).not.toMatch(/<script|<b |<iframe/i);
    expect(html).toContain('&lt;script&gt;');
  });
  it('rejects javascript:, data: and relative links', () => {
    for (const url of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', ' javascript:alert(1)', 'data:text/html,x', 'vbscript:x', 'foo/bar', '//e.com']) {
      const html = md(`[x](${url}) <${url}>`);
      expect(html, url).not.toMatch(/<a /);
    }
  });
  it('allows mailto and linkifies bare URLs into new-tab links', () => {
    expect(md('[mail](mailto:a@b.co)')).toContain('href="mailto:a@b.co"');
    expect(md('see https://example.com/x')).toBe(
      '<p>see <a href="https://example.com/x" target="_blank" rel="noopener noreferrer">https://example.com/x</a></p>',
    );
  });
  it('never renders images, only their description', () => {
    const html = md('![a cat](https://e.com/cat.png) ![<b>x</b>](x.png)');
    expect(html).not.toMatch(/<img|https:\/\/e\.com|<b>/);
    expect(html).toContain('a cat');
  });
  it('escapes attribute quotes in links', () => {
    expect(md('[x](https://e.com/"onmouseover="alert(1))')).not.toMatch(/"onmouseover=/);
  });
});

describe('markdown: README-style formatting', () => {
  it('renders headings', () => {
    expect(md('# Title\n## Sub\n###### Six')).toBe('<h1>Title</h1><h2>Sub</h2><h6>Six</h6>');
  });
  it('renders nested lists', () => {
    expect(md('- a\n  - b\n- c')).toBe('<ul><li>a\n<ul><li>b</li></ul></li><li>c</li></ul>');
  });
  it('renders task lists as disabled checkboxes', () => {
    const html = md('- [ ] todo\n- [x] done\n- plain [ ] text');
    expect(html).toContain('<li class="task-item"><input type="checkbox" class="task" disabled> todo</li>');
    expect(html).toContain('<li class="task-item"><input type="checkbox" class="task" disabled checked> done</li>');
    expect(html).toContain('<li>plain [ ] text</li>');
  });
  it('renders tables', () => {
    const html = md('| A | B |\n|---|--:|\n| 1 | 2 |');
    expect(html).toMatch(/^<table><thead><tr><th>A<\/th><th style="text-align:right">B<\/th>/);
    expect(html).toContain('<td>1</td>');
  });
  it('renders fenced code without interpreting it', () => {
    expect(renderMarkdown('```js\nconst a = "<b>";\n**x**\n```')).toBe(
      '<pre><code class="language-js">const a = &quot;&lt;b&gt;&quot;;\n**x**\n</code></pre>\n',
    );
  });
  it('renders strikethrough, quotes and rules', () => {
    expect(md('~~gone~~')).toBe('<p><s>gone</s></p>');
    expect(md('> quoted')).toBe('<blockquote><p>quoted</p></blockquote>');
    expect(md('a\n\n---\n\nb')).toBe('<p>a</p><hr><p>b</p>');
  });
});
