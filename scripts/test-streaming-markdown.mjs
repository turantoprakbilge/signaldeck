import assert from 'node:assert/strict';
import {
  parseMarkdownBlocks,
  tokenizeInline,
  safeHref,
  safeImgSrc,
  splitTableCells,
  isTableSeparatorLine,
  isPartialTableSeparatorLine
} from '../src/lib/streamingMarkdown.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

function collectText(tokens) {
  let out = '';
  for (const t of tokens) {
    if (t.type === 'text' || t.type === 'code') out += t.value;
    else if (t.type === 'autolink') out += t.label;
    else if (t.type === 'image' || t.type === 'image-pending') out += t.alt || '';
    else if (t.children) out += collectText(t.children);
  }
  return out;
}

function hasTokenType(tokens, target) {
  for (const t of tokens) {
    if (t.type === target) return true;
    if (t.children && hasTokenType(t.children, target)) return true;
  }
  return false;
}

function assertNoCrashEveryPrefix(label, md) {
  for (let i = 1; i <= md.length; i++) {
    const prefix = md.slice(0, i);
    const blocks = parseMarkdownBlocks(prefix, { isStreaming: true });
    assert.ok(Array.isArray(blocks), `${label} prefix ${i}: blocks must be array`);
    for (const b of blocks) {
      if (b.text) tokenizeInline(b.text, { isStreaming: !b.isComplete });
      if (b.head) b.head.forEach((h) => tokenizeInline(h, { isStreaming: !b.isComplete }));
      if (b.body) b.body.forEach((r) => r.forEach((c) => tokenizeInline(c, { isStreaming: !b.isComplete })));
    }
  }
  // Completed parse
  const finalBlocks = parseMarkdownBlocks(md, { isStreaming: false });
  assert.ok(finalBlocks.length > 0, `${label}: final blocks should not be empty`);
  assert.ok(finalBlocks.every((b) => b.isComplete), `${label}: all final blocks must be complete`);
}

