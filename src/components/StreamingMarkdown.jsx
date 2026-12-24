import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Image as ImageIcon, Maximize2 } from 'lucide-react';
import { parseMarkdownBlocks, safeHref, tokenizeInline } from '../lib/streamingMarkdown';

let lastCopyAnnouncement = '';

export async function copyTextToClipboard(text) {
  const payload = String(text ?? '');
  if (!payload) return false;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(payload);
      return true;
    }
  } catch {
    // Fall through to legacy execCommand fallback
  }
  try {
    const prevFocus = document.activeElement;
    const field = Object.assign(document.createElement('textarea'), { value: payload });
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0;pointer-events:none';
    document.body.append(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    prevFocus?.focus?.({ preventScroll: true });
    return Boolean(ok);
  } catch {
    return false;
  }
}

export function formatCopyLiveMessage(ok) {
  let msg = ok ? 'Copied' : 'Copy failed';
  if (msg === lastCopyAnnouncement) msg += '\u00A0';
  lastCopyAnnouncement = msg;
  return msg;
}

export function openLinkExternal(e, url) {
  e.preventDefault();
  const safe = safeHref(url);
  if (!safe) return;
  if (window.signalDeck?.openExternal) {
    window.signalDeck.openExternal(safe);
  } else if (/^mailto:/i.test(safe)) {
    window.location.href = safe;
  } else {
    window.open(safe, '_blank', 'noopener,noreferrer');
  }
}

export function StreamCursor() {
  return <span className="sd-stream-cursor" aria-hidden="true" />;
}

export const CodeBlock = React.memo(function CodeBlock({
  lang = '',
  code = '',
  isStreaming = false,
  showCursor = false
}) {
  const [copyState, setCopyState] = useState('idle'); // 'idle' | 'copied' | 'failed'
  const [liveMsg, setLiveMsg] = useState('');
  const timerRef = useRef(0);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const handleCopy = useCallback(async () => {
    const ok = await copyTextToClipboard(code);
    if (timerRef.current) clearTimeout(timerRef.current);
    setCopyState(ok ? 'copied' : 'failed');
    setLiveMsg(formatCopyLiveMessage(ok));
    timerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      setLiveMsg('');
    }, 1800);
  }, [code]);

  return (
    <div className="sd-md-codeblock">
      <div className="sd-md-codehead">
        <div className="flex min-w-0 items-center gap-1.5">
          {isStreaming && (
            <span className="h-1.5 w-1.5 shrink-0 animate-led-blink rounded-full bg-[#10B981]" />
          )}
          <span className="truncate">{lang || 'code'}</span>
          {isStreaming && <span className="text-[8px] text-[#10B981]">LIVE</span>}
        </div>
        <span className="relative inline-flex shrink-0 items-center gap-1.5">
          <span className="sr-only" role="status" aria-live="polite">
            {liveMsg}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="sd-md-copybtn"
            aria-label={lang ? `Copy ${lang} code` : 'Copy code'}
            data-copied={copyState === 'copied' ? '' : undefined}
            data-failed={copyState === 'failed' ? '' : undefined}
          >
            {copyState === 'copied' ? (
              <Check className="h-3 w-3 text-[#10B981]" aria-hidden="true" />
            ) : (
              <Copy className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Failed' : 'Copy'}</span>
          </button>
        </span>
      </div>
      <pre tabIndex={0} className="sd-md-pre">
        <code>
          {code}
          {showCursor && <StreamCursor />}
        </code>
      </pre>
    </div>
  );
});

function renderInlineTokens(tokens, onOpenImage, keyPrefix = 'i') {
  return tokens.map((tok, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (tok.type) {
      case 'text':
        return <React.Fragment key={key}>{tok.value}</React.Fragment>;
      case 'code':
        return (
          <code key={key} className="sd-md-inline-code">
            {tok.value}
          </code>
        );
      case 'strong':
        return (
          <strong key={key} className="sd-md-strong">
            {renderInlineTokens(tok.children, onOpenImage, `${key}-b`)}
          </strong>
        );
      case 'em':
        return (
          <em key={key} className="sd-md-em">
            {renderInlineTokens(tok.children, onOpenImage, `${key}-e`)}
          </em>
        );
      case 'strong-em':
        return (
          <strong key={key} className="sd-md-strong">
            <em className="sd-md-em">
              {renderInlineTokens(tok.children, onOpenImage, `${key}-be`)}
            </em>
          </strong>
        );
      case 'del':
        return (
          <del key={key} className="sd-md-del">
            {renderInlineTokens(tok.children, onOpenImage, `${key}-d`)}
          </del>
        );
      case 'link': {
        const isMail = /^mailto:/i.test(tok.href);
        return (
          <a
            key={key}
            href={tok.href}
            onClick={(e) => openLinkExternal(e, tok.href)}
            className="sd-md-link"
            title={tok.href}
          >
            {renderInlineTokens(tok.children, onOpenImage, `${key}-l`)}
            {!isMail && <ExternalLink className="ml-0.5 inline h-2.5 w-2.5 align-[-1px]" aria-hidden="true" />}
          </a>
        );
      }
      case 'link-pending':
        return (
          <span key={key} className="sd-md-link-pending">
            {renderInlineTokens(tok.children, onOpenImage, `${key}-lp`)}
          </span>
        );
      case 'autolink': {
        const isMail = /^mailto:/i.test(tok.href);
        return (
          <a
            key={key}
            href={tok.href}
            onClick={(e) => openLinkExternal(e, tok.href)}
            className="sd-md-link"
            title={tok.href}
          >
            {tok.label}
            {!isMail && <ExternalLink className="ml-0.5 inline h-2.5 w-2.5 align-[-1px]" aria-hidden="true" />}
          </a>
        );
      }
      case 'image':
        return (
          <img
            key={key}
            src={tok.src}
            alt={tok.alt || 'Image'}
            loading="lazy"
            referrerPolicy="no-referrer"
            onClick={() => onOpenImage?.({ src: tok.src, alt: tok.alt || 'Image' })}
            className="sd-md-inline-img"
          />
        );
      case 'image-pending':
        return (
          <span key={key} className="sd-md-img-pending">
            <ImageIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{tok.alt || 'Image'}</span>
          </span>
        );
      default:
        return null;
    }
  });
}

