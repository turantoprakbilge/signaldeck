import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X, Send, Trash2, Copy, Check, Terminal, Paperclip, Globe, Square,
  FileText, ExternalLink, Download, Maximize2
} from 'lucide-react';

const QUICK_PROMPTS = [
  'Search the web: any major AI model releases in the last 48 hours?',
  'Which Top 10 AI model on screen is the best value right now?',
  'Check live analyst consensus on ANT, ALV.DE, SIE.DE, and SAP.DE',
  'Compare the #1 Artificial Analysis model vs #1 LMArena model'
];

const MAX_UPLOAD_MB = 15;

function safeHref(url) {
  const s = String(url || '').trim();
  if (/^https?:\/\//i.test(s)) return s;
  return null;
}

function safeImgSrc(url) {
  const s = String(url || '').trim();
  if (/^https?:\/\//i.test(s) || /^sdmedia:\/\/media\//i.test(s) || /^data:image\//i.test(s)) return s;
  return null;
}

function openLinkExternal(e, url) {
  e.preventDefault();
  if (window.signalDeck?.openExternal) {
    window.signalDeck.openExternal(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function formatLinkLabel(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const out = u.hostname.replace(/^www\./i, '') + (u.pathname && u.pathname !== '/' ? u.pathname : '');
    return out.length > 48 ? `${out.slice(0, 45)}…` : out;
  } catch {
    const clean = String(rawUrl || '').replace(/^https?:\/\/(www\.)?/i, '');
    return clean.length > 48 ? `${clean.slice(0, 45)}…` : clean;
  }
}

function sanitizeDownloadName(name) {
  return String(name || 'image.png').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64) || 'image.png';
}

function renderLabel(label) {
  const parts = String(label || '').split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, i) => {
    if (!p) return null;
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith('`') && p.endsWith('`') && p.length > 2) return <code key={i} className="rounded-[2px] px-1 font-mono text-[0.9em]" style={{ backgroundColor: 'var(--sd-surface-alt)' }}>{p.slice(1, -1)}</code>;
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

function renderInline(text, onOpenImage) {
  const tokenRe = /(!\[[^\]]*\]\((?:[^\s()]+|\([^\s()]*\))+\)|\[[^\]]+\]\((https?:\/\/(?:[^\s()]+|\([^\s()]*\))+)\)|\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|https?:\/\/[^\s<>)"]+)/g;
  const src = String(text || '');
  const nodes = [];
  let last = 0;
  let m;
  let key = 0;
  while ((m = tokenRe.exec(src)) !== null) {
    if (m.index > last) nodes.push(<React.Fragment key={`t-${key++}`}>{src.slice(last, m.index)}</React.Fragment>);
    const p = m[0];
    const imgMatch = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(p);
    const linkMatch = /^\[([^\]]+)\]\((https?:\/\/(?:[^\s()]+|\([^\s()]*\))+)\)$/.exec(p);
    if (imgMatch) {
      const imgSrc = safeImgSrc(imgMatch[2]);
      if (imgSrc) {
        nodes.push(
          <img
            key={`img-${key++}`}
            src={imgSrc}
            alt={imgMatch[1] || 'Image'}
            loading="lazy"
            referrerPolicy="no-referrer"
            onClick={() => onOpenImage?.({ src: imgSrc, alt: imgMatch[1] || 'Image' })}
            className="my-1.5 max-h-[260px] w-auto cursor-zoom-in rounded-[2px] border object-contain"
            style={{ borderColor: 'var(--sd-rule-soft)' }}
          />
        );
      } else {
        nodes.push(<React.Fragment key={`raw-${key++}`}>{p}</React.Fragment>);
      }
    } else if (linkMatch) {
      const href = safeHref(linkMatch[2]);
      if (href) {
        nodes.push(
          <a
            key={`a-${key++}`}
            href={href}
            onClick={(e) => openLinkExternal(e, href)}
            className="break-words font-medium text-[#FF4D1C] underline decoration-[#FF4D1C]/50 underline-offset-2 hover:decoration-[#FF4D1C]"
            style={{ overflowWrap: 'anywhere' }}
            title={href}
          >
            {renderLabel(linkMatch[1])}
            <ExternalLink className="ml-0.5 inline h-2.5 w-2.5 align-[-1px]" />
          </a>
        );
      } else {
        nodes.push(<React.Fragment key={`raw-${key++}`}>{p}</React.Fragment>);
      }
    } else if (/^https?:\/\//i.test(p)) {
      const cleaned = p.replace(/[.,;:!?)]+$/, '');
      const trail = p.slice(cleaned.length);
      nodes.push(
        <React.Fragment key={`u-${key++}`}>
          <a
            href={cleaned}
            onClick={(e) => openLinkExternal(e, cleaned)}
            className="break-words text-[#FF4D1C] underline decoration-[#FF4D1C]/50 underline-offset-2 hover:decoration-[#FF4D1C]"
            style={{ overflowWrap: 'anywhere' }}
            title={cleaned}
          >
            {formatLinkLabel(cleaned)}
          </a>
          {trail}
        </React.Fragment>
      );
    } else if ((p.startsWith('**') && p.endsWith('**') && p.length > 4) || (p.startsWith('__') && p.endsWith('__') && p.length > 4)) {
      nodes.push(
        <strong key={`b-${key++}`} className="font-bold" style={{ color: 'var(--sd-ink)' }}>
          {renderLabel(p.slice(2, -2))}
        </strong>
      );
    } else if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
      nodes.push(
        <code
          key={`c-${key++}`}
          className="rounded-[2px] px-1 py-0.5 font-mono text-[10.5px]"
          style={{ backgroundColor: 'var(--sd-surface-alt)', color: 'var(--sd-ink)', overflowWrap: 'anywhere' }}
        >
          {p.slice(1, -1)}
        </code>
      );
    } else if (p.startsWith('*') && p.endsWith('*') && p.length > 2) {
      nodes.push(<em key={`e-${key++}`}>{renderLabel(p.slice(1, -1))}</em>);
    } else {
      nodes.push(<React.Fragment key={`x-${key++}`}>{p}</React.Fragment>);
    }
    last = tokenRe.lastIndex;
  }
  if (last < src.length) nodes.push(<React.Fragment key={`tail-${key++}`}>{src.slice(last)}</React.Fragment>);
  return nodes;
}

