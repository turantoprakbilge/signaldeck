/**
 * Non-mutating, zero-dependency streaming Markdown parser & inline tokenizer.
 * Designed for low-CPU incremental React rendering (memoized completed blocks)
 * and safe rendering (zero HTML injection, strict URL/image allowlists).
 */

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
const ALLOWED_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const ALLOWED_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif|bmp);base64,[a-z0-9+/=\s]+$/i;
const WORD_CHAR_RE = /[\p{L}\p{N}]/u;
const LETTER_RE = /[\p{L}]/u;

export function safeHref(url) {
  const s = String(url || '').trim();
  if (!s || CONTROL_CHAR_RE.test(s)) return null;
  // Reject protocol-relative URLs and whitespace tricks
  if (s.startsWith('//') || /\s/.test(s)) return null;
  try {
    const parsed = new URL(s);
    if (!ALLOWED_LINK_PROTOCOLS.has(parsed.protocol)) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function safeImgSrc(url) {
  const s = String(url || '').trim();
  if (!s || CONTROL_CHAR_RE.test(s)) return null;
  if (/^data:/i.test(s)) {
    return ALLOWED_DATA_IMAGE_RE.test(s) ? s : null;
  }
  if (/^sdmedia:\/\/media\/[a-zA-Z0-9._%-]+$/i.test(s)) {
    return s;
  }
  if (s.startsWith('//') || /\s/.test(s)) return null;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function formatLinkLabel(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'mailto:') {
      const addr = u.pathname || rawUrl.slice(7);
      return addr.length > 48 ? `${addr.slice(0, 45)}…` : addr;
    }
    const out =
      u.hostname.replace(/^www\./i, '') +
      (u.pathname && u.pathname !== '/' ? u.pathname : '');
    return out.length > 48 ? `${out.slice(0, 45)}…` : out;
  } catch {
    const clean = String(rawUrl || '').replace(/^https?:\/\/(www\.)?/i, '');
    return clean.length > 48 ? `${clean.slice(0, 45)}…` : clean;
  }
}

function isWordChar(ch) {
  return Boolean(ch && WORD_CHAR_RE.test(ch));
}

function isSpaceChar(ch) {
  return !ch || /\s/.test(ch);
}

/**
 * Splits a Markdown table row into cells while respecting escaped pipes (`\|`)
 * and pipes inside inline code spans (`` `a | b` ``).
 */
export function splitTableCells(row) {
  let s = String(row || '').trim();
  if (s.startsWith('|')) s = s.slice(1);
  // Strip trailing unescaped pipe
  if (s.endsWith('|')) {
    let backslashes = 0;
    for (let i = s.length - 2; i >= 0 && s[i] === '\\'; i--) backslashes++;
    if (backslashes % 2 === 0) s = s.slice(0, -1);
  }

  const cells = [];
  let cur = '';
  let inCodeTicks = 0;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && inCodeTicks === 0 && i + 1 < s.length) {
      const next = s[i + 1];
      if (next === '|') {
        cur += '|';
        i++;
        continue;
      }
      cur += ch + next;
      i++;
      continue;
    }
    if (ch === '`') {
      let ticks = 1;
      while (i + ticks < s.length && s[i + ticks] === '`') ticks++;
      if (inCodeTicks === 0) inCodeTicks = ticks;
      else if (inCodeTicks === ticks) inCodeTicks = 0;
      cur += '`'.repeat(ticks);
      i += ticks - 1;
      continue;
    }
    if (ch === '|' && inCodeTicks === 0) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

export function isTableSeparatorLine(line) {
  const s = String(line || '').trim();
  if (!s) return false;
  const normalized = s.replace(/^\|/, '').replace(/\|$/, '').trim();
  if (!normalized) return false;
  // Must contain at least one dash and only pipe/dash/colon/space chars
  if (!normalized.includes('-') || !/^[\s|:-]+$/.test(s)) return false;
  const cells = normalized.split('|').map((c) => c.trim());
  if (!cells.length) return false;
  return cells.every((c) => /^:?-{1,}:?$/.test(c));
}

export function isPartialTableSeparatorLine(line) {
  const s = String(line || '').trim();
  if (!s || !/^\|?[\s|:-]+$/.test(s)) return false;
  if (!/[-:]/.test(s)) return false;
  // Ensure at least one pipe or leading pipe so standalone "---" stays HR
  if (!s.includes('|')) return false;
  const stripped = s.replace(/^\|/, '').replace(/\|$/, '');
  const parts = stripped.split('|');
  return parts.every((p, idx) => {
    const t = p.trim();
    if (!t) return idx === parts.length - 1; // Trailing empty cell mid-stream
    return /^:?-{0,}:?$/.test(t);
  });
}

export function getTableAlignments(separatorLine) {
  const s = String(separatorLine || '').trim().replace(/^\|/, '').replace(/\|$/, '');
  return s.split('|').map((c) => {
    const t = c.trim();
    const left = t.startsWith(':');
    const right = t.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return 'left';
  });
}

function isHorizontalRule(trimmed) {
  return /^(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(trimmed);
}

function matchFenceOpen(rawLine) {
  const m = /^[ ]{0,3}(`{3,}|~{3,})([^\r\n]*)$/.exec(rawLine);
  if (!m) return null;
  const fence = m[1];
  const info = m[2].trim();
  // CommonMark: backtick fence info string cannot contain backticks
  if (fence[0] === '`' && info.includes('`')) return null;
  const lang = info.split(/\s+/)[0] || '';
  return { char: fence[0], len: fence.length, lang };
}

function matchFenceClose(rawLine, fenceChar, fenceLen) {
  const re = new RegExp(`^[ ]{0,3}${fenceChar === '`' ? '`' : '~'}{${fenceLen},}[ \\t]*$`);
  return re.test(rawLine);
}

function matchHeading(rawLine) {
  const m = /^[ ]{0,3}(#{1,6})(?:[ \t]+(.*)|[ \t]*)$/.exec(rawLine);
  if (!m) return null;
  const level = m[1].length;
  let text = (m[2] || '').trim();
  // Strip optional closing hashes ("## Title ##")
  text = text.replace(/[ \t]+#+[ \t]*$/, '').trim();
  return { level, text };
}

function getIndentWidth(rawLine) {
  let width = 0;
  for (let i = 0; i < rawLine.length; i++) {
    if (rawLine[i] === ' ') width += 1;
    else if (rawLine[i] === '\t') width += 2;
    else break;
  }
  return width;
}

function matchListMarker(rawLine) {
  const indent = getIndentWidth(rawLine);
  const content = rawLine.trimStart();

  const ulMatch = /^([-*+•])[ \t]+(.*)$/.exec(content);
  if (ulMatch) {
    let text = ulMatch[2];
    const taskMatch = /^\[( |x|X)\](?:[ \t]+(.*)|$)/.exec(text);
    if (taskMatch) {
      return {
        ordered: false,
        indent,
        marker: ulMatch[1],
        isTask: true,
        checked: taskMatch[1].toLowerCase() === 'x',
        text: taskMatch[2] || ''
      };
    }
    return { ordered: false, indent, marker: ulMatch[1], isTask: false, checked: false, text };
  }

  const olMatch = /^(\d{1,9})([.)])[ \t]+(.*)$/.exec(content);
  if (olMatch) {
    return {
      ordered: true,
      start: parseInt(olMatch[1], 10) || 1,
      indent,
      marker: olMatch[2],
      isTask: false,
      checked: false,
      text: olMatch[3]
    };
  }

  return null;
}

function isStandaloneImageLine(trimmed) {
  const m = /^!\[([^\]]*)\]\(([^)\s]+(?:\([^\s()]*\)[^)\s]*)*)(?:\s+"([^"]*)")?\)$/.exec(trimmed);
  if (!m) return null;
  const src = safeImgSrc(m[2]);
  if (!src) return null;
  return { alt: m[1] || '', src, title: m[3] || '' };
}

function parseListTree(lines, startIdx, baseIndent, isStreamingParent) {
  const items = [];
  const firstMarker = matchListMarker(lines[startIdx]);
  const ordered = firstMarker.ordered;
  const start = firstMarker.start || 1;
  let i = startIdx;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      // Peek ahead: if next non-empty line is another list item at same/deeper indent, continue list
      let look = i + 1;
      while (look < lines.length && !lines[look].trim()) look++;
      if (look < lines.length) {
        const nextM = matchListMarker(lines[look]);
        if (nextM && nextM.indent >= baseIndent && (nextM.indent > baseIndent || nextM.ordered === ordered)) {
          i = look;
          continue;
        }
      }
      break;
    }

    const m = matchListMarker(raw);
    if (!m) {
      // Indented continuation line belongs to current item
      const ind = getIndentWidth(raw);
      if (items.length && ind > baseIndent) {
        const cur = items[items.length - 1];
        cur.text = cur.text ? `${cur.text}\n${trimmed}` : trimmed;
        cur.rawLines.push(raw);
        i++;
        continue;
      }
      break;
    }

    if (m.indent < baseIndent) break;

    if (m.indent > baseIndent && items.length > 0) {
      const sub = parseListTree(lines, i, m.indent, isStreamingParent);
      items[items.length - 1].children.push(sub.node);
      items[items.length - 1].rawLines.push(...sub.rawLines);
      i = sub.nextIdx;
      continue;
    }

    if (m.indent === baseIndent && m.ordered !== ordered) {
      break;
    }

    items.push({
      text: m.text,
      isTask: m.isTask,
      checked: m.checked,
      children: [],
      rawLines: [raw]
    });
    i++;
  }

  const rawLines = items.flatMap((it) => it.rawLines);
  return {
    node: {
      ordered,
      start,
      items: items.map(({ text, isTask, checked, children }) => ({ text, isTask, checked, children }))
    },
    rawLines,
    nextIdx: i
  };
}

function isTableStart(lines, idx, isStreaming) {
  const raw = lines[idx];
  const trimmed = raw.trim();
  if (!trimmed.includes('|')) return false;
  if (matchFenceOpen(raw) || matchHeading(raw)) return false;

  const nextLine = idx + 1 < lines.length ? lines[idx + 1] : '';
  const nextTrimmed = nextLine.trim();

  // Case 1: header followed by a valid separator line
  if (nextTrimmed && isTableSeparatorLine(nextTrimmed)) return true;

  // Case 2: while streaming, header followed by partial separator line
  if (isStreaming && nextTrimmed && isPartialTableSeparatorLine(nextTrimmed)) return true;

  // Case 3: starts with `|` and has at least 2 cells (streaming header before sep row arrives, including right after trailing `\n`)
  if (
    isStreaming &&
    trimmed.startsWith('|') &&
    (idx + 1 >= lines.length || (!nextTrimmed && idx + 1 === lines.length - 1)) &&
    splitTableCells(trimmed).length >= 2
  ) {
    return true;
  }

  return false;
}

/**
 * Parses full or streaming Markdown text into top-level memoizable blocks.
 * Never mutates input. Marks only the trailing block `isComplete: false` when streaming.
 */
export function parseMarkdownBlocks(rawText, { isStreaming = false } = {}) {
  const normalized = String(rawText || '').replace(/\r\n?/g, '\n');
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const blocks = [];
  let i = 0;

  const pushBlock = (type, payload, rawLines, complete) => {
    const raw = rawLines.join('\n');
    blocks.push({
      index: blocks.length,
      type,
      raw,
      isComplete: Boolean(complete),
      ...payload
    });
  };

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Fenced code block (``` or ~~~)
    const fence = matchFenceOpen(raw);
    if (fence) {
      const start = i;
      i++;
      const codeLines = [];
      let closed = false;
      while (i < lines.length) {
        if (matchFenceClose(lines[i], fence.char, fence.len)) {
          closed = true;
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      pushBlock(
        'code',
        { lang: fence.lang, code: codeLines.join('\n'), closed },
        lines.slice(start, i),
        closed || !isStreaming
      );
      continue;
    }

    // 2. Horizontal rule (also suppress flicker of trailing "--" when streaming)
    if (isHorizontalRule(trimmed)) {
      pushBlock('hr', {}, [raw], !isStreaming || i < lines.length - 1);
      i++;
      continue;
    }

    // 3. Heading (# .. ######)
    const heading = matchHeading(raw);
    if (heading) {
      // Wait for trailing space/content only if literally streaming lone "#"
      const isBareStreamingHash = isStreaming && i === lines.length - 1 && /^#{1,6}$/.test(trimmed);
      if (!isBareStreamingHash) {
        pushBlock(
          'heading',
          { level: heading.level, text: heading.text },
          [raw],
          !isStreaming || i < lines.length - 1
        );
        i++;
        continue;
      }
    }

    // 4. Blockquote (merge consecutive > lines and parse inner blocks recursively)
    if (/^[ ]{0,3}>/.test(raw)) {
      const start = i;
      const innerLines = [];
      while (i < lines.length) {
        if (/^[ ]{0,3}>/.test(lines[i])) {
          innerLines.push(lines[i].replace(/^[ ]{0,3}>[ ]?/, ''));
          i++;
        } else {
          break;
        }
      }
      const reachedEnd = i >= lines.length;
      const innerBlocks = parseMarkdownBlocks(innerLines.join('\n'), {
        isStreaming: isStreaming && reachedEnd
      });
      pushBlock('blockquote', { blocks: innerBlocks }, lines.slice(start, i), !isStreaming || !reachedEnd);
      continue;
    }

    // 5. Markdown Table
    if (isTableStart(lines, i, isStreaming)) {
      const start = i;
      const headerLine = raw;
      const head = splitTableCells(headerLine);
      i++;

      let alignments = head.map(() => 'left');
      let hasSeparator = false;
      const body = [];

      if (i < lines.length) {
        const sepTrim = lines[i].trim();
        if (isTableSeparatorLine(sepTrim)) {
          hasSeparator = true;
          alignments = getTableAlignments(sepTrim);
          i++;
        } else if (isStreaming && isPartialTableSeparatorLine(sepTrim)) {
          // Half-typed separator row mid-stream — absorb silently without showing bogus row
          i++;
          pushBlock(
            'table',
            { head, alignments, body, hasSeparator: false },
            lines.slice(start, i),
            false
          );
          continue;
        }
      }

      while (i < lines.length) {
        const rowRaw = lines[i];
        const rowTrim = rowRaw.trim();
        if (!rowTrim || !rowTrim.includes('|')) break;
        if (matchFenceOpen(rowRaw) || matchHeading(rowRaw) || /^[ ]{0,3}>/.test(rowRaw)) break;
        if (isTableSeparatorLine(rowTrim)) {
          i++;
          continue;
        }
        if (isStreaming && i === lines.length - 1 && isPartialTableSeparatorLine(rowTrim)) {
          i++;
          break;
        }
        body.push(splitTableCells(rowTrim));
        i++;
      }

      const reachedEnd = i >= lines.length;
      pushBlock(
        'table',
        { head, alignments, body, hasSeparator },
        lines.slice(start, i),
        !isStreaming || !reachedEnd
      );
      continue;
    }

    // 6. Standalone image line
    const img = isStandaloneImageLine(trimmed);
    if (img) {
      pushBlock('image', img, [raw], !isStreaming || i < lines.length - 1);
      i++;
      continue;
    }

    // 7. Unordered / Ordered / Task Lists (with nesting)
    const listMarker = matchListMarker(raw);
    if (listMarker) {
      const parsedList = parseListTree(lines, i, listMarker.indent, isStreaming);
      const reachedEnd = parsedList.nextIdx >= lines.length;
      pushBlock(
        'list',
        parsedList.node,
        parsedList.rawLines,
        !isStreaming || !reachedEnd
      );
      i = parsedList.nextIdx;
      continue;
    }

    // 8. Paragraph (merge contiguous plain prose lines until a block boundary)
    const start = i;
    const pLines = [raw];
    i++;
    while (i < lines.length) {
      const nextRaw = lines[i];
      const nextTrim = nextRaw.trim();
      if (!nextTrim) break;
      if (matchFenceOpen(nextRaw)) break;
      if (isHorizontalRule(nextTrim)) break;
      if (matchHeading(nextRaw)) break;
      if (/^[ ]{0,3}>/.test(nextRaw)) break;
      if (isTableStart(lines, i, isStreaming)) break;
      if (isStandaloneImageLine(nextTrim)) break;
      if (matchListMarker(nextRaw)) break;
      // Avoid merging a table header line when its separator line is about to follow
      if (nextTrim.includes('|') && i + 1 < lines.length) {
        const peek = lines[i + 1].trim();
        if (isTableSeparatorLine(peek) || (isStreaming && isPartialTableSeparatorLine(peek))) break;
      }
      pLines.push(nextRaw);
      i++;
    }
    const reachedEnd = i >= lines.length;
    pushBlock(
      'paragraph',
      { text: pLines.join('\n') },
      lines.slice(start, i),
      !isStreaming || !reachedEnd
    );
  }

  return blocks;
}

/**
 * Helper to scan balanced parentheses for Markdown link/image destinations.
 * Returns { url, endIndex, closed }.
 */
function scanDestination(src, openParenIdx) {
  let depth = 0;
  let i = openParenIdx + 1;
  // Optional angle-bracketed URL: (<https://...>)
  if (src[i] === '<') {
    const closeAngle = src.indexOf('>', i + 1);
    if (closeAngle !== -1) {
      const closeParen = src.indexOf(')', closeAngle + 1);
      if (closeParen !== -1) {
        return { url: src.slice(i + 1, closeAngle).trim(), endIndex: closeParen, closed: true };
      }
    }
    return { url: src.slice(i + 1).trim(), endIndex: src.length - 1, closed: false };
  }

  let urlEnd = -1;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\' && i + 1 < src.length) {
      i++;
      continue;
    }
    if (ch === '(') {
      depth++;
      continue;
    }
    if (ch === ')') {
      if (depth === 0) {
        const rawDest = src.slice(openParenIdx + 1, urlEnd === -1 ? i : urlEnd).trim();
        return { url: rawDest, endIndex: i, closed: true };
      }
      depth--;
      continue;
    }
    if ((ch === ' ' || ch === '\t') && depth === 0 && urlEnd === -1) {
      urlEnd = i;
      continue;
    }
    if (ch === '\n' && depth === 0) {
      return { url: src.slice(openParenIdx + 1, i).trim(), endIndex: i - 1, closed: false };
    }
  }
  const rawDest = src.slice(openParenIdx + 1, urlEnd === -1 ? src.length : urlEnd).trim();
  return { url: rawDest, endIndex: src.length - 1, closed: false };
}

/**
 * Finds matching `]` for `[` at `openIdx`, skipping backticks and escaped chars.
 */
function findMatchingBracket(src, openIdx) {
  let depth = 0;
  let inCodeTicks = 0;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\' && inCodeTicks === 0 && i + 1 < src.length) {
      i++;
      continue;
    }
    if (ch === '`') {
      let ticks = 1;
      while (i + ticks < src.length && src[i + ticks] === '`') ticks++;
      if (inCodeTicks === 0) inCodeTicks = ticks;
      else if (inCodeTicks === ticks) inCodeTicks = 0;
      i += ticks - 1;
      continue;
    }
    if (inCodeTicks > 0) continue;
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return i;
    } else if (ch === '\n') {
      return -1;
    }
  }
  return -1;
}

