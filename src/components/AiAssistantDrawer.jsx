import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X, Send, Trash2, Copy, Check, Terminal, Paperclip, Globe, Square,
  FileText, ExternalLink, Download, ArrowDown, RotateCcw
} from 'lucide-react';
import StreamingMarkdown, {
  copyTextToClipboard,
  formatCopyLiveMessage,
  openLinkExternal
} from './StreamingMarkdown';
import { useAnimatedPresence } from '../lib/useAnimatedPresence';
import SignalSelect from './SignalSelect';

const QUICK_PROMPTS = [
  'Search the web: any major AI model releases in the last 48 hours?',
  'Which Top 10 AI model on screen is the best value right now?',
  'Check live analyst consensus on ANT, ALV.DE, SIE.DE, and SAP.DE',
  'Compare the #1 Artificial Analysis model vs #1 LMArena model'
];

const MAX_UPLOAD_MB = 15;
const STREAM_THROTTLE_MS = 35;

const DEFAULT_MODEL_ID = 'gemini-helium-low';
const FALLBACK_AI_MODELS = [
  { id: 'gemini-helium-low', label: 'Gemini Helium (Low)' },
  { id: 'gemini-helium-medium', label: 'Gemini Helium (Medium)' },
  { id: 'gemini-api:gemini-4-helium-medium', label: 'Gemini Helium (Medium) · API Backup' }
];
const VALID_MODEL_IDS = new Set(FALLBACK_AI_MODELS.map((m) => m.id));

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function sanitizeDownloadName(name) {
  return String(name || 'image.png').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64) || 'image.png';
}

