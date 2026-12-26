import React, { useEffect, useRef, useState } from 'react';
import { X, Sun, Moon, Bell, BellOff, Clock, KeyRound } from 'lucide-react';
import { isNativeMobile } from '../lib/mobileHttp';
import { getMobileAiSettings, saveMobileAiSettings } from '../lib/mobileBridge';
import { useAnimatedPresence } from '../lib/useAnimatedPresence';
import SignalSelect from './SignalSelect';
import SwitchToggle from './SwitchToggle';

const IN_APP_WIDGETS = [
  { id: 'media', label: 'TP-1 Sound & Vision Deck', desc: 'Spotify, YouTube Music, YouTube & Live SMTC' },
  { id: 'artificialAnalysis', label: 'Artificial Analysis Top 10 Deck', desc: 'Matrix, 5-axis radar & Pareto map' },
  { id: 'markets', label: 'Tech & Crypto Markets', desc: 'BTC, ETH, SOL, XRP + 14 equities' },
  { id: 'briefing', label: 'Antigravity Hourly Briefing', desc: 'Executive editorial lede & watch note' },
  { id: 'news', label: 'Zero-Click News Broadsheet', desc: 'Local agy.exe summaries & impact bullets' },
  { id: 'lmarena', label: 'LMArena Cross-Check', desc: 'Human-preference Elo rankings & deltas' },
  { id: 'modelDrops', label: 'Release Ledger', desc: 'Recent Epoch AI & OpenRouter model drops' }
];

const INTERVALS = [30, 60, 120, 360];
const FALLBACK_AI_MODELS = [
  { id: 'gemini-helium-low', label: 'Gemini Helium (Low)' },
  { id: 'gemini-helium-medium', label: 'Gemini Helium (Medium)' },
  { id: 'gemini-api:gemini-4-helium-medium', label: 'Gemini Helium (Medium) · API Backup' }
];