/**
 * Finds closing delimiter index for emphasis/strikethrough (`***`, `**`, `*`, `___`, `__`, `_`, `~~`),
 * skipping inline code spans, escaped characters, and enforcing word-boundary rules for `_`.
 */
function findClosingDelimiter(src, startIdx, delim) {
  const dLen = delim.length;
  const dChar = delim[0];
  let inCodeTicks = 0;

  for (let i = startIdx; i <= src.length - dLen; i++) {
    const ch = src[i];
    if (ch === '\\' && inCodeTicks === 0 && i + 1 < src.length) {
      i++;
      continue;
    }
    if (ch === '`') {
      let ticks = 1;
      while (i + ticks < src.length && src[i + ticks] === '`') ticks++;
      if (inCodeTicks === 0) inCodeTicks = ticks;
      else if (inCodeTicks === ticks) inCodeTicks = 0;
      i += ticks - 1;
      continue;
    }
    if (inCodeTicks > 0) continue;
    if (ch !== dChar) continue;

    // Exact run match check
    let runLen = 1;
    while (i + runLen < src.length && src[i + runLen] === dChar) runLen++;
    if (runLen < dLen) {
      i += runLen - 1;
      continue;
    }

    // For single `*`/`_`, skip exact double runs when searching for closing single
    // unless inside triple delimiter (`***`)
    const matchPos = dLen === 1 && runLen === 2 ? -1 : i + runLen - dLen;
    if (matchPos === -1) {
      i += runLen - 1;
      continue;
    }

    const prevCh = src[matchPos - 1];
    const nextCh = src[matchPos + dLen];

    // Closing delimiter cannot follow whitespace
    if (isSpaceChar(prevCh)) {
      i += runLen - 1;
      continue;
    }
    // Underscore cannot close inside a word (preserves snake_case!)
    if (dChar === '_' && isWordChar(nextCh)) {
      i += runLen - 1;
      continue;
    }

    // Ensure non-empty inner content
    if (matchPos > startIdx) {
      return matchPos;
    }
    i += runLen - 1;
  }

  return -1;
}

