import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X, Send, Trash2, Copy, Check, Terminal } from 'lucide-react';

const QUICK_PROMPTS = [
  'Which Top 10 AI model is the best value right now?',
  "What is the #1 tech story I shouldn't miss today?",
  'Summarize how my stocks (incl. ANT, ALV.DE, SIE.DE, SAP.DE) & crypto are moving',
  'Compare the #1 Artificial Analysis model vs #1 LMArena model'
];

function renderInline(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) {
      return (
        <strong key={i} className="font-bold" style={{ color: 'var(--sd-ink)' }}>
          {p.slice(2, -2)}
        </strong>
      );
    }
    if (p.startsWith('`') && p.endsWith('`')) {
      return (
        <code
          key={i}
          className="rounded-[2px] px-1 py-0.5 font-mono text-[10.5px]"
          style={{ backgroundColor: 'var(--sd-surface-alt)', color: 'var(--sd-ink)' }}
        >
          {p.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

function SafeMarkdown({ text }) {
  const lines = String(text || '').split(/\r?\n/);
  const blocks = [];
  let bullets = [];

  const flushBullets = (keyBase) => {
    if (bullets.length > 0) {
      blocks.push(
        <ul key={`ul-${keyBase}`} className="my-1.5 space-y-1">
          {bullets.map((b, bi) => (
            <li key={bi} className="flex items-start gap-2 text-[12px] leading-[1.45]">
              <span className="mt-[7px] h-1 w-1 shrink-0 bg-[#FF4D1C]" />
              <span>{renderInline(b)}</span>
            </li>
          ))}
        </ul>
      );
      bullets = [];
    }
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flushBullets(idx);
      return;
    }
    if (/^[-*•]\s+/.test(line)) {
      bullets.push(line.replace(/^[-*•]\s+/, ''));
    } else if (/^#{1,3}\s+/.test(line)) {
      flushBullets(idx);
      blocks.push(
        <div
          key={`h-${idx}`}
          className="mt-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[#FF4D1C]"
        >
          {line.replace(/^#{1,3}\s+/, '')}
        </div>
      );
    } else {
      flushBullets(idx);
      blocks.push(
        <p key={`p-${idx}`} className="my-1 text-[12.5px] leading-[1.48]">
          {renderInline(line)}
        </p>
      );
    }
  });
  flushBullets('end');
  return <div style={{ color: 'var(--sd-ink-secondary)' }}>{blocks}</div>;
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
  aiModelsInfo = { defaultModel: 'Orchestrator', models: [] }
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const copyTimerRef = useRef(null);
  const focusTimerRef = useRef(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
  }, []);

  const labelForModel = (id) => {
    if (!id) return `Default (${aiModelsInfo?.defaultModel || 'Orchestrator'})`;
    const found = (aiModelsInfo?.models || []).find((m) => m.id === id);
    return found ? found.label : id;
  };

  useEffect(() => {
    if (open) {
      if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const sendQuestion = useCallback(async (rawQuestion) => {
    const q = String(rawQuestion || '').trim();
    if (!q || loading) return;
    setError(null);
    setInput('');

    const prior = messagesRef.current;
    const userMsg = { id: `u-${Date.now()}`, role: 'user', text: q, at: new Date().toISOString() };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const api = window.signalDeck;
      if (!api?.askAI) {
        throw new Error('Local Antigravity IPC bridge unavailable.');
      }
      const res = await api.askAI({
        question: q,
        model: selectedModel || '',
        history: prior.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        screenContext
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          model: res.model || selectedModel,
          durationMs: res.durationMs,
          engine: res.engine,
          at: res.answeredAt
        }
      ]);
    } catch (err) {
      setError(err?.message || 'Failed querying local Antigravity.');
    } finally {
      setLoading(false);
    }
  }, [loading, selectedModel, screenContext]);

  useEffect(() => {
    if (open && pendingPrompt && !loading) {
      const q = pendingPrompt;
      onClearPendingPrompt?.();
      sendQuestion(q);
    }
  }, [open, pendingPrompt, loading, onClearPendingPrompt, sendQuestion]);

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="flex-1 bg-black/45" onClick={onClose} />
      <aside
        className="sd-contain-widget flex h-full w-full max-w-[440px] flex-col border-l-2 shadow-2xl"
        style={{
          backgroundColor: 'var(--sd-drawer-bg)',
          borderColor: 'var(--sd-rule)',
          color: 'var(--sd-ink)'
        }}
      >
        {/* Matte-Carbon Hardware Header */}
        <div className="hw-deck flex items-center justify-between border-b border-[#2E2C28] px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 animate-led-blink rounded-full bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.85)]" />
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-[0.15em] text-[#F4F1EA]">
                Ask Antigravity // Local
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-[#9E988C]">
              <span className="border border-[#3A3731] bg-[#1F1E1B] px-1.5 py-0.5 text-[#10B981]">
                AGY.EXE
              </span>
              <span>AA {dataCounts?.aa || 0}</span>
              <span>·</span>
              <span>{dataCounts?.news || 0} NEWS</span>
              <span>·</span>
              <span>{dataCounts?.markets || 0} MKTS</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
                className="hw-key p-1.5"
                title="Clear chat"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button onClick={onClose} className="hw-key p-1.5" title="Close (Esc)">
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
            value={selectedModel || ''}
            onChange={(e) => onChangeModel?.(e.target.value)}
            className="min-w-0 flex-1 cursor-pointer border border-[#35322E] bg-[#171614] px-2 py-1 font-mono text-[10px] font-semibold text-[#F4F1EA] outline-none focus:border-[#FF4D1C]"
            title="Select local agy.exe model (also used for news summaries & hourly brief)"
          >
            <option value="">Default ({aiModelsInfo?.defaultModel || 'Orchestrator'})</option>
            {(aiModelsInfo?.models || []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {/* Messages Stream */}
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && !loading && (
            <div className="space-y-4">
              <div
                className="border-l-2 border-[#FF4D1C] px-3 py-2"
                style={{ backgroundColor: 'var(--sd-accent-soft)' }}
              >
                <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.12em] text-[#FF4D1C]">
                  <Terminal className="h-3 w-3" />
                  100% Local Screen Copilot
                </div>
                <p className="mt-1 text-[12px] leading-[1.45]" style={{ color: 'var(--sd-ink-secondary)' }}>
                  Ask anything about the live Artificial Analysis Top 10, LMArena Elo, stocks (incl. <strong className="font-semibold">ANT, ALV.DE, SIE.DE, SAP.DE</strong>), crypto, or today&apos;s news dispatches. Powered solely by your local <code className="font-mono text-[10.5px]">agy.exe</code>.
                </p>
              </div>

              <div>
                <div
                  className="mb-2 font-mono text-[9px] font-bold uppercase tracking-[0.14em]"
                  style={{ color: 'var(--sd-ink-muted)' }}
                >
                  Quick Questions
                </div>
                <div className="space-y-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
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
                className="ml-6 border px-3 py-2 text-[12.5px] font-medium"
                style={{
                  borderColor: 'var(--sd-rule)',
                  backgroundColor: 'var(--sd-surface)'
                }}
              >
                <div
                  className="mb-0.5 font-mono text-[8.5px] uppercase tracking-[0.12em]"
                  style={{ color: 'var(--sd-ink-muted)' }}
                >
                  You
                </div>
                {m.text}
              </div>
            ) : (
              <div
                key={m.id}
                className="mr-2 border border-l-[3px] border-l-[#FF4D1C] px-3 py-2.5"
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
                  <span className="font-bold text-[#FF4D1C]">
                    Antigravity{m.model ? ` · ${labelForModel(m.model)}` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    {m.durationMs && (
                      <span className="tabular-nums">{(m.durationMs / 1000).toFixed(1)}s</span>
                    )}
                    <button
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
                <SafeMarkdown text={m.text} />
              </div>
            )
          )}

          {loading && (
            <div
              className="flex items-center gap-2.5 border border-l-[3px] px-3 py-2.5 font-mono text-[10.5px]"
              style={{
                borderColor: 'var(--sd-rule-soft)',
                borderLeftColor: '#10B981',
                backgroundColor: 'var(--sd-surface)'
              }}
            >
              <span className="h-2 w-2 animate-ping rounded-full bg-[#10B981]" />
              <span>Local agy.exe analyzing your screen...</span>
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
          className="border-t p-3"
          style={{ borderColor: 'var(--sd-rule)', backgroundColor: 'var(--sd-surface)' }}
        >
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendQuestion(input);
                }
              }}
              placeholder="Ask about any model, stock, crypto, or story on screen... (Enter to send)"
              className="flex-1 resize-none border bg-transparent px-2.5 py-2 text-[12px] outline-none focus:border-[#FF4D1C]"
              style={{ borderColor: 'var(--sd-rule-soft)' }}
              disabled={loading}
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="keycap-orange h-[44px] px-3 font-mono text-[10px] font-bold uppercase tracking-[0.1em]"
              title="Send to local Antigravity"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
          <div
            className="mt-1.5 flex items-center justify-between font-mono text-[8.5px] uppercase tracking-[0.1em]"
            style={{ color: 'var(--sd-ink-muted)' }}
          >
            <span>Runs locally via agy.exe · Zero API keys</span>
            <span>Ctrl+K toggle · Esc close</span>
          </div>
        </form>
      </aside>
    </div>
  );
});

export default AiAssistantDrawer;