const AssistantMessageCard = React.memo(function AssistantMessageCard({
  message,
  modelLabel,
  isStreaming = false,
  streamPhase = '',
  elapsedMs = 0,
  webEnabled = true,
  copied,
  copyLiveMsg,
  onCopy,
  onCancel,
  onOpenImage
}) {
  const hasText = Boolean(message.text);
  const accentColor = isStreaming ? '#10B981' : '#FF4D1C';

  return (
    <div
      className="sd-ai-msg-assistant mr-1 min-w-0 overflow-hidden border border-l-[3px] px-3 py-2.5 sm:mr-2"
      style={{
        borderColor: 'var(--sd-rule-soft)',
        borderLeftColor: accentColor,
        backgroundColor: 'var(--sd-surface)'
      }}
    >
      <div
        className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[9.5px] uppercase tracking-[0.1em]"
        style={{ color: 'var(--sd-ink-muted)' }}
      >
        <span className="truncate pr-1 font-bold sd-text-accent">
          Antigravity{modelLabel ? ` · ${modelLabel}` : ''}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          {isStreaming ? (
            <>
              <span className="tabular-nums">{(elapsedMs / 1000).toFixed(1)}s</span>
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex min-h-[24px] items-center gap-1 border border-[#DC2626]/60 px-1.5 py-0.5 text-[8.5px] font-bold uppercase text-[#DC2626] transition hover:bg-[#DC2626]/10"
                aria-label="Stop response generation"
              >
                <Square className="h-2 w-2 fill-current" aria-hidden="true" /> Stop
              </button>
            </>
          ) : (
            <>
              {message.webEnabled && (
                <Globe className="h-2.5 w-2.5 text-[#10B981]" title="Web & tools enabled" aria-label="Web tools enabled" />
              )}
              {message.durationMs != null && (
                <span className="tabular-nums">
                  {(message.durationMs / 1000).toFixed(1)}s
                  {message.firstTokenMs != null ? ` · 1st ${(message.firstTokenMs / 1000).toFixed(1)}s` : ''}
                </span>
              )}
              <span className="relative inline-flex items-center">
                <span className="sr-only" role="status" aria-live="polite">
                  {copyLiveMsg || ''}
                </span>
                <button
                  type="button"
                  onClick={() => onCopy(message.id, message.text)}
                  className="inline-flex min-h-[24px] min-w-[24px] items-center justify-center opacity-65 transition hover:text-[#FF4D1C] hover:opacity-100"
                  aria-label="Copy assistant response"
                  title="Copy answer"
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-[#10B981]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                </button>
              </span>
            </>
          )}
        </div>
      </div>

      {hasText ? (
        <StreamingMarkdown
          text={message.text}
          isStreaming={isStreaming}
          showCursor={isStreaming}
          onOpenImage={onOpenImage}
        />
      ) : (
        <div className="flex items-center gap-2 font-mono text-[10.5px] sd-text-positive">
          <span className="h-2 w-2 animate-ping rounded-full bg-[#10B981]" aria-hidden="true" />
          <span>{streamPhase || (webEnabled ? 'Researching & running tools…' : 'Analyzing snapshot…')}</span>
        </div>
      )}

      {!isStreaming && message.sources?.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1 border-t pt-2" style={{ borderColor: 'var(--sd-rule-soft)' }}>
          {message.sources.slice(0, 6).map((s) => (
            <a
              key={s.url}
              href={s.url}
              onClick={(e) => openLinkExternal(e, s.url)}
              className="inline-flex max-w-full items-center gap-1 border px-1.5 py-0.5 font-mono text-[9px] transition hover:border-[#FF4D1C] hover:text-[#FF4D1C]"
              style={{ borderColor: 'var(--sd-rule-soft)', color: 'var(--sd-ink-muted)' }}
              title={s.url}
            >
              <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{s.title}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
});

const UserMessageCard = React.memo(function UserMessageCard({ message, onOpenImage }) {
  return (
    <div
      className="ml-4 min-w-0 border px-3 py-2 text-[12.5px] font-medium sm:ml-6"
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
      {message.attachments?.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1.5">
          {message.attachments.map((att) =>
            att.isImage ? (
              <img
                key={att.id}
                src={att.url}
                alt={att.name}
                onClick={() => onOpenImage({ src: att.url, alt: att.name })}
                className="h-16 w-16 cursor-zoom-in rounded-[2px] border object-cover"
                style={{ borderColor: 'var(--sd-rule-soft)' }}
              />
            ) : (
              <span
                key={att.id}
                className="inline-flex items-center gap-1 border px-2 py-1 font-mono text-[9.5px]"
                style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface-alt)' }}
              >
                <FileText className="h-3 w-3 text-[#FF4D1C]" aria-hidden="true" />
                {att.name}
              </span>
            )
          )}
        </div>
      )}
      <div className="whitespace-pre-wrap leading-[1.45]">{message.text}</div>
    </div>
  );
});

const AiAssistantDrawer = React.memo(function AiAssistantDrawer({
  open,
  onClose,
  pendingPrompt,
  onClearPendingPrompt,
  screenContext,
  dataCounts,
  selectedModel = '',
  onChangeModel,
  aiModelsInfo = { defaultModel: DEFAULT_MODEL_ID, models: [] }
}) {
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState('');
  const [webEnabled, setWebEnabled] = useState(true);
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [renderedLightbox, setRenderedLightbox] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamPhase, setStreamPhase] = useState('');
  const [streamText, setStreamText] = useState('');
  const [streamMsgId, setStreamMsgId] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState(null);
  const [failedRetry, setFailedRetry] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [copyLiveMsg, setCopyLiveMsg] = useState('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const scrollRef = useRef(null);
  const panelRef = useRef(null);
  const prevFocusRef = useRef(null);
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  const lightboxRef = useRef(null);
  const lightboxClearTimerRef = useRef(null);
  const copyTimerRef = useRef(null);
  const focusTimerRef = useRef(null);
  const { mounted, state: drawerState } = useAnimatedPresence(open, 210);
  const { mounted: scrollBtnMounted, state: scrollBtnState } = useAnimatedPresence(showScrollBottom, 160);
  const { mounted: dragOverlayMounted, state: dragOverlayState } = useAnimatedPresence(dragOver, 140);
  const messagesRef = useRef(messages);
  const activeReqRef = useRef('');
  const streamMsgIdRef = useRef('');
  const streamTextRef = useRef('');
  const streamTimerRef = useRef(0);
  const streamRafRef = useRef(0);
  const streamLastPaintRef = useRef(0);
  const streamFirstPaintedRef = useRef(false);
  const cancelledRef = useRef(false);
  const stickRef = useRef(true);
  messagesRef.current = messages;

  const isNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  }, []);

  const scrollToBottom = useCallback((behavior = 'auto') => {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = true;
    setShowScrollBottom(false);
    if (behavior === 'smooth' && typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  const handleScroll = useCallback(() => {
    const near = isNearBottom();
    stickRef.current = near;
    setShowScrollBottom((prev) => (prev === !near ? prev : !near));
  }, [isNearBottom]);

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
    if (lightboxClearTimerRef.current) clearTimeout(lightboxClearTimerRef.current);
    if (streamTimerRef.current) clearTimeout(streamTimerRef.current);
    if (streamRafRef.current) cancelAnimationFrame(streamRafRef.current);
  }, []);

  const flushStreamPaint = useCallback(() => {
    if (streamTimerRef.current) {
      clearTimeout(streamTimerRef.current);
      streamTimerRef.current = 0;
    }
    if (streamRafRef.current) {
      cancelAnimationFrame(streamRafRef.current);
      streamRafRef.current = 0;
    }
    streamLastPaintRef.current = performance.now();
    setStreamText(streamTextRef.current);
  }, []);

  const scheduleStreamPaint = useCallback(() => {
    // 0 ms first-token flush so formatting appears immediately
    if (!streamFirstPaintedRef.current) {
      streamFirstPaintedRef.current = true;
      flushStreamPaint();
      return;
    }
    const elapsed = performance.now() - streamLastPaintRef.current;
    const wait = Math.max(0, STREAM_THROTTLE_MS - elapsed);
    const queueRafPaint = () => {
      streamTimerRef.current = 0;
      if (streamRafRef.current) return;
      streamRafRef.current = requestAnimationFrame(() => {
        streamRafRef.current = 0;
        streamLastPaintRef.current = performance.now();
        setStreamText(streamTextRef.current);
      });
    };
    if (wait === 0) {
      if (streamTimerRef.current) {
        clearTimeout(streamTimerRef.current);
        streamTimerRef.current = 0;
      }
      queueRafPaint();
    } else if (!streamTimerRef.current && !streamRafRef.current) {
      streamTimerRef.current = window.setTimeout(queueRafPaint, wait);
    }
  }, [flushStreamPaint]);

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
    if (lightboxClearTimerRef.current) {
      clearTimeout(lightboxClearTimerRef.current);
      lightboxClearTimerRef.current = null;
    }
    const dlg = lightboxRef.current;
    if (lightbox) {
      setRenderedLightbox(lightbox);
      if (dlg && !dlg.open) dlg.showModal();
    } else {
      if (dlg && dlg.open) dlg.close();
      lightboxClearTimerRef.current = setTimeout(() => {
        lightboxClearTimerRef.current = null;
        setRenderedLightbox(null);
      }, 190);
    }
  }, [lightbox]);

  const labelForModel = useCallback((id) => {
    const modelList = aiModelsInfo?.models?.length ? aiModelsInfo.models : FALLBACK_AI_MODELS;
    const norm = modelList.some((m) => m.id === id)
      ? id
      : (VALID_MODEL_IDS.has(id) ? id : DEFAULT_MODEL_ID);
    const found = modelList.find((m) => m.id === norm) || FALLBACK_AI_MODELS.find((m) => m.id === norm);
    return found ? found.label : 'Gemini Helium (Low)';
  }, [aiModelsInfo?.models]);

  useEffect(() => {
    if (open) {
      prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => inputRef.current?.focus(), 60);
      warmEngine(false);
    } else {
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
      setDragOver(false);
      setLightbox((cur) => (cur ? null : cur));
      if (prevFocusRef.current && panelRef.current?.contains(document.activeElement)) {
        prevFocusRef.current.focus({ preventScroll: true });
      }
    }
  }, [open, warmEngine]);

  // Smart auto-scroll: follow bottom ONLY when user is near bottom (never fight scrolling up)
  useEffect(() => {
    if (!stickRef.current) return;
    const raf = requestAnimationFrame(() => {
      if (stickRef.current && scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
    return () => cancelAnimationFrame(raf);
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

  const sendQuestion = useCallback(async (rawQuestion, opts = {}) => {
    const q = String(rawQuestion || '').trim();
    const isRetry = Boolean(opts.isRetry);
    const currentAttachments = isRetry ? (opts.attachments || []) : attachments;
    if ((!q && currentAttachments.length === 0) || loading || uploading) return;

    setError(null);
    setFailedRetry(null);
    if (!isRetry) {
      setInput('');
      setAttachments([]);
    }

    const prior = messagesRef.current;
    const questionText = q || 'Analyze attached file(s).';
    const requestId = `sd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const assistantMsgId = `a-${requestId}`;

    activeReqRef.current = requestId;
    streamMsgIdRef.current = assistantMsgId;
    cancelledRef.current = false;
    streamTextRef.current = '';
    streamFirstPaintedRef.current = false;
    streamLastPaintRef.current = 0;
    if (streamTimerRef.current) { clearTimeout(streamTimerRef.current); streamTimerRef.current = 0; }
    if (streamRafRef.current) { cancelAnimationFrame(streamRafRef.current); streamRafRef.current = 0; }

    stickRef.current = true;
    setShowScrollBottom(false);
    setStreamMsgId(assistantMsgId);
    setStreamText('');
    setStreamPhase(webEnabled ? 'Warming & thinking...' : 'Analyzing snapshot...');

    if (!isRetry) {
      const userMsg = {
        id: `u-${requestId}`,
        role: 'user',
        text: questionText,
        attachments: currentAttachments,
        at: new Date().toISOString()
      };
      setMessages((prev) => [...prev, userMsg]);
    }
    setLoading(true);
    const startedAt = performance.now();

    try {
      const api = window.signalDeck;
      if (!api?.askAI) {
        throw new Error('Local Antigravity IPC bridge unavailable.');
      }
      const res = await api.askAI({
        requestId,
        question: questionText,
        model: selectedModel || '',
        conversationId,
        attachments: currentAttachments,
        webEnabled,
        history: prior.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        screenContext
      });
      if (res.conversationId) setConversationId(res.conversationId);
      // Use the EXACT same id as the in-flight streaming message -> zero DOM remount & zero flash!
      const finalId = streamMsgIdRef.current || assistantMsgId;
      const finalAnswer = res.answer || streamTextRef.current;
      setMessages((prev) => [
        ...prev,
        {
          id: finalId,
          role: 'assistant',
          text: finalAnswer,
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
          const finalId = streamMsgIdRef.current || assistantMsgId;
          setMessages((prev) => [
            ...prev,
            {
              id: finalId,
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
        setFailedRetry({ question: questionText, attachments: currentAttachments });
      }
    } finally {
      if (streamTimerRef.current) { clearTimeout(streamTimerRef.current); streamTimerRef.current = 0; }
      if (streamRafRef.current) { cancelAnimationFrame(streamRafRef.current); streamRafRef.current = 0; }
      activeReqRef.current = '';
      streamMsgIdRef.current = '';
      streamTextRef.current = '';
      setStreamMsgId('');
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

  const handleCancel = useCallback(async () => {
    cancelledRef.current = true;
    try {
      await window.signalDeck?.cancelAI?.();
    } catch {}
  }, []);

  const handleCopy = useCallback(async (id, text) => {
    const ok = await copyTextToClipboard(text);
    setCopiedId(ok ? id : null);
    setCopyLiveMsg(formatCopyLiveMessage(ok));
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedId(null);
      setCopyLiveMsg('');
    }, 1600);
  }, []);

  const renderedMessages = useMemo(() => {
    if (!loading) return messages;
    return [
      ...messages,
      {
        id: streamMsgId || 'a-streaming',
        role: 'assistant',
        text: streamText,
        model: selectedModel,
        webEnabled,
        isStreaming: true
      }
    ];
  }, [messages, loading, streamMsgId, streamText, selectedModel, webEnabled]);

  if (!mounted) return null;

  const isClosing = drawerState === 'closing';
  const isMobileApp =
    typeof document !== 'undefined' &&
    ['android', 'ios'].includes(document.documentElement.dataset.platform || '');
  const modelOptions = aiModelsInfo?.models?.length ? aiModelsInfo.models : FALLBACK_AI_MODELS;
  const selectModelValue = modelOptions.some((m) => m.id === selectedModel)
    ? selectedModel
    : (aiModelsInfo?.defaultModel && modelOptions.some((m) => m.id === aiModelsInfo.defaultModel)
        ? aiModelsInfo.defaultModel
        : modelOptions[0]?.id || DEFAULT_MODEL_ID);

  return (
    <div
      className="sd-drawer-root fixed inset-0 z-50 flex justify-end"
      data-state={drawerState}
      aria-hidden={isClosing || undefined}
    >
      <div
        className="sd-drawer-backdrop flex-1"
        data-state={drawerState}
        onClick={onClose}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        data-state={drawerState}
        className="sd-drawer-panel sd-ai-drawer sd-contain-widget relative flex h-[100dvh] max-h-[100dvh] w-full max-w-[500px] flex-col border-l-2 shadow-2xl"
        style={{
          backgroundColor: 'var(--sd-drawer-bg)',
          borderColor: 'var(--sd-rule)',
          color: 'var(--sd-ink)'
        }}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOver(false); }}
        onDrop={handleDrop}
        aria-label="Ask Antigravity AI Assistant"
      >
        {dragOverlayMounted && (
          <div
            data-state={dragOverlayState}
            className="sd-drop-overlay pointer-events-none absolute inset-0 z-20 flex items-center justify-center border-2 border-dashed border-[#FF4D1C] bg-black/75 font-mono text-[12px] font-bold uppercase tracking-[0.14em] text-[#F4F1EA]"
          >
            Drop images or files to attach
          </div>
        )}

        {/* Matte-Carbon Hardware Header */}
        <div className="hw-deck sd-drawer-header-pad flex flex-wrap items-center justify-between gap-2 border-b border-[#2E2C28] px-3 py-2.5 sm:px-4 sm:py-3">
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
              aria-pressed={webEnabled}
            >
              <Globe className="h-3 w-3" aria-hidden="true" />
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
                  setFailedRetry(null);
                  setAttachments([]);
                  setShowScrollBottom(false);
                  stickRef.current = true;
                  warmEngine(true);
                }}
                className="hw-key p-1.5"
                title="New chat (reset memory)"
                aria-label="New chat and clear conversation history"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="hw-key p-1.5"
              title="Close (Esc)"
              aria-label="Close AI assistant drawer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Model Picker Bar */}
        <div className="flex items-center gap-2 border-b border-[#2E2C28] bg-[#0C0C0B] px-3 py-2 sm:px-4">
          <label
            htmlFor="sd-ai-model-select"
            className="shrink-0 font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] text-[#8E897E]"
          >
            Model
          </label>
          <SignalSelect
            id="sd-ai-model-select"
            name="aiModel"
            value={selectModelValue}
            options={modelOptions.map((m) => ({ value: m.id, label: m.label }))}
            onChange={(val) => onChangeModel?.(val)}
            tone="dark"
            size="sm"
            suspended={!open}
            title="Select Gemini Helium (Low / Medium) or API Backup (also used for news summaries & hourly brief)"
            className="min-w-0 flex-1"
          />
        </div>

        {/* Messages Stream + Floating Jump-to-Latest Button */}
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="sd-ai-scroll flex-1 space-y-3 overflow-x-hidden overflow-y-auto px-3 py-3 sm:px-4 sm:py-4"
            role="log"
            aria-live="polite"
            aria-relevant="additions"
          >
            {renderedMessages.length === 0 && (
              <div className="space-y-4">
              <div
                className="border-l-2 border-[#FF4D1C] px-3 py-2.5"
                style={{ backgroundColor: 'var(--sd-accent-soft)' }}
              >
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.11em] sd-text-accent">
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  {isMobileApp ? 'SignalDeck Mobile Copilot' : 'Full Desktop Antigravity Copilot'}
                </div>
                <p className="mt-1 text-[12.5px] leading-[1.5]" style={{ color: 'var(--sd-ink-secondary)' }}>
                  {isMobileApp
                    ? 'Ask about live benchmarks, headlines, or markets. Add your Gemini API key or proxy URL in Control Deck → AI Connection to enable live search, code execution, and URL reading.'
                    : 'Same tools as your Antigravity desktop app: live web search, MCP plugins, image generation, file/screenshot upload, and multi-turn memory — plus live context for Artificial Analysis, LMArena, markets & news.'}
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

            {renderedMessages.map((m) =>
              m.role === 'user' ? (
                <UserMessageCard key={m.id} message={m} onOpenImage={setLightbox} />
              ) : (
                <AssistantMessageCard
                  key={m.id}
                  message={m}
                  modelLabel={m.model ? labelForModel(m.model) : ''}
                  isStreaming={Boolean(m.isStreaming)}
                  streamPhase={streamPhase}
                  elapsedMs={elapsedMs}
                  webEnabled={webEnabled}
                  copied={copiedId === m.id}
                  copyLiveMsg={copiedId === m.id ? copyLiveMsg : ''}
                  onCopy={handleCopy}
                  onCancel={handleCancel}
                  onOpenImage={setLightbox}
                />
              )
            )}

            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 border px-3 py-2 font-mono text-[10.5px] sd-text-error"
                style={{ borderColor: 'var(--sd-error-text)', backgroundColor: 'rgba(220, 38, 38, 0.1)' }}
              >
                <span className="min-w-0 flex-1 break-words">{error}</span>
                {failedRetry && !loading && (
                  <button
                    type="button"
                    onClick={() => sendQuestion(failedRetry.question, { isRetry: true, attachments: failedRetry.attachments })}
                    className="inline-flex shrink-0 items-center gap-1 border px-2 py-0.5 text-[9px] font-bold uppercase transition hover:opacity-85"
                    style={{ borderColor: 'var(--sd-error-text)' }}
                  >
                    <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" /> Retry
                  </button>
                )}
              </div>
            )}
          </div>

          {scrollBtnMounted && (
            <button
              type="button"
              data-state={scrollBtnState}
              onClick={() => scrollToBottom('smooth')}
              className="sd-scroll-latest-btn"
              aria-label="Scroll to latest message"
            >
              <ArrowDown className="h-3 w-3" aria-hidden="true" />
              <span>{loading ? 'Live' : 'Latest'}</span>
            </button>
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
                    <FileText className="h-3.5 w-3.5 text-[#FF4D1C]" aria-hidden="true" />
                  )}
                  <div className="max-w-[120px] truncate">
                    <div className="truncate">{att.name}</div>
                    <div className="text-[8px] opacity-65">{formatBytes(att.size)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                    className="absolute top-0.5 right-0.5 opacity-60 hover:text-[#DC2626] hover:opacity-100"
                    aria-label={`Remove attachment ${att.name}`}
                    title="Remove"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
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
              aria-label="Attach files or images"
              title="Attach image, PDF, doc, CSV, or media (or drag & drop / Ctrl+V)"
            >
              <Paperclip className="h-4 w-4" aria-hidden="true" />
            </button>
            <label htmlFor="sd-ai-input" className="sr-only">
              Message to Antigravity
            </label>
            <textarea
              id="sd-ai-input"
              ref={inputRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (e.nativeEvent?.isComposing || e.keyCode === 229) return;
                  sendQuestion(input);
                }
              }}
              placeholder={
                uploading
                  ? 'Uploading attachment…'
                  : isMobileApp
                    ? 'Ask about benchmarks, news, markets, or search the web…'
                    : 'Ask anything, search the web, paste an image (Ctrl+V)…'
              }
              enterKeyHint="send"
              className="min-w-0 flex-1 resize-none border bg-transparent px-2.5 py-2 text-[12.5px] outline-none focus:border-[#FF4D1C]"
              style={{ borderColor: 'var(--sd-rule-soft)' }}
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading || uploading || (!input.trim() && attachments.length === 0)}
              className="keycap-orange h-[44px] shrink-0 px-3 font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
              aria-label="Send message to Antigravity"
              title="Send to local Antigravity"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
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
        onCancel={(e) => { e.stopPropagation(); setLightbox(null); }}
        className="sd-lightbox max-h-[90vh] max-w-[90vw] border bg-[#0E0E0D] p-2 text-[#F4F1EA]"
        style={{ borderColor: '#35322E' }}
      >
        {renderedLightbox && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-4 border-b border-[#2E2C28] pb-1.5 font-mono text-[10px]">
              <span className="truncate">{renderedLightbox.alt || 'Image preview'}</span>
              <div className="flex items-center gap-2">
                <a
                  href={renderedLightbox.src}
                  download={sanitizeDownloadName(renderedLightbox.alt)}
                  className="inline-flex items-center gap-1 transition-colors hover:text-[#FF4D1C]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" /> Save
                </a>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="transition-colors hover:text-[#FF4D1C]"
                  aria-label="Close image preview"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <img src={renderedLightbox.src} alt={renderedLightbox.alt} className="max-h-[80vh] max-w-[85vw] object-contain" />
          </div>
        )}
      </dialog>
    </div>
  );
});

export default AiAssistantDrawer;