function hasInternalWordUnderscore(slice) {
  for (let i = 1; i < slice.length - 1; i++) {
    if (slice[i] === '_' && isWordChar(slice[i - 1]) && isWordChar(slice[i + 1])) {
      return true;
    }
  }
  return false;
}

function pushText(tokens, text) {
  if (!text) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === 'text') {
    last.value += text;
  } else {
    tokens.push({ type: 'text', value: text });
  }
}

/**
 * Pure inline tokenizer producing safe AST tokens without mutating the source string.
 * Gracefully stabilizes unclosed streaming constructs while preserving snake_case,
 * prices ($100, $2.50/1M), arithmetic (2 * 3), and Unicode letters (DE/TR).
 */
export function tokenizeInline(text, { isStreaming = false } = {}) {
  const src = String(text || '');
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];

    // 1. Backslash escape
    if (ch === '\\' && i + 1 < src.length && /[\\`*_{}[\]()#+\-.!~|>$]/.test(src[i + 1])) {
      pushText(tokens, src[i + 1]);
      i += 2;
      continue;
    }

    // 2. Inline code span (`...` or ``...``)
    if (ch === '`') {
      let tickLen = 1;
      while (i + tickLen < src.length && src[i + tickLen] === '`') tickLen++;
      const delim = '`'.repeat(tickLen);
      let closeIdx = -1;
      let search = i + tickLen;
      while (search < src.length) {
        const found = src.indexOf(delim, search);
        if (found === -1) break;
        const after = src[found + tickLen];
        const before = src[found - 1];
        if (after !== '`' && before !== '`') {
          closeIdx = found;
          break;
        }
        search = found + 1;
      }

      if (closeIdx !== -1) {
        let val = src.slice(i + tickLen, closeIdx);
        if (val.length >= 2 && val.startsWith(' ') && val.endsWith(' ') && /[^ ]/.test(val)) {
          val = val.slice(1, -1);
        }
        tokens.push({ type: 'code', value: val });
        i = closeIdx + tickLen;
        continue;
      }

      if (isStreaming) {
        const rest = src.slice(i + tickLen);
        if (rest) {
          tokens.push({ type: 'code', value: rest, unclosed: true });
        }
        // Dangling bare backtick at EOF is quietly hidden during streaming
        break;
      }

      pushText(tokens, delim);
      i += tickLen;
      continue;
    }

    // 3. Inline image ![alt](src)
    if (ch === '!' && src[i + 1] === '[') {
      const closeBracket = findMatchingBracket(src, i + 1);
      if (closeBracket !== -1 && src[closeBracket + 1] === '(') {
        const alt = src.slice(i + 2, closeBracket);
        const dest = scanDestination(src, closeBracket + 1);
        if (dest.closed) {
          const imgSrc = safeImgSrc(dest.url);
          if (imgSrc) {
            tokens.push({ type: 'image', alt, src: imgSrc });
          } else {
            pushText(tokens, alt || '[image]');
          }
          i = dest.endIndex + 1;
          continue;
        }
        if (isStreaming) {
          tokens.push({ type: 'image-pending', alt: alt || 'Image' });
          i = dest.endIndex + 1;
          continue;
        }
      } else if (isStreaming && closeBracket === -1 && src.length - i <= 80 && !src.slice(i).includes('\n')) {
        tokens.push({ type: 'image-pending', alt: src.slice(i + 2) || 'Image' });
        break;
      }
      pushText(tokens, '!');
      i++;
      continue;
    }

    // 4. Inline link [label](url) & streaming partial link stabilization
    if (ch === '[') {
      const prevCh = src[i - 1];
      const closeBracket = findMatchingBracket(src, i);
      if (closeBracket !== -1) {
        const label = src.slice(i + 1, closeBracket);
        if (src[closeBracket + 1] === '(') {
          const dest = scanDestination(src, closeBracket + 1);
          if (dest.closed) {
            const href = safeHref(dest.url);
            const children = tokenizeInline(label, { isStreaming: false });
            if (href) {
              tokens.push({ type: 'link', href, children });
            } else {
              // Unsafe scheme (e.g. javascript:, data:, vbscript:) — render plain label ONLY
              tokens.push(...children);
            }
            i = dest.endIndex + 1;
            continue;
          }
          if (isStreaming) {
            // Partial link like `[OpenAI](https://op` -> render label cleanly with subtle pending style
            tokens.push({ type: 'link-pending', children: tokenizeInline(label, { isStreaming: false }) });
            i = dest.endIndex + 1;
            continue;
          }
        }
      } else if (
        isStreaming &&
        !isWordChar(prevCh) &&
        !src.slice(i + 1).includes('\n') &&
        src.length - i <= 80
      ) {
        const partialLabel = src.slice(i + 1);
        // Only stabilize if it looks like a link label (starts with a letter, not `[1` or `[0`)
        if (partialLabel && LETTER_RE.test(partialLabel[0])) {
          tokens.push({ type: 'link-pending', children: tokenizeInline(partialLabel, { isStreaming: false }) });
          break;
        }
      }
      pushText(tokens, '[');
      i++;
      continue;
    }

    // 5. Bare autolinks (https://, http://, mailto:)
    if (
      (ch === 'h' || ch === 'H' || ch === 'm' || ch === 'M') &&
      !isWordChar(src[i - 1])
    ) {
      const urlMatch = /^(?:https?:\/\/[^\s<>")]+|mailto:[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i.exec(
        src.slice(i)
      );
      if (urlMatch) {
        const rawUrl = urlMatch[0];
        const cleaned = rawUrl.replace(/[.,;:!?)]+$/, '');
        const trailing = rawUrl.slice(cleaned.length);
        const href = safeHref(cleaned);
        if (href) {
          tokens.push({ type: 'autolink', href, label: formatLinkLabel(cleaned) });
          pushText(tokens, trailing);
          i += rawUrl.length;
          continue;
        }
      }
    }

    // 6. Emphasis & Strikethrough (`***`, `**`, `*`, `___`, `__`, `_`, `~~`)
    if (ch === '*' || ch === '_' || ch === '~') {
      const prevCh = src[i - 1];
      let runLen = 1;
      while (i + runLen < src.length && src[i + runLen] === ch) runLen++;

      // Tilde only handles `~~` strikethrough
      if (ch === '~') {
        if (runLen >= 2) {
          const delim = '~~';
          const afterOpen = src[i + 2];
          if (isStreaming && afterOpen === undefined) {
            break; // hide bare trailing `~~`
          }
          if (!isSpaceChar(afterOpen)) {
            const closeIdx = findClosingDelimiter(src, i + 2, delim);
            if (closeIdx !== -1) {
              tokens.push({
                type: 'del',
                children: tokenizeInline(src.slice(i + 2, closeIdx), { isStreaming })
              });
              i = closeIdx + 2;
              continue;
            }
            if (isStreaming && src.slice(i + 2).trim()) {
              tokens.push({
                type: 'del',
                unclosed: true,
                children: tokenizeInline(src.slice(i + 2), { isStreaming: true })
              });
              break;
            }
          }
        }
        pushText(tokens, ch.repeat(runLen));
        i += runLen;
        continue;
      }

      // `*` and `_`
      const isUnderscore = ch === '_';
      // Underscore never opens inside a word (protects snake_case like foo_bar_baz)
      if (isUnderscore && isWordChar(prevCh)) {
        pushText(tokens, ch.repeat(runLen));
        i += runLen;
        continue;
      }

      // Determine delimiter priority: 3+ -> bold+italic, 2 -> bold, 1 -> italic
      const tryLen = runLen >= 3 ? 3 : runLen === 2 ? 2 : 1;
      const delim = ch.repeat(tryLen);
      const afterOpen = src[i + tryLen];

      // Hide bare trailing delimiter at exact EOF while streaming
      if (isStreaming && afterOpen === undefined) {
        break;
      }

      // Cannot open if followed by whitespace (protects `2 * 3 * 4` and `* item`)
      if (isSpaceChar(afterOpen)) {
        pushText(tokens, ch.repeat(runLen));
        i += runLen;
        continue;
      }

      const closeIdx = findClosingDelimiter(src, i + tryLen, delim);
      if (closeIdx !== -1) {
        const inner = src.slice(i + tryLen, closeIdx);
        const type = tryLen === 3 ? 'strong-em' : tryLen === 2 ? 'strong' : 'em';
        tokens.push({ type, children: tokenizeInline(inner, { isStreaming }) });
        i = closeIdx + tryLen;
        continue;
      }

      // If `runLen === 3` didn't find `***`, try matching `**` then `*`
      if (tryLen === 3) {
        const close2 = findClosingDelimiter(src, i + 2, ch.repeat(2));
        if (close2 !== -1) {
          tokens.push({
            type: 'strong',
            children: tokenizeInline(src.slice(i + 2, close2), { isStreaming })
          });
          i = close2 + 2;
          continue;
        }
      }

      if (isStreaming) {
        const rest = src.slice(i + tryLen);
        // Protect unclosed `_private_var` / `__init` identifiers from flashing italic
        const looksLikeIdent =
          isUnderscore &&
          rest &&
          !rest.includes(' ') &&
          (hasInternalWordUnderscore(rest) || (tryLen === 1 && !rest.trim()));
        if (!looksLikeIdent) {
          if (!rest) {
            // Bare trailing `*`, `**`, `***`, `_`, `__` at EOF — hide until next token
            break;
          }
          // Make sure we're not eating an arithmetic trailing like `2 * 3` (already blocked by isSpaceChar(afterOpen))
          // and guard single `_` only when it starts at word boundary
          const type = tryLen === 3 ? 'strong-em' : tryLen === 2 ? 'strong' : 'em';
          tokens.push({
            type,
            unclosed: true,
            children: tokenizeInline(rest, { isStreaming: true })
          });
          break;
        }
      }

      pushText(tokens, ch.repeat(runLen));
      i += runLen;
      continue;
    }

    // 7. Plain text fast-scan up to next special character
    let end = i + 1;
    while (end < src.length) {
      const nc = src[end];
      if (
        nc === '\\' ||
        nc === '`' ||
        nc === '!' ||
        nc === '[' ||
        nc === '*' ||
        nc === '_' ||
        nc === '~' ||
        nc === 'h' ||
        nc === 'H' ||
        nc === 'm' ||
        nc === 'M'
      ) {
        break;
      }
      end++;
    }
    pushText(tokens, src.slice(i, end));
    i = end;
  }

  return tokens;
}