// 1. URL & Image security allowlists
test('safeHref allowlist & XSS rejection', () => {
  assert.equal(safeHref('https://example.com/path?a=1'), 'https://example.com/path?a=1');
  assert.equal(safeHref('http://example.org'), 'http://example.org/');
  assert.equal(safeHref('mailto:ops@signaldeck.app'), 'mailto:ops@signaldeck.app');
  assert.equal(safeHref('javascript:alert(1)'), null);
  assert.equal(safeHref('JaVaScRiPt:alert(1)'), null);
  assert.equal(safeHref('java\tscript:alert(1)'), null);
  assert.equal(safeHref('vbscript:msgbox(1)'), null);
  assert.equal(safeHref('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(safeHref('file:///C:/Windows/System32/cmd.exe'), null);
  assert.equal(safeHref('//evil.example/xss'), null);
  assert.equal(safeHref(''), null);
});

test('safeImgSrc allowlist & SVG data URI rejection', () => {
  assert.equal(safeImgSrc('https://cdn.example.com/a.png'), 'https://cdn.example.com/a.png');
  assert.equal(safeImgSrc('sdmedia://media/abc-123.png'), 'sdmedia://media/abc-123.png');
  assert.ok(safeImgSrc('data:image/png;base64,iVBORw0KGgo='));
  assert.equal(safeImgSrc('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(safeImgSrc('javascript:alert(1)'), null);
  assert.equal(safeImgSrc('file:///C:/secret.png'), null);
  assert.equal(safeImgSrc('//evil.example/x.png'), null);
});

// 2. Inline stabilization during streaming
test('unclosed bold, italic, bold+italic, strikethrough, inline code stabilize live', () => {
  const b = tokenizeInline('Hello **world', { isStreaming: true });
  assert.equal(b[1].type, 'strong');
  assert.equal(collectText(b[1].children), 'world');

  const bareB = tokenizeInline('Hello **', { isStreaming: true });
  assert.equal(collectText(bareB), 'Hello ');

  const it = tokenizeInline('Speed *fast', { isStreaming: true });
  assert.equal(it[1].type, 'em');
  assert.equal(collectText(it[1].children), 'fast');

  const bi = tokenizeInline('Alert ***critical', { isStreaming: true });
  assert.equal(bi[1].type, 'strong-em');
  assert.equal(collectText(bi[1].children), 'critical');

  const del = tokenizeInline('Was ~~$10.00', { isStreaming: true });
  assert.equal(del[1].type, 'del');
  assert.equal(collectText(del[1].children), '$10.00');

  const code = tokenizeInline('Run `npm run bu', { isStreaming: true });
  assert.equal(code[1].type, 'code');
  assert.equal(code[1].value, 'npm run bu');

  const bareCode = tokenizeInline('Run `', { isStreaming: true });
  assert.equal(collectText(bareCode), 'Run ');

  // Final (non-streaming) mode leaves unmatched delimiters literal
  const finalLit = tokenizeInline('Unclosed **text', { isStreaming: false });
  assert.equal(collectText(finalLit), 'Unclosed **text');
});

test('nested emphasis renders correctly', () => {
  const t1 = tokenizeInline('**bold *italic***', { isStreaming: false });
  assert.equal(t1[0].type, 'strong');
  assert.equal(t1[0].children[1].type, 'em');
  assert.equal(collectText(t1), 'bold italic');

  const t2 = tokenizeInline('*italic **bold***', { isStreaming: false });
  assert.equal(t2[0].type, 'em');
  assert.equal(t2[0].children[1].type, 'strong');
  assert.equal(collectText(t2), 'italic bold');
});

test('preserves snake_case, prices, math, citations, and identifiers', () => {
  const snake = tokenizeInline('Use my_func_name and API_KEY_V2 here', { isStreaming: true });
  assert.equal(hasTokenType(snake, 'em'), false);
  assert.equal(hasTokenType(snake, 'strong'), false);
  assert.equal(collectText(snake), 'Use my_func_name and API_KEY_V2 here');

  const priv = tokenizeInline('_private_field', { isStreaming: true });
  assert.equal(hasTokenType(priv, 'em'), false);
  assert.equal(collectText(priv), '_private_field');

  const prices = tokenizeInline('Input $2.50/1M, output $10.00/1M, total $100 or $0.15/$0.60.', { isStreaming: true });
  assert.equal(collectText(prices), 'Input $2.50/1M, output $10.00/1M, total $100 or $0.15/$0.60.');

  const math = tokenizeInline('Compute 2 * 3 * 4 = 24 and 10 * 5', { isStreaming: true });
  assert.equal(hasTokenType(math, 'em'), false);
  assert.equal(collectText(math), 'Compute 2 * 3 * 4 = 24 and 10 * 5');

  const cites = tokenizeInline('See ref [1] and arr[0] and [OK]', { isStreaming: true });
  assert.equal(hasTokenType(cites, 'link-pending'), false);
  assert.equal(collectText(cites), 'See ref [1] and arr[0] and [OK]');
});

test('partial links & complete links including Wikipedia parens and mailto', () => {
  const p1 = tokenizeInline('Read [OpenAI Docs](https://platf', { isStreaming: true });
  assert.equal(p1[1].type, 'link-pending');
  assert.equal(collectText(p1[1].children), 'OpenAI Docs');
  assert.ok(!collectText(p1).includes('platf'));

  const p2 = tokenizeInline('Read [OpenAI Docs](', { isStreaming: true });
  assert.equal(p2[1].type, 'link-pending');
  assert.equal(collectText(p2[1].children), 'OpenAI Docs');

  const p3 = tokenizeInline('Read [OpenAI', { isStreaming: true });
  assert.equal(p3[1].type, 'link-pending');
  assert.equal(collectText(p3[1].children), 'OpenAI');

  const full = tokenizeInline('Wiki [Test](https://en.wikipedia.org/wiki/Foo_(bar)) and [Email](mailto:hi@example.com)', { isStreaming: false });
  const links = full.filter((x) => x.type === 'link');
  assert.equal(links.length, 2);
  assert.equal(links[0].href, 'https://en.wikipedia.org/wiki/Foo_(bar)');
  assert.equal(links[1].href, 'mailto:hi@example.com');

  const bareMail = tokenizeInline('Ping mailto:team@signaldeck.app.', { isStreaming: false });
  assert.equal(bareMail[1].type, 'autolink');
  assert.equal(bareMail[1].href, 'mailto:team@signaldeck.app');
});

test('German & Turkish Unicode characters format properly', () => {
  const md = [
    '## Überblick — Çığır Açan Değerlendirme',
    '**Şampiyon:** Fiyat **$2,50€/1M**, hızı *çok yüksek* — `äöüßÄÖÜçğıİöşüÇĞÖŞÜ`',
    '- **Münih & İstanbul**: ~~eski fiyat~~ → yeni fiyat **€1,20**'
  ].join('\n');
  assertNoCrashEveryPrefix('de-tr', md);
  const blocks = parseMarkdownBlocks(md, { isStreaming: false });
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[0].level, 2);
  assert.ok(blocks[0].text.includes('Überblick'));
  assert.ok(blocks[0].text.includes('Çığır'));
  const inline = tokenizeInline(blocks[1].text, { isStreaming: false });
  assert.ok(hasTokenType(inline, 'strong'));
  assert.ok(hasTokenType(inline, 'em'));
  assert.ok(hasTokenType(inline, 'code'));
});

test('XSS payloads produce zero executable links or images', () => {
  const xssSamples = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '[Click me](javascript:alert(1))',
    '[Click](java\tscript:alert(1))',
    '[Data](data:text/html,<script>alert(1)</script>)',
    '[VB](vbscript:msgbox(1))',
    '![Evil](javascript:alert(1))',
    '![SVG](data:image/svg+xml;base64,PHN2Zz4=)'
  ];
  for (const s of xssSamples) {
    for (const isStreaming of [true, false]) {
      const toks = tokenizeInline(s, { isStreaming });
      assert.equal(hasTokenType(toks, 'link'), false, `XSS link leaked for: ${s}`);
      assert.equal(hasTokenType(toks, 'image'), false, `XSS image leaked for: ${s}`);
      assert.equal(hasTokenType(toks, 'autolink'), false, `XSS autolink leaked for: ${s}`);
    }
  }
});

// 3. Block parsing: tables, fenced code, lists, nested lists, blockquotes, HR, headings
test('benchmark table streaming absorbs partial separator and handles escaped/code pipes', () => {
  assert.equal(isTableSeparatorLine('| :--- | :---: | ---: |'), true);
  assert.equal(isTableSeparatorLine('| --- | --'), true);
  assert.equal(isPartialTableSeparatorLine('| --- | :'), true);
  assert.equal(isPartialTableSeparatorLine('---'), false);
  assert.deepEqual(splitTableCells('| A \\| B | `x | y` | $2.50/1M |'), ['A | B', '`x | y`', '$2.50/1M']);

  const partialHeader = '| Model | IQ | Price |\n';
  const b1 = parseMarkdownBlocks(partialHeader, { isStreaming: true });
  assert.equal(b1[0].type, 'table');
  assert.equal(b1[0].body.length, 0);

  const partialSep = '| Model | IQ | Price |\n| --- | :';
  const b2 = parseMarkdownBlocks(partialSep, { isStreaming: true });
  assert.equal(b2[0].type, 'table');
  assert.equal(b2[0].body.length, 0);

  const fullTable = [
    '| Model | IQ | Speed | Blended Price |',
    '| :--- | :---: | ---: | ---: |',
    '| **Gemini 4** | 64.2 | 120 t/s | $2.50/1M |',
    '| `claude_code` | 62.8 | 88 t/s | $4.00/1M |',
    '| Pipe \\| Model | 58.0 | `a|b` | $0.50/1M |'
  ].join('\n');
  assertNoCrashEveryPrefix('benchmark-table', fullTable);
  const b3 = parseMarkdownBlocks(fullTable, { isStreaming: false });
  assert.equal(b3.length, 1);
  assert.equal(b3[0].type, 'table');
  assert.deepEqual(b3[0].alignments, ['left', 'center', 'right', 'right']);
  assert.equal(b3[0].body.length, 3);
  assert.equal(b3[0].body[2][0], 'Pipe | Model');
  assert.equal(b3[0].body[2][2], '`a|b`');
});

test('unclosed fenced code blocks render immediately even when empty', () => {
  const openOnly = '```python';
  const b0 = parseMarkdownBlocks(openOnly, { isStreaming: true });
  assert.equal(b0.length, 1);
  assert.equal(b0[0].type, 'code');
  assert.equal(b0[0].lang, 'python');
  assert.equal(b0[0].closed, false);
  assert.equal(b0[0].code, '');

  const streaming = '```ts\nconst x = 2 * 3;\nconsole.log(x);';
  const b1 = parseMarkdownBlocks(streaming, { isStreaming: true });
  assert.equal(b1[0].type, 'code');
  assert.equal(b1[0].lang, 'ts');
  assert.equal(b1[0].isComplete, false);
  assert.ok(b1[0].code.includes('const x = 2 * 3;'));

  const tilde = '~~~json\n{"price": "$2.50/1M"}\n~~~';
  const b2 = parseMarkdownBlocks(tilde, { isStreaming: false });
  assert.equal(b2[0].type, 'code');
  assert.equal(b2[0].lang, 'json');
  assert.equal(b2[0].closed, true);
});

test('headings, nested lists, task lists, blockquotes, and HR', () => {
  const doc = [
    '# Heading One',
    '## Heading Two',
    '### Heading Three',
    '#### Heading Four',
    '',
    '> First quote line',
    '> Second quote line',
    '>> Nested quote',
    '',
    '- Parent bullet',
    '  - Child bullet A',
    '  - [x] Done task',
    '  - [ ] Open task',
    '',
    '3. Third ordered',
    '4. Fourth ordered',
    '',
    '---',
    '',
    'Final paragraph with $100 and snake_case_name.'
  ].join('\n');

  assertNoCrashEveryPrefix('full-doc', doc);
  const blocks = parseMarkdownBlocks(doc, { isStreaming: false });
  const types = blocks.map((b) => b.type);
  assert.deepEqual(types, [
    'heading', 'heading', 'heading', 'heading',
    'blockquote', 'list', 'list', 'hr', 'paragraph'
  ]);
  assert.equal(blocks[4].blocks.length, 2); // merged paragraph + nested blockquote
  assert.equal(blocks[4].blocks[1].type, 'blockquote');
  assert.equal(blocks[5].items[0].children[0].items[1].isTask, true);
  assert.equal(blocks[5].items[0].children[0].items[1].checked, true);
  assert.equal(blocks[5].items[0].children[0].items[2].checked, false);
  assert.equal(blocks[6].ordered, true);
  assert.equal(blocks[6].start, 3);
});

test('completed blocks stay immutable and raw text stays unmutated while streaming', () => {
  const part1 = '## Summary\n\nFirst paragraph done.\n\n';
  const part2 = part1 + '| Model | IQ |\n| --- | --- |\n| **Alpha** | 64.1 |';
  const b1 = parseMarkdownBlocks(part1 + 'Start of second', { isStreaming: true });
  const b2 = parseMarkdownBlocks(part2, { isStreaming: true });

  assert.equal(b1[0].isComplete, true);
  assert.equal(b1[1].isComplete, true);
  assert.equal(b1[0].raw, b2[0].raw);
  assert.equal(b1[1].raw, b2[1].raw);
  assert.equal(b2[2].isComplete, false);
  assert.equal(b2[2].type, 'table');

  // Verify raw string contents unchanged
  const rawInput = 'Price **$2.50/1M** and `code` and [Link](https://ex';
  const copy = String(rawInput);
  tokenizeInline(rawInput, { isStreaming: true });
  parseMarkdownBlocks(rawInput, { isStreaming: true });
  assert.equal(rawInput, copy);
});

console.log(`ALL ${passed} STREAMING MARKDOWN TESTS PASSED`);