const WidgetDrawer = React.memo(function WidgetDrawer({
  open,
  config,
  onClose,
  onToggleInApp,
  onToggleFloating,
  onUpdateConfig,
  aiModelsInfo = { defaultModel: 'gemini-helium-low', models: [] }
}) {
  const [aiSettings, setAiSettings] = useState(() => (typeof getMobileAiSettings === 'function' ? getMobileAiSettings() : { geminiApiKey: '', aiProxyUrl: '' }));
  const { mounted, state } = useAnimatedPresence(open, 210);
  const panelRef = useRef(null);
  const prevFocusRef = useRef(null);

  useEffect(() => {
    if (open) {
      prevFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const t = window.setTimeout(() => {
        const closeBtn = panelRef.current?.querySelector('.sd-drawer-close');
        closeBtn?.focus({ preventScroll: true });
      }, 40);
      return () => window.clearTimeout(t);
    }
    if (prevFocusRef.current && panelRef.current?.contains(document.activeElement)) {
      prevFocusRef.current.focus({ preventScroll: true });
    }
    return undefined;
  }, [open]);

  if (!mounted) return null;

  const isClosing = state === 'closing';
  const w = config?.widgets || {};
  const fw = config?.floatingWidgets || {};
  const isCarbon = config?.theme === 'carbon';
  const showMobileAi = typeof isNativeMobile === 'function' && isNativeMobile();
  const modelOptions = aiModelsInfo?.models?.length ? aiModelsInfo.models : FALLBACK_AI_MODELS;
  const selectModelValue = modelOptions.some((m) => m.id === config?.aiModel)
    ? config.aiModel
    : (aiModelsInfo?.defaultModel && modelOptions.some((m) => m.id === aiModelsInfo.defaultModel)
        ? aiModelsInfo.defaultModel
        : modelOptions[0]?.id || 'gemini-helium-low');

  return (
    <div
      className="sd-drawer-root fixed inset-0 z-50 flex justify-end"
      data-state={state}
      aria-hidden={isClosing || undefined}
    >
      <div
        className="sd-drawer-backdrop flex-1"
        data-state={state}
        onClick={onClose}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Control Deck"
        data-state={state}
        className="sd-drawer-panel sd-contain-widget flex h-[100dvh] max-h-[100dvh] w-full max-w-[356px] flex-col border-l-2 shadow-2xl"
        style={{
          backgroundColor: 'var(--sd-drawer-bg)',
          borderColor: 'var(--sd-rule)',
          color: 'var(--sd-ink)'
        }}
      >
        <div
          className="rule-double-b sd-drawer-header-pad flex items-center justify-between px-4 py-3.5"
          style={{ borderColor: 'var(--sd-rule)' }}
        >
          <div>
            <div className="font-mono text-[11px] font-bold uppercase tracking-[0.14em]">
              Control Deck
            </div>
            <div
              className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em]"
              style={{ color: 'var(--sd-ink-muted)' }}
            >
              Theme, Modules &amp; Scheduler
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="sd-drawer-close keycap-btn h-9 w-9 p-0"
            aria-label="Close Control Deck"
            title="Close (Esc)"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4">
          {/* Theme */}
          <div>
            <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em] sd-text-accent">
              Surface Theme
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={!isCarbon}
                onClick={() => onUpdateConfig({ theme: 'broadsheet' })}
                className={`sd-press-chip flex min-h-[40px] items-center justify-center gap-1.5 border py-2 font-mono text-[10px] font-bold uppercase tracking-[0.09em] ${
                  !isCarbon
                    ? 'sd-chip-active'
                    : 'opacity-75 hover:opacity-100'
                }`}
                style={isCarbon ? { borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' } : undefined}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                Broadsheet
              </button>
              <button
                type="button"
                aria-pressed={isCarbon}
                onClick={() => onUpdateConfig({ theme: 'carbon' })}
                className={`sd-press-chip flex min-h-[40px] items-center justify-center gap-1.5 border py-2 font-mono text-[10px] font-bold uppercase tracking-[0.09em] ${
                  isCarbon
                    ? 'sd-accent-fill'
                    : 'opacity-75 hover:opacity-100'
                }`}
                style={!isCarbon ? { borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' } : undefined}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                Carbon
              </button>
            </div>
          </div>

          {/* Player Dock Placement */}
          <div className="sd-desktop-only">
            <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em] sd-text-accent">
              Docked Player Side
            </div>
            <div className="grid grid-cols-2 gap-2">
              {['left', 'right'].map((side) => {
                const active = (config?.media?.dockSide || 'right') === side;
                return (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateConfig({ media: { dockSide: side } })}
                    className={`sd-press-chip border py-2 font-mono text-[10px] font-bold uppercase tracking-[0.09em] ${
                      active
                        ? 'sd-accent-fill'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                    style={!active ? { borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' } : undefined}
                  >
                    Dock {side}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Floating Desktop Widgets */}
          <div className="sd-desktop-only">
            <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em] sd-text-accent">
              Floating Desktop Widgets
            </div>
            <div className="space-y-2.5">
              {[
                { id: 'media', label: 'TP-1 Media Turntable', desc: 'Spotify / YT Music / YouTube mini deck' },
                { id: 'benchmarks', label: 'Artificial Analysis Pulse', desc: 'Always-on-top IQ/Speed/Cost card' },
                { id: 'news', label: 'News Brief Index Card', desc: 'Cycling Antigravity summaries' },
                { id: 'markets', label: 'Markets Ticker Card', desc: 'Live BTC, ETH, SOL, XRP & 14 stocks' }
              ].map((item) => {
                const entry = fw[item.id] || { enabled: true, opacity: 0.96 };
                const pct = Math.round((entry.opacity ?? 0.96) * 100);
                return (
                  <div
                    key={item.id}
                    className="border p-3 transition-colors duration-150"
                    style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold">{item.label}</div>
                        <div className="font-mono text-[9.5px]" style={{ color: 'var(--sd-ink-muted)' }}>
                          {item.desc}
                        </div>
                      </div>
                      <SwitchToggle
                        checked={Boolean(entry.enabled)}
                        label={`Toggle ${item.label}`}
                        tone="accent"
                        onChange={(next) => onToggleFloating(item.id, next)}
                      />
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 font-mono text-[9.5px]">
                      <span style={{ color: 'var(--sd-ink-muted)' }}>Opacity</span>
                      <input
                        type="range"
                        min="0.5"
                        max="1"
                        step="0.02"
                        aria-label={`${item.label} opacity`}
                        value={entry.opacity ?? 0.96}
                        onChange={(e) =>
                          onUpdateConfig({
                            floatingWidgets: { [item.id]: { opacity: parseFloat(e.target.value) } }
                          })
                        }
                        className="sd-range flex-1"
                        style={{
                          '--attr-min': 0.5,
                          '--attr-max': 1,
                          '--control-value': entry.opacity ?? 0.96,
                          '--slider-track-color': 'var(--sd-rule-soft)',
                          '--slider-fill-color': 'var(--sd-accent)'
                        }}
                      />
                      <span className="w-8 text-right tabular-nums">
                        {pct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* In-App Modules */}
          <div>
            <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.12em] sd-text-accent">
              In-App Modules
            </div>
            <div className="divide-y border" style={{ borderColor: 'var(--sd-rule-soft)' }}>
              {IN_APP_WIDGETS.map((item) => {
                const enabled = w[item.id] !== false;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                    style={{
                      backgroundColor: 'var(--sd-surface)',
                      borderColor: 'var(--sd-rule-faint)'
                    }}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold">{item.label}</div>
                      <div className="truncate font-mono text-[9.5px]" style={{ color: 'var(--sd-ink-muted)' }}>
                        {item.desc}
                      </div>
                    </div>
                    <SwitchToggle
                      checked={enabled}
                      label={`Toggle ${item.label}`}
                      tone="ink"
                      onChange={(next) => onToggleInApp(item.id, next)}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Local AI Model (agy.exe) */}
          <div>
            <label
              htmlFor="sd-drawer-ai-model-select"
              className="mb-2 block font-mono text-[10px] font-bold uppercase tracking-[0.12em] sd-text-accent"
            >
              {showMobileAi ? 'AI Model // Gemini API' : 'AI Model // agy.exe'}
            </label>
            <SignalSelect
              id="sd-drawer-ai-model-select"
              name="aiModel"
              value={selectModelValue}
              options={modelOptions.map((m) => ({ value: m.id, label: m.label }))}
              onChange={(aiModel) => onUpdateConfig({ aiModel })}
              tone="surface"
              size="md"
              suspended={!open}
              title="Used for Ask AGY copilot, news summarization, and hourly brief"
              className="w-full"
            />
            {showMobileAi && (
              <div className="mt-2.5 space-y-2.5 border p-3" style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}>
                <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.1em]">
                  <KeyRound className="h-3.5 w-3.5 sd-text-positive" aria-hidden="true" />
                  <span>AI Connection (Optional)</span>
                </div>
                <input
                  type="url"
                  name="aiProxyUrl"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="Tailscale Toprak AI proxy URL"
                  value={aiSettings.aiProxyUrl || ''}
                  onChange={(e) => {
                    const next = saveMobileAiSettings({ aiProxyUrl: e.target.value });
                    setAiSettings(next);
                  }}
                  placeholder="https://your-host.ts.net:8443/v1…"
                  className="w-full border px-2.5 py-2 font-mono text-[11px] outline-none focus:border-[#FF4D1C]"
                  style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)', color: 'var(--sd-ink)' }}
                />
                <input
                  type="password"
                  name="aiProxyToken"
                  autoComplete="off"
                  aria-label="Proxy Bearer Token"
                  value={aiSettings.aiProxyToken || ''}
                  onChange={(e) => {
                    const next = saveMobileAiSettings({ aiProxyToken: e.target.value });
                    setAiSettings(next);
                  }}
                  placeholder="Proxy Bearer Token…"
                  className="w-full border px-2.5 py-2 font-mono text-[11px] outline-none focus:border-[#FF4D1C]"
                  style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)', color: 'var(--sd-ink)' }}
                />
                <input
                  type="password"
                  name="geminiApiKey"
                  autoComplete="off"
                  aria-label="Gemini API Key"
                  value={aiSettings.geminiApiKey || ''}
                  onChange={(e) => {
                    const next = saveMobileAiSettings({ geminiApiKey: e.target.value });
                    setAiSettings(next);
                  }}
                  placeholder="Or Gemini API Key (BYOK)…"
                  className="w-full border px-2.5 py-2 font-mono text-[11px] outline-none focus:border-[#FF4D1C]"
                  style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)', color: 'var(--sd-ink)' }}
                />
                <div className="font-mono text-[9.5px] leading-snug" style={{ color: 'var(--sd-ink-muted)' }}>
                  Encrypted via Android Keystore and excluded from backups. Leave blank for keyless browsing.
                </div>
              </div>
            )}
            <div className="mt-1.5 font-mono text-[9.5px]" style={{ color: 'var(--sd-ink-muted)' }}>
              Applies to Ask AGY, summaries &amp; hourly brief.
            </div>
          </div>

          {/* Refresh Cadence */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] sd-text-accent">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Auto-Refresh Interval</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {INTERVALS.map((mins) => {
                const active = (config?.refreshIntervalMinutes || 60) === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateConfig({ refreshIntervalMinutes: mins })}
                    className={`sd-press-chip min-h-[36px] border py-1.5 font-mono text-[10px] font-bold ${
                      active ? 'sd-accent-fill' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={!active ? { borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' } : undefined}
                  >
                    {mins >= 60 ? `${mins / 60}H` : `${mins}M`}
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex items-center justify-between border px-3 py-2.5" style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}>
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em]">
                Background Sync
              </span>
              <SwitchToggle
                checked={Boolean(config?.autoRefreshEnabled)}
                label="Toggle background sync"
                tone="positive"
                onChange={(next) => onUpdateConfig({ autoRefreshEnabled: next })}
              />
            </div>
            <div className="mt-2 flex items-center justify-between border px-3 py-2.5" style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}>
              <span className="flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em]">
                {config?.notificationsEnabled ? <Bell className="h-3.5 w-3.5" aria-hidden="true" /> : <BellOff className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />}
                <span>Alerts</span>
              </span>
              <SwitchToggle
                checked={Boolean(config?.notificationsEnabled)}
                label="Toggle alerts"
                tone="ink"
                onChange={(next) => onUpdateConfig({ notificationsEnabled: next })}
              />
            </div>
          </div>
        </div>

        {/* Clean Version & Shortcuts Footer */}
        <div
          className="sd-drawer-footer-pad flex items-center justify-between border-t px-4 py-2.5 font-mono text-[9.5px]"
          style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)', color: 'var(--sd-ink-muted)' }}
        >
          <span>SignalDeck v1.2.0</span>
          <span className="sd-desktop-only">Ctrl+K · Alt+1–5 · Esc</span>
        </div>
      </aside>
    </div>
  );
});

export default WidgetDrawer;