function InlineText({ text, isStreaming = false, onOpenImage, showCursor = false }) {
  const src = String(text || '');
  const hasNewline = src.includes('\n');
  const rendered = useMemo(() => {
    if (!hasNewline) {
      return renderInlineTokens(tokenizeInline(src, { isStreaming }), onOpenImage);
    }
    const lines = src.split('\n');
    return lines.map((line, li) => {
      const isLast = li === lines.length - 1;
      const lineTokens = tokenizeInline(line, { isStreaming: isStreaming && isLast });
      return (
        <React.Fragment key={li}>
          {li > 0 && <br />}
          {renderInlineTokens(lineTokens, onOpenImage, `ln-${li}`)}
          {isLast && showCursor && <StreamCursor />}
        </React.Fragment>
      );
    });
  }, [src, hasNewline, isStreaming, onOpenImage, showCursor]);

  if (hasNewline) return rendered;
  return (
    <>
      {rendered}
      {showCursor && <StreamCursor />}
    </>
  );
}

function ListNode({ node, isStreaming, onOpenImage, showCursor }) {
  const Tag = node.ordered ? 'ol' : 'ul';
  const listClass = node.ordered ? 'sd-md-ol' : 'sd-md-ul';
  return (
    <Tag className={listClass} start={node.ordered && node.start !== 1 ? node.start : undefined}>
      {node.items.map((item, idx) => {
        const isLastItem = idx === node.items.length - 1;
        const cursorOnItem = showCursor && isLastItem && item.children.length === 0;
        const cursorOnChild = showCursor && isLastItem && item.children.length > 0;
        return (
          <li key={idx} className={item.isTask ? 'sd-md-task-li' : node.ordered ? 'sd-md-ol-li' : 'sd-md-ul-li'}>
            {item.isTask ? (
              <span className="sd-md-checkbox" data-checked={item.checked ? '' : undefined} aria-hidden="true">
                {item.checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
              </span>
            ) : !node.ordered ? (
              <span className="sd-md-bullet" aria-hidden="true" />
            ) : null}
            <div className="min-w-0 flex-1">
              <span>
                <InlineText
                  text={item.text}
                  isStreaming={isStreaming && isLastItem && item.children.length === 0}
                  onOpenImage={onOpenImage}
                  showCursor={cursorOnItem}
                />
              </span>
              {item.children.map((child, ci) => (
                <ListNode
                  key={ci}
                  node={child}
                  isStreaming={isStreaming && isLastItem && ci === item.children.length - 1}
                  onOpenImage={onOpenImage}
                  showCursor={cursorOnChild && ci === item.children.length - 1}
                />
              ))}
            </div>
          </li>
        );
      })}
    </Tag>
  );
}

function MarkdownTable({ block, isStreaming, onOpenImage, showCursor }) {
  const { head, alignments, body } = block;
  const alignClass = (colIdx) => {
    const a = alignments?.[colIdx];
    if (a === 'right') return 'text-right tabular-nums';
    if (a === 'center') return 'text-center';
    return 'text-left';
  };
  const lastRowIdx = body.length - 1;
  return (
    <div tabIndex={0} role="region" aria-label="Response table" className="sd-md-table-wrap">
      <table className="sd-md-table">
        <thead>
          <tr>
            {head.map((cell, ci) => (
              <th key={ci} scope="col" className={`sd-md-th ${alignClass(ci)}`}>
                <InlineText
                  text={cell}
                  isStreaming={isStreaming && body.length === 0 && ci === head.length - 1}
                  onOpenImage={onOpenImage}
                  showCursor={showCursor && body.length === 0 && ci === head.length - 1}
                />
              </th>
            ))}
          </tr>
        </thead>
        {body.length > 0 && (
          <tbody>
            {body.map((row, ri) => (
              <tr key={ri} className="sd-md-tr">
                {head.map((_, ci) => {
                  const isLastCell = ri === lastRowIdx && ci === head.length - 1;
                  return (
                    <td key={ci} className={`sd-md-td ${alignClass(ci)}`}>
                      <InlineText
                        text={row[ci] ?? ''}
                        isStreaming={isStreaming && isLastCell}
                        onOpenImage={onOpenImage}
                        showCursor={showCursor && isLastCell}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        )}
      </table>
    </div>
  );
}

function BlockContent({ block, isStreaming, compact, onOpenImage, showCursor }) {
  switch (block.type) {
    case 'code':
      return (
        <CodeBlock
          lang={block.lang}
          code={block.code}
          isStreaming={isStreaming && !block.closed}
          showCursor={showCursor}
        />
      );
    case 'hr':
      return <hr className="sd-md-hr" />;
    case 'heading': {
      const level = Math.min(6, Math.max(1, block.level || 3));
      const Tag = level <= 2 ? 'h3' : level === 3 ? 'h4' : 'h5';
      return (
        <Tag className={`sd-md-h sd-md-h${Math.min(4, level)}${compact ? ' sd-md-h-compact' : ''}`}>
          <InlineText
            text={block.text}
            isStreaming={isStreaming}
            onOpenImage={onOpenImage}
            showCursor={showCursor}
          />
        </Tag>
      );
    }
    case 'blockquote':
      return (
        <blockquote className="sd-md-blockquote">
          {(block.blocks || []).map((inner, bi) => {
            const isLastInner = bi === block.blocks.length - 1;
            return (
              <BlockContent
                key={`${inner.type}-${bi}`}
                block={inner}
                isStreaming={isStreaming && isLastInner}
                compact={compact}
                onOpenImage={onOpenImage}
                showCursor={showCursor && isLastInner}
              />
            );
          })}
        </blockquote>
      );
    case 'table':
      return (
        <MarkdownTable
          block={block}
          isStreaming={isStreaming}
          onOpenImage={onOpenImage}
          showCursor={showCursor}
        />
      );
    case 'image':
      return (
        <figure className="sd-md-figure">
          <img
            src={block.src}
            alt={block.alt || 'Generated image'}
            loading="lazy"
            referrerPolicy="no-referrer"
            onClick={() => onOpenImage?.({ src: block.src, alt: block.alt || 'Image' })}
            className="sd-md-fig-img"
          />
          {block.alt && (
            <figcaption className="sd-md-figcaption">
              <span className="truncate">{block.alt}</span>
              <button
                type="button"
                onClick={() => onOpenImage?.({ src: block.src, alt: block.alt })}
                className="ml-2 shrink-0 hover:text-[#FF4D1C]"
                aria-label={`Zoom image ${block.alt}`}
              >
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
              </button>
            </figcaption>
          )}
        </figure>
      );
    case 'list':
      return (
        <ListNode
          node={block}
          isStreaming={isStreaming}
          onOpenImage={onOpenImage}
          showCursor={showCursor}
        />
      );
    case 'paragraph':
    default:
      return (
        <p className={`sd-md-p${compact ? ' sd-md-p-compact' : ''}`}>
          <InlineText
            text={block.text}
            isStreaming={isStreaming}
            onOpenImage={onOpenImage}
            showCursor={showCursor}
          />
        </p>
      );
  }
}

const MemoMarkdownBlock = React.memo(
  function MemoMarkdownBlock({ block, isStreamingBlock, compact, onOpenImage, showCursor }) {
    return (
      <BlockContent
        block={block}
        isStreaming={isStreamingBlock}
        compact={compact}
        onOpenImage={onOpenImage}
        showCursor={showCursor}
      />
    );
  },
  (prev, next) =>
    prev.raw === next.raw &&
    prev.type === next.type &&
    prev.isStreamingBlock === next.isStreamingBlock &&
    prev.compact === next.compact &&
    prev.showCursor === next.showCursor &&
    prev.onOpenImage === next.onOpenImage
);

const StreamingMarkdown = React.memo(function StreamingMarkdown({
  text = '',
  isStreaming = false,
  compact = false,
  showCursor = false,
  onOpenImage
}) {
  const blocks = useMemo(
    () => parseMarkdownBlocks(text, { isStreaming }),
    [text, isStreaming]
  );

  if (!blocks.length) {
    return showCursor ? <StreamCursor /> : null;
  }

  const lastIdx = blocks.length - 1;
  return (
    <div className={`sd-md${compact ? ' sd-md-compact' : ''}`}>
      {blocks.map((block, idx) => {
        const isLast = idx === lastIdx;
        return (
          <MemoMarkdownBlock
            key={`${idx}-${block.type}`}
            raw={block.raw}
            type={block.type}
            block={block}
            isStreamingBlock={isStreaming && !block.isComplete}
            compact={compact}
            onOpenImage={onOpenImage}
            showCursor={showCursor && isLast}
          />
        );
      })}
    </div>
  );
});

export default StreamingMarkdown;
