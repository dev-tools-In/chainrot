'use strict';

const blank = (text) => text.replace(/[^\r\n]/g, ' ');

// After these words a slash starts a regex, not a division.
const BEFORE_REGEX = /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw|new|else|do|await|yield)\s*$/;
const MAX_REGEX = 1000;

/** Replace JS comments with spaces, and HTML comments if `html` is set. Offsets and line numbers stay the same. */
function blankJsComments(text, html = false) {
  let out = '';
  let i = 0;
  // Each entry is a template literal's `${` that is still open, with its brace depth.
  const templates = [];
  let inTemplate = false;
  let last = '';
  // What has no end from here on, so a long file is not searched again and again.
  const unclosed = { '/*': false, '<!--': false };
  const quoteOpenUntil = { '"': 0, "'": 0 };
  /** Offset after the comment, or -1. Without an end it is no comment: `image/*` in JSX text, for example. */
  const commentEnd = (open, close) => {
    if (unclosed[open]) return -1;
    const end = text.indexOf(close, i + open.length);
    unclosed[open] = end < 0;
    return end < 0 ? -1 : end + close.length;
  };

  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];

    if (inTemplate) {
      if (c === '\\') { out += text.slice(i, i + 2); i += 2; continue; }
      if (c === '`') inTemplate = false;
      if (c === '$' && next === '{') { templates.push(0); inTemplate = false; out += '${'; i += 2; last = '{'; continue; }
      out += c; i++; last = c;
      continue;
    }

    // `https://` in JSX text is not a comment.
    if (c === '/' && next === '/' && text[i - 1] !== ':') {
      let end = text.indexOf('\n', i);
      if (end < 0) end = text.length;
      out += blank(text.slice(i, end)); i = end;
      continue;
    }
    const open = c === '/' && next === '*' ? '/*' : html && c === '<' && text.startsWith('<!--', i) ? '<!--' : '';
    if (open) {
      const end = commentEnd(open, open === '/*' ? '*/' : '-->');
      if (end > 0) { out += blank(text.slice(i, end)); i = end; continue; }
    }
    if ((c === '"' || c === "'") && i >= quoteOpenUntil[c]) {
      const m = (c === '"' ? /"(?:\\[\s\S]|[^"\\\r\n])*"/y : /'(?:\\[\s\S]|[^'\\\r\n])*'/y);
      m.lastIndex = i;
      const hit = m.exec(text);
      // No closing quote on the line: an apostrophe in JSX text.
      const s = hit ? hit[0] : c;
      if (!hit) {
        const end = text.indexOf('\n', i);
        quoteOpenUntil[c] = end < 0 ? text.length : end;
      }
      out += s; i += s.length; last = c;
      continue;
    }
    if (c === '/' && (/[(,=:[!&|?{};+\-*%~^<>]|^$/.test(last) || BEFORE_REGEX.test(text.slice(Math.max(0, i - 20), i)))) {
      const m = /^\/(?:\\.|\[(?:\\.|[^\]\\\r\n])*\]|[^/\\[\r\n])+\/[a-z]*/;
      const hit = m.exec(text.slice(i, i + MAX_REGEX));
      if (hit) { out += hit[0]; i += hit[0].length; last = '/'; continue; }
    }
    if (c === '`') inTemplate = true;
    else if (templates.length && c === '{') templates[templates.length - 1]++;
    else if (templates.length && c === '}') {
      if (templates[templates.length - 1] === 0) { templates.pop(); inTemplate = true; }
      else templates[templates.length - 1]--;
    }
    out += c; i++;
    if (!/\s/.test(c)) last = c;
  }
  return out;
}

/** Replace `#` comments (YAML, TOML, env templates) with spaces. */
function blankHashComments(text) {
  return text.split('\n').map((line) => {
    let quote = '';
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quote) {
        if (c === '\\' && quote === '"') i++;
        else if (c === quote) quote = '';
      } else if ((c === '"' || c === "'") && !/\w/.test(line[i - 1] || '')) quote = c;
      else if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i) + blank(line.slice(i));
    }
    return line;
  }).join('\n');
}

module.exports = { blankJsComments, blankHashComments };
