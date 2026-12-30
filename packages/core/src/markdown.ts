/**
 * Safe Markdown for bar notes, README-style (CommonMark plus tables, strikethrough, linkified URLs
 * and task lists), rendered with markdown-it.
 *
 * Safety: `html: false` means raw HTML in a note is always shown as text; links must be http(s) or
 * mailto and open in a new tab; images are rendered as their alt text so a note never loads
 * anything. The only HTML this module adds itself is the disabled task-list checkbox.
 */
import MarkdownIt from 'markdown-it';
import type StateCore from 'markdown-it/lib/rules_core/state_core.mjs';

const SAFE_LINK = /^(https?:|mailto:)/i;

let md: MarkdownIt | null = null;

/** `[ ] ` / `[x] ` at the start of a list item's first paragraph becomes a disabled checkbox. */
function taskLists(state: StateCore): void {
  const tokens = state.tokens;
  for (let i = 2; i < tokens.length; i++) {
    const inline = tokens[i]!;
    if (inline.type !== 'inline' || tokens[i - 1]!.type !== 'paragraph_open' || tokens[i - 2]!.type !== 'list_item_open') continue;
    const first = inline.children?.[0];
    const m = first?.type === 'text' ? /^\[([ xX])\][ \t]+/.exec(first.content) : null;
    if (!first || !m) continue;
    first.content = first.content.slice(m[0].length);
    const box = new state.Token('html_inline', '', 0);
    box.content = `<input type="checkbox" class="task" disabled${m[1] === ' ' ? '' : ' checked'}> `;
    inline.children!.unshift(box);
    tokens[i - 2]!.attrJoin('class', 'task-item');
  }
}

function instance(): MarkdownIt {
  if (md) return md;
  const m = new MarkdownIt({ html: false, linkify: true, typographer: false, breaks: true });
  m.validateLink = (url) => SAFE_LINK.test(url.trim());
  m.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
    tokens[idx]!.attrSet('target', '_blank');
    tokens[idx]!.attrSet('rel', 'noopener noreferrer');
    return self.renderToken(tokens, idx, options);
  };
  // Never emit <img>: show the image's description instead.
  m.renderer.rules.image = (tokens, idx, options, env, self) =>
    m.utils.escapeHtml(self.renderInlineAsText(tokens[idx]!.children ?? [], options, env));
  m.core.ruler.after('inline', 'task-lists', taskLists);
  md = m;
  return m;
}

export function renderMarkdown(source: string): string {
  return instance().render(source);
}