function CodeBlock({ lang, code }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {}
  };
  return (
    <div className="my-2 overflow-hidden border" style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: '#111110' }}>
      <div className="flex items-center justify-between border-b border-[#2A2825] bg-[#1A1917] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-[#9E988C]">
        <span>{lang || 'code'}</span>
        <button type="button" onClick={onCopy} className="flex items-center gap-1 hover:text-[#FF4D1C]">
          {copied ? <Check className="h-3 w-3 text-[#10B981]" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-2.5 font-mono text-[11px] leading-[1.48] text-[#F4F1EA]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function SafeMarkdown({ text, onOpenImage }) {
  const lines = String(text || '').split(/\r?\n/);
  const blocks = [];
  let bullets = [];
  let ordered = [];
  let tableRows = [];
  let inCode = false;
  let codeLang = '';
  let codeBuf = [];

  const flushBullets = (key) => {
    if (bullets.length) {
      blocks.push(
        <ul key={`ul-${key}`} className="my-1.5 space-y-1">
          {bullets.map((b, bi) => (
            <li key={bi} className="flex items-start gap-2 text-[12px] leading-[1.45]">
              <span className="mt-[7px] h-1 w-1 shrink-0 bg-[#FF4D1C]" />
              <span className="min-w-0 flex-1">{renderInline(b, onOpenImage)}</span>
            </li>
          ))}
        </ul>
      );
      bullets = [];
    }
  };
  const flushOrdered = (key) => {
    if (ordered.length) {
      blocks.push(
        <ol key={`ol-${key}`} className="my-1.5 list-decimal space-y-1 pl-4 text-[12px] leading-[1.45]">
          {ordered.map((b, bi) => (
            <li key={bi}>{renderInline(b, onOpenImage)}</li>
          ))}
        </ol>
      );
      ordered = [];
    }
  };
  const flushTable = (key) => {
    if (!tableRows.length) return;
    const filtered = tableRows.filter((r) => !/^\s*\|?[\s:-]+\|[\s|:-]*$/.test(r));
    if (filtered.length >= 1) {
      const parseCells = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const head = parseCells(filtered[0]);
      const body = filtered.slice(1).map(parseCells);
      blocks.push(
        <div
          key={`tbl-${key}`}
          tabIndex={0}
          role="region"
          aria-label="Response table"
          className="my-2 max-h-[340px] max-w-full overflow-auto border"
          style={{ borderColor: 'var(--sd-rule-soft)' }}
        >
          <table className="w-full border-separate border-spacing-0 text-left text-[11px]">
            <thead className="sticky top-0 z-10">
              <tr style={{ backgroundColor: 'var(--sd-surface-alt)' }}>
                {head.map((h, hi) => (
                  <th key={hi} className="whitespace-nowrap border-b px-2 py-1 font-mono text-[9.5px] font-bold uppercase" style={{ borderColor: 'var(--sd-rule-soft)', color: 'var(--sd-ink)' }}>
                    {renderInline(h, onOpenImage)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, ri) => (
                <tr key={ri}>
                  {head.map((_, ci) => (
                    <td key={ci} className="border-b px-2 py-1 align-top" style={{ borderColor: 'var(--sd-rule-soft)', overflowWrap: 'anywhere' }}>
                      {renderInline(row[ci] || '', onOpenImage)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    tableRows = [];
  };
  const flushAll = (key) => {
    flushBullets(key);
    flushOrdered(key);
    flushTable(key);
  };

  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (trimmed.startsWith('```')) {
      if (inCode) {
        blocks.push(<CodeBlock key={`code-${idx}`} lang={codeLang} code={codeBuf.join('\n')} />);
        inCode = false;
        codeLang = '';
        codeBuf = [];
      } else {
        flushAll(idx);
        inCode = true;
        codeLang = trimmed.slice(3).trim();
      }
      return;
    }
    if (inCode) {
      codeBuf.push(raw);
      return;
    }
    if (!trimmed) {
      flushAll(idx);
      return;
    }
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      flushAll(idx);
      blocks.push(<hr key={`hr-${idx}`} className="my-2 border-0 border-t" style={{ borderColor: 'var(--sd-rule-soft)' }} />);
      return;
    }
    if (trimmed.includes('|') && /^\|?.+\|.+\|?$/.test(trimmed)) {
      flushBullets(idx);
      flushOrdered(idx);
      tableRows.push(trimmed);
      return;
    }
    flushTable(idx);

    const imgLine = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/.exec(trimmed);
    if (imgLine) {
      flushAll(idx);
      const src = safeImgSrc(imgLine[2]);
      if (src) {
        blocks.push(
          <figure key={`fig-${idx}`} className="my-2 overflow-hidden border" style={{ borderColor: 'var(--sd-rule-soft)' }}>
            <img
              src={src}
              alt={imgLine[1] || 'Generated image'}
              loading="lazy"
              referrerPolicy="no-referrer"
              onClick={() => onOpenImage?.({ src, alt: imgLine[1] || 'Image' })}
              className="max-h-[300px] w-full cursor-zoom-in bg-black/10 object-contain"
            />
            {imgLine[1] && (
              <figcaption className="flex items-center justify-between px-2 py-1 font-mono text-[9px]" style={{ color: 'var(--sd-ink-muted)', backgroundColor: 'var(--sd-surface-alt)' }}>
                <span className="truncate">{imgLine[1]}</span>
                <button type="button" onClick={() => onOpenImage?.({ src, alt: imgLine[1] })} className="ml-2 shrink-0 hover:text-[#FF4D1C]" title="Zoom">
                  <Maximize2 className="h-3 w-3" />
                </button>
              </figcaption>
            )}
          </figure>
        );
        return;
      }
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      flushOrdered(idx);
      bullets.push(trimmed.replace(/^[-*•]\s+/, ''));
    } else if (/^\d+\.\s+/.test(trimmed)) {
      flushBullets(idx);
      ordered.push(trimmed.replace(/^\d+\.\s+/, ''));
    } else if (/^>\s?/.test(trimmed)) {
      flushAll(idx);
      blocks.push(
        <blockquote key={`bq-${idx}`} className="my-1.5 border-l-2 border-[#FF4D1C]/60 pl-2.5 text-[12px] italic opacity-90">
          {renderInline(trimmed.replace(/^>\s?/, ''), onOpenImage)}
        </blockquote>
      );
    } else if (/^#{1,6}\s+/.test(trimmed)) {
      flushAll(idx);
      blocks.push(
        <div
          key={`h-${idx}`}
          className="mt-2.5 mb-0.5 text-[12px] font-bold tracking-[0.01em] text-[#FF4D1C]"
        >
          {renderInline(trimmed.replace(/^#{1,6}\s+/, ''), onOpenImage)}
        </div>
      );
    } else {
      flushAll(idx);
      blocks.push(
        <p key={`p-${idx}`} className="my-1 text-[12.5px] leading-[1.5]" style={{ overflowWrap: 'anywhere' }}>
          {renderInline(trimmed, onOpenImage)}
        </p>
      );
    }
  });
  if (inCode && codeBuf.length) {
    blocks.push(<CodeBlock key="code-end" lang={codeLang} code={codeBuf.join('\n')} />);
  }
  flushAll('end');
  return <div className="min-w-0" style={{ color: 'var(--sd-ink-secondary)', overflowWrap: 'anywhere' }}>{blocks}</div>;
}

const AiAssistantDrawer = React.memo(function AiAssistantDrawer({
  open,
  onClose,
  pendingPrompt,
  onClearPendingPrompt,
  screenContext,
  dataCounts,
  selectedModel = '',
  onChangeModel,
  aiModelsInfo = { defaultModel: 'gemini-helium-low', models: [] }
}) {
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState('');
  const [webEnabled, setWebEnabled] = useState(true);
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamPhase, setStreamPhase] = useState('');
  const [streamText, setStreamText] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  const lightboxRef = useRef(null);
  const copyTimerRef = useRef(null);
  const focusTimerRef = useRef(null);
  const messagesRef = useRef(messages);
  const activeReqRef = useRef('');
  const streamTextRef = useRef('');
  const streamTimerRef = useRef(0);
  const streamLastPaintRef = useRef(0);
  const streamFirstPaintedRef = useRef(false);
  const cancelledRef = useRef(false);
  messagesRef.current = messages;

  const stickRef = useRef(true);
  const isNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 90;
  }, []);

  const warmEngine = useCallback((forceFresh = false) => {
    if (loading) return;
    window.signalDeck?.warmAI?.({
      model: selectedModel || '',
      webEnabled,
      conversationId: forceFresh ? '' : conversationId
    })?.catch?.(() => {});
  }, [loading, selectedModel, webEnabled, conversationId]);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    if (streamTimerRef.current) clearTimeout(streamTimerRef.current);
  }, []);

  const scheduleStreamPaint = useCallback(() => {
    const paint = () => {
      streamTimerRef.current = 0;
      streamLastPaintRef.current = performance.now();
      const stick = isNearBottom();
      setStreamText(streamTextRef.current);
      if (stick && scrollRef.current) {
        requestAnimationFrame(() => {
          if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        });
      }
    };
    if (!streamFirstPaintedRef.current) {
      streamFirstPaintedRef.current = true;
      paint();
      return;
    }
    const wait = Math.max(0, 35 - (performance.now() - streamLastPaintRef.current));
    if (wait === 0) {
      if (streamTimerRef.current) { clearTimeout(streamTimerRef.current); streamTimerRef.current = 0; }
      paint();
    } else if (!streamTimerRef.current) {
      streamTimerRef.current = window.setTimeout(paint, wait);
    }
  }, [isNearBottom]);

  useEffect(() => {
    if (!loading) return;
    const t0 = performance.now();
    setElapsedMs(0);
    const iv = setInterval(() => setElapsedMs(performance.now() - t0), 100);
    return () => clearInterval(iv);
  }, [loading]);

  useEffect(() => {
    const api = window.signalDeck;
    if (!api?.onAiStream) return;
    return api.onAiStream((evt) => {
      if (!evt || evt.requestId !== activeReqRef.current) return;
      if (evt.event === 'status') {
        if (evt.conversationId) setConversationId(evt.conversationId);
        if (evt.phase) setStreamPhase(evt.phase);
      } else if (evt.event === 'delta' && evt.text) {
        streamTextRef.current += evt.text;
        scheduleStreamPaint();
      }
    });
  }, [scheduleStreamPaint]);

  useEffect(() => {
    const dlg = lightboxRef.current;
    if (!dlg) return;
    if (lightbox && !dlg.open) dlg.showModal();
    if (!lightbox && dlg.open) dlg.close();
  }, [lightbox]);

  const labelForModel = (id) => {
    const norm = id === 'gemini-api:gemini-4-helium-medium' ? id : 'gemini-helium-medium';
    const found = (aiModelsInfo?.models || []).find((m) => m.id === norm);
    return found ? found.label : (norm === 'gemini-api:gemini-4-helium-medium' ? 'Gemini Helium (Medium) · API Backup' : 'Gemini Helium (Medium)');
  };

  useEffect(() => {
    if (open) {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => inputRef.current?.focus(), 60);
      warmEngine(false);
    }
  }, [open, warmEngine]);

  useEffect(() => {
    if (scrollRef.current && stickRef.current) {
      requestAnimationFrame(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      });
    }
  }, [messages.length, loading, streamText]);

  const uploadFiles = useCallback(async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const api = window.signalDeck;
    if (!api?.uploadAiAttachment) {
      setError('Attachment upload IPC unavailable.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const added = [];
      for (const file of files) {
        if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
          throw new Error(`${file.name} exceeds ${MAX_UPLOAD_MB} MB limit.`);
        }
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
          reader.readAsDataURL(file);
        });
        const meta = await api.uploadAiAttachment({
          name: file.name || 'pasted-image.png',
          mimeType: file.type || '',
          dataUrl
        });
        added.push(meta);
      }
      setAttachments((prev) => [...prev, ...added].slice(0, 6));
    } catch (err) {
      setError(err?.message || 'Failed uploading attachment.');
    } finally {
      setUploading(false);
    }
  }, []);

  const handlePaste = useCallback((e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const files = items.filter((it) => it.kind === 'file').map((it) => it.getAsFile()).filter(Boolean);
    if (files.length) {
      e.preventDefault();
      uploadFiles(files);
    }
  }, [uploadFiles]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer?.files?.length) {
      uploadFiles(e.dataTransfer.files);
    }
  }, [uploadFiles]);

  const sendQuestion = useCallback(async (rawQuestion) => {
    const q = String(rawQuestion || '').trim();
    const currentAttachments = attachments;
    if ((!q && currentAttachments.length === 0) || loading || uploading) return;
    setError(null);
    setInput('');
    setAttachments([]);

    const prior = messagesRef.current;
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: q || 'Analyze attached file(s).',
      attachments: currentAttachments,
      at: new Date().toISOString()
    };
    const requestId = `sd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    activeReqRef.current = requestId;
    cancelledRef.current = false;
    streamTextRef.current = '';
    streamFirstPaintedRef.current = false;
    streamLastPaintRef.current = 0;
    if (streamTimerRef.current) { clearTimeout(streamTimerRef.current); streamTimerRef.current = 0; }
    setStreamText('');
    setStreamPhase(webEnabled ? 'Warming & thinking...' : 'Analyzing snapshot...');
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    const startedAt = performance.now();

    try {
      const api = window.signalDeck;
      if (!api?.askAI) {
        throw new Error('Local Antigravity IPC bridge unavailable.');
      }
      const res = await api.askAI({
        requestId,
        question: q || 'Analyze attached file(s).',
        model: selectedModel || '',
        conversationId,
        attachments: currentAttachments,
        webEnabled,
        history: prior.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        screenContext
      });
      if (res.conversationId) setConversationId(res.conversationId);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          images: res.images || [],
          sources: res.sources || [],
          model: res.model || selectedModel,
          durationMs: res.durationMs,
          firstTokenMs: res.firstTokenMs,
          webEnabled: res.webEnabled,
          engine: res.engine,
          at: res.answeredAt
        }
      ]);
    } catch (err) {
      if (cancelledRef.current || /cancelled/i.test(err?.message || '')) {
        if (streamTextRef.current.trim()) {
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: 'assistant',
              text: `${streamTextRef.current.trim()}\n\n*(Stopped)*`,
              model: selectedModel,
              durationMs: Math.round(performance.now() - startedAt),
              webEnabled
            }
          ]);
        }
      } else {
        setError(err?.message || 'Failed querying local Antigravity.');
      }
    } finally {
      if (streamTimerRef.current) { clearTimeout(streamTimerRef.current); streamTimerRef.current = 0; }
      activeReqRef.current = '';
      streamTextRef.current = '';
      setStreamText('');
      setStreamPhase('');
      setLoading(false);
    }
  }, [attachments, loading, uploading, selectedModel, conversationId, webEnabled, screenContext]);

  useEffect(() => {
    if (open && pendingPrompt && !loading) {
      const q = pendingPrompt;
      onClearPendingPrompt?.();
      sendQuestion(q);
    }
  }, [open, pendingPrompt, loading, onClearPendingPrompt, sendQuestion]);

  const handleCancel = async () => {
    cancelledRef.current = true;
    try {
      await window.signalDeck?.cancelAI?.();
    } catch {}
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 1500);
    } catch {}
  };

  if (!open) return null;

  const isMobileApp =
    typeof document !== 'undefined' &&
    ['android', 'ios'].includes(document.documentElement.dataset.platform || '');

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="flex-1 bg-black/45" onClick={onClose} />
      <aside
        className="sd-ai-drawer sd-contain-widget relative flex h-[100dvh] max-h-[100dvh] w-full max-w-[490px] flex-col border-l-2 shadow-2xl"
        style={{
          backgroundColor: 'var(--sd-drawer-bg)',
          borderColor: 'var(--sd-rule)',
          color: 'var(--sd-ink)'
        }}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOver(false); }}
        onDrop={handleDrop}
      >
        {dragOver && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center border-2 border-dashed border-[#FF4D1C] bg-black/75 font-mono text-[12px] font-bold uppercase tracking-[0.14em] text-[#F4F1EA]">
            Drop images or files to attach
          </div>
        )}

        {/* Matte-Carbon Hardware Header */}
        <div className="hw-deck flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2C28] px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 animate-led-blink rounded-full bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.85)]" />
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.15em] text-[#F4F1EA]">
                Ask Antigravity // Full
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-[#9E988C]">
              <span className="border border-[#3A3731] bg-[#1F1E1B] px-1.5 py-0.5 text-[#10B981]">
                {webEnabled ? 'WEB + TOOLS' : 'SNAPSHOT'}
              </span>
              {conversationId && (
                <span className="border border-[#3A3731] bg-[#1F1E1B] px-1.5 py-0.5 text-[#F59E0B]">
                  MEM
                </span>
              )}
              <span>AA {dataCounts?.aa || 0}</span>
              <span>·</span>
              <span>{dataCounts?.news || 0} NEWS</span>
              <span>·</span>
              <span>{dataCounts?.markets || 0} MKTS</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setWebEnabled((v) => !v)}
              className="hw-key flex items-center gap-1 px-2 py-1 font-mono text-[9px] font-bold uppercase"
              style={webEnabled ? { borderColor: '#10B981', color: '#10B981' } : undefined}
              title="Toggle full Antigravity web search, MCP tools, file I/O & image generation"
            >
              <Globe className="h-3 w-3" />
              {webEnabled ? 'Web ON' : 'Web OFF'}
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (loading) handleCancel();
                  setMessages([]);
                  setConversationId('');
                  setError(null);
                  setAttachments([]);
                  warmEngine(true);
                }}
                className="hw-key p-1.5"
                title="New chat (reset memory)"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button type="button" onClick={onClose} className="hw-key p-1.5" title="Close (Esc)">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Local agy.exe Model Picker Bar */}
        <div className="flex items-center gap-2 border-b border-[#2E2C28] bg-[#0C0C0B] px-4 py-2">
          <span className="shrink-0 font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] text-[#8E897E]">
            Model
          </span>
          <select
            value={selectedModel === 'gemini-api:gemini-4-helium-medium' ? selectedModel : 'gemini-helium-medium'}
            onChange={(e) => onChangeModel?.(e.target.value)}
            className="min-w-0 flex-1 cursor-pointer border border-[#35322E] bg-[#171614] px-2 py-1 font-mono text-[10px] font-semibold text-[#F4F1EA] outline-none focus:border-[#FF4D1C]"
            title="Select Gemini Helium (Medium) or API Backup (also used for news summaries & hourly brief)"
          >
            {(aiModelsInfo?.models?.length ? aiModelsInfo.models : [
              { id: 'gemini-helium-medium', label: 'Gemini Helium (Medium)' },
              { id: 'gemini-api:gemini-4-helium-medium', label: 'Gemini Helium (Medium) · API Backup' }
            ]).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {/* Messages Stream */}
        <div
          ref={scrollRef}
          onScroll={() => { stickRef.current = isNearBottom(); }}
          className="sd-ai-scroll flex-1 space-y-3 overflow-x-hidden overflow-y-auto px-3 py-3 sm:px-4 sm:py-4"
        >
          {messages.length === 0 && !loading && (
            <div className="space-y-4">
              <div
                className="border-l-2 border-[#FF4D1C] px-3 py-2"
                style={{ backgroundColor: 'var(--sd-accent-soft)' }}
              >
                <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#FF4D1C]">
                  <Terminal className="h-3 w-3" />
                  Full Desktop Antigravity Copilot
                </div>
                <p className="mt-1 text-[12px] leading-[1.48]" style={{ color: 'var(--sd-ink-secondary)' }}>
                  Same tools as your Antigravity desktop app: <strong className="font-semibold">live web search</strong>, MCP plugins, <strong className="font-semibold">image generation</strong>, file/screenshot upload, and multi-turn memory — plus live context for Artificial Analysis, LMArena, markets &amp; news.
                </p>
              </div>

              <div>
                <div
                  className="mb-2 font-mono text-[9px] font-bold uppercase tracking-[0.14em]"
                  style={{ color: 'var(--sd-ink-muted)' }}
                >
                  Quick Prompts
                </div>
                <div className="space-y-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      type="button"
                      key={q}
                      onClick={() => sendQuestion(q)}
                      className="w-full border px-3 py-2 text-left text-[12px] font-medium transition hover:border-[#FF4D1C]"
                      style={{
                        borderColor: 'var(--sd-rule-soft)',
                        backgroundColor: 'var(--sd-surface)'
                      }}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {messages.map((m) =>
            m.role === 'user' ? (
              <div
                key={m.id}
                className="ml-6 min-w-0 border px-3 py-2 text-[12.5px] font-medium"
                style={{
                  borderColor: 'var(--sd-rule)',
                  backgroundColor: 'var(--sd-surface)',
                  overflowWrap: 'anywhere'
                }}
              >
                <div
                  className="mb-0.5 font-mono text-[8.5px] uppercase tracking-[0.12em]"
                  style={{ color: 'var(--sd-ink-muted)' }}
                >
                  You
                </div>
                {m.attachments?.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap gap-1.5">
                    {m.attachments.map((att) =>
                      att.isImage ? (
                        <img
                          key={att.id}
                          src={att.url}
                          alt={att.name}
                          onClick={() => setLightbox({ src: att.url, alt: att.name })}
                          className="h-16 w-16 cursor-zoom-in rounded-[2px] border object-cover"
                          style={{ borderColor: 'var(--sd-rule-soft)' }}
                        />
                      ) : (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1 border px-2 py-1 font-mono text-[9.5px]"
                          style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface-alt)' }}
                        >
                          <FileText className="h-3 w-3 text-[#FF4D1C]" />
                          {att.name}
                        </span>
                      )
                    )}
                  </div>
                )}
                <div className="whitespace-pre-wrap">{m.text}</div>
              </div>
            ) : (
              <div
                key={m.id}
                className="mr-2 min-w-0 overflow-hidden border border-l-[3px] px-3 py-2.5"
                style={{
                  borderColor: 'var(--sd-rule-soft)',
                  borderLeftColor: '#FF4D1C',
                  backgroundColor: 'var(--sd-surface)'
                }}
              >
                <div
                  className="mb-1 flex items-center justify-between font-mono text-[8.5px] uppercase tracking-[0.12em]"
                  style={{ color: 'var(--sd-ink-muted)' }}
                >
                  <span className="truncate pr-2 font-bold text-[#FF4D1C]">
                    Antigravity{m.model ? ` · ${labelForModel(m.model)}` : ''}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    {m.webEnabled && <Globe className="h-2.5 w-2.5 text-[#10B981]" title="Web & tools enabled" />}
                    {m.durationMs && (
                      <span className="tabular-nums">
                        {(m.durationMs / 1000).toFixed(1)}s{m.firstTokenMs != null ? ` · 1st ${(m.firstTokenMs / 1000).toFixed(1)}s` : ''}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy(m.id, m.text)}
                      className="opacity-65 transition hover:text-[#FF4D1C] hover:opacity-100"
                      title="Copy answer"
                    >
                      {copiedId === m.id ? (
                        <Check className="h-3 w-3 text-[#10B981]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>
                <SafeMarkdown text={m.text} onOpenImage={setLightbox} />
                {m.sources?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1 border-t pt-2" style={{ borderColor: 'var(--sd-rule-soft)' }}>
                    {m.sources.slice(0, 6).map((s) => (
                      <a
                        key={s.url}
                        href={s.url}
                        onClick={(e) => openLinkExternal(e, s.url)}
                        className="inline-flex max-w-full items-center gap-1 border px-1.5 py-0.5 font-mono text-[9px] hover:border-[#FF4D1C] hover:text-[#FF4D1C]"
                        style={{ borderColor: 'var(--sd-rule-soft)', color: 'var(--sd-ink-muted)' }}
                        title={s.url}
                      >
                        <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">{s.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )
          )}

          {loading && (
            <div
              className="mr-2 min-w-0 overflow-hidden border border-l-[3px] px-3 py-2.5"
              style={{
                borderColor: 'var(--sd-rule-soft)',
                borderLeftColor: '#10B981',
                backgroundColor: 'var(--sd-surface)'
              }}
            >
              <div
                className="mb-1.5 flex items-center justify-between font-mono text-[8.5px] uppercase tracking-[0.12em]"
                style={{ color: 'var(--sd-ink-muted)' }}
              >
                <span className="truncate pr-2 font-bold text-[#FF4D1C]">
                  Antigravity{selectedModel ? ` · ${labelForModel(selectedModel)}` : ''}
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums">{(elapsedMs / 1000).toFixed(1)}s</span>
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="inline-flex items-center gap-1 border border-[#DC2626]/60 px-1.5 py-0.5 text-[8.5px] font-bold uppercase text-[#DC2626] hover:bg-[#DC2626]/10"
                  >
                    <Square className="h-2 w-2 fill-current" /> Stop
                  </button>
                </div>
              </div>
              {streamText ? (
                <div className="whitespace-pre-wrap text-[12.5px] leading-[1.5]" style={{ color: 'var(--sd-ink-secondary)', overflowWrap: 'anywhere' }}>
                  {streamText}
                  <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-[#FF4D1C] align-middle" />
                </div>
              ) : (
                <div className="flex items-center gap-2 font-mono text-[10px] text-[#10B981]">
                  <span className="h-2 w-2 animate-ping rounded-full bg-[#10B981]" />
                  <span>{streamPhase || (webEnabled ? 'Researching & running tools...' : 'Analyzing snapshot...')}</span>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="border border-[#DC2626] bg-[#DC2626]/10 px-3 py-2 font-mono text-[10.5px] text-[#DC2626]">
              {error}
            </div>
          )}
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="sd-ai-composer border-t p-3"
          style={{ borderColor: 'var(--sd-rule)', backgroundColor: 'var(--sd-surface)' }}
        >
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="relative flex items-center gap-1.5 border px-1.5 py-1 pr-5 font-mono text-[9.5px]"
                  style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface-alt)' }}
                >
                  {att.isImage ? (
                    <img src={att.url} alt={att.name} className="h-7 w-7 rounded-[2px] object-cover" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 text-[#FF4D1C]" />
                  )}
                  <div className="max-w-[120px] truncate">
                    <div className="truncate">{att.name}</div>
                    <div className="text-[8px] opacity-65">{formatBytes(att.size)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                    className="absolute top-0.5 right-0.5 opacity-60 hover:text-[#DC2626] hover:opacity-100"
                    title="Remove"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="image/*,.pdf,.txt,.md,.csv,.json,.log,.docx,.xlsx,.pptx,.mp3,.wav,.mp4,.webm"
              className="hidden"
              onChange={(e) => { uploadFiles(e.target.files); e.target.value = ''; }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={loading || uploading}
              className="flex h-[44px] w-[36px] shrink-0 items-center justify-center border transition hover:border-[#FF4D1C] hover:text-[#FF4D1C]"
              style={{ borderColor: 'var(--sd-rule-soft)', color: 'var(--sd-ink-muted)' }}
              title="Attach image, PDF, doc, CSV, or media (or drag & drop / Ctrl+V)"
            >
              <Paperclip className="h-4 w-4" />
            </button>
            <textarea
              ref={inputRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                  e.preventDefault();
                  sendQuestion(input);
                }
              }}
              placeholder={
                uploading
                  ? 'Uploading attachment...'
                  : isMobileApp
                    ? 'Ask about benchmarks, news, markets, or search the web...'
                    : 'Ask anything, search the web, paste an image (Ctrl+V)...'
              }
              className="min-w-0 flex-1 resize-none border bg-transparent px-2.5 py-2 text-[12px] outline-none focus:border-[#FF4D1C]"
              style={{ borderColor: 'var(--sd-rule-soft)' }}
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading || uploading || (!input.trim() && attachments.length === 0)}
              className="keycap-orange h-[44px] shrink-0 px-3 font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
              title="Send to local Antigravity"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
          <div
            className="mt-1.5 flex flex-wrap items-center justify-between gap-1 font-mono text-[8.5px] uppercase tracking-[0.1em]"
            style={{ color: 'var(--sd-ink-muted)' }}
          >
            <span>
              {isMobileApp
                ? 'Gemini AI · Web Search · Code · URL Context'
                : 'Full agy.exe · Web + MCP + Images · Ctrl+V paste'}
            </span>
            {!isMobileApp && <span>Ctrl+K · Esc</span>}
          </div>
        </form>
      </aside>

      <dialog
        ref={lightboxRef}
        onClick={(e) => { if (e.target === lightboxRef.current) setLightbox(null); }}
        onClose={() => setLightbox(null)}
        className="max-h-[90vh] max-w-[90vw] border bg-[#0E0E0D] p-2 text-[#F4F1EA] backdrop:bg-black/80"
        style={{ borderColor: '#35322E' }}
      >
        {lightbox && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-4 border-b border-[#2E2C28] pb-1.5 font-mono text-[10px]">
              <span className="truncate">{lightbox.alt || 'Image preview'}</span>
              <div className="flex items-center gap-2">
                <a
                  href={lightbox.src}
                  download={sanitizeDownloadName(lightbox.alt)}
                  className="inline-flex items-center gap-1 hover:text-[#FF4D1C]"
                >
                  <Download className="h-3.5 w-3.5" /> Save
                </a>
                <button type="button" onClick={() => setLightbox(null)} className="hover:text-[#FF4D1C]">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <img src={lightbox.src} alt={lightbox.alt} className="max-h-[80vh] max-w-[85vw] object-contain" />
          </div>
        )}
      </dialog>
    </div>
  );
});

export default AiAssistantDrawer;
