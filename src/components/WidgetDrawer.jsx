import React, { useState } from 'react';
import { X, Sun, Moon, Bell, BellOff, Clock, KeyRound } from 'lucide-react';
import { isNativeMobile } from '../lib/mobileHttp';
import { getMobileAiSettings, saveMobileAiSettings } from '../lib/mobileBridge';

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

  if (!open) return null;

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
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="flex-1 bg-black/45" onClick={onClose} />
      <aside
        className="sd-contain-widget flex h-full w-full max-w-[340px] flex-col border-l-2 shadow-2xl"
        style={{
          backgroundColor: 'var(--sd-drawer-bg)',
          borderColor: 'var(--sd-rule)',
          color: 'var(--sd-ink)'
        }}
      >
        <div
          className="rule-double-b flex items-center justify-between px-4 py-3"
          style={{ borderColor: 'var(--sd-rule)' }}
        >
          <div>
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em]">
              Control Deck
            </div>
            <div
              className="font-mono text-[9px] uppercase tracking-[0.1em]"
              style={{ color: 'var(--sd-ink-muted)' }}
            >
              Theme, Widgets & Scheduler
            </div>
          </div>
          <button onClick={onClose} className="keycap-btn p-1.5">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
          {/* Theme */}
          <div>
            <div className="mb-2 font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#FF4D1C]">
              Surface Theme
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onUpdateConfig({ theme: 'broadsheet' })}
                className={`flex items-center justify-center gap-1.5 border py-2 font-mono text-[10px] font-bold uppercase tracking-[0.1em] transition ${
                  !isCarbon
                    ? 'border-[#151412] bg-[#151412] text-[#F4F1EA]'
                    : 'opacity-65 hover:opacity-100'
                }`}
                style={isCarbon ? { borderColor: 'var(--sd-rule-soft)' } : undefined}
              >
                <Sun className="h-3.5 w-3.5" />
                Broadsheet
              </button>
              <button
                onClick={() => onUpdateConfig({ theme: 'carbon' })}
                className={`flex items-center justify-center gap-1.5 border py-2 font-mono text-[10px] font-bold uppercase tracking-[0.1em] transition ${
                  isCarbon
                    ? 'border-[#FF4D1C] bg-[#FF4D1C] text-[#0F0F0E]'
                    : 'opacity-65 hover:opacity-100'
                }`}
                style={!isCarbon ? { borderColor: 'var(--sd-rule-soft)' } : undefined}
              >
                <Moon className="h-3.5 w-3.5" />
                Carbon
              </button>
            </div>
          </div>

          {/* Player Dock Placement */}
          <div className="sd-desktop-only">
            <div className="mb-2 font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#FF4D1C]">
              Docked Player Side
            </div>
            <div className="grid grid-cols-2 gap-2">
              {['left', 'right'].map((side) => {
                const active = (config?.media?.dockSide || 'right') === side;
                return (
                  <button
                    key={side}
                    onClick={() => onUpdateConfig({ media: { dockSide: side } })}
                    className={`border py-2 font-mono text-[10px] font-bold uppercase tracking-[0.1em] transition ${
                      active
                        ? 'border-[#FF4D1C] bg-[#FF4D1C] text-[#FAF7F0]'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                    style={!active ? { borderColor: 'var(--sd-rule-soft)' } : undefined}
                  >
                    Dock {side}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Floating Desktop Widgets */}
          <div className="sd-desktop-only">
            <div className="mb-2 font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#FF4D1C]">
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
                return (
                  <div
                    key={item.id}
                    className="border p-2.5"
                    style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[12px] font-semibold">{item.label}</div>
                        <div className="font-mono text-[9px]" style={{ color: 'var(--sd-ink-muted)' }}>
                          {item.desc}
                        </div>
                      </div>
                      <button
                        onClick={() => onToggleFloating(item.id, !entry.enabled)}
                        className={`px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.1em] ${
                          entry.enabled
                            ? 'bg-[#FF4D1C] text-[#FAF7F0]'
                            : 'border opacity-60'
                        }`}
                        style={!entry.enabled ? { borderColor: 'var(--sd-rule-soft)' } : undefined}
                      >
                        {entry.enabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 font-mono text-[9px]">
                      <span style={{ color: 'var(--sd-ink-muted)' }}>OPACITY</span>
                      <input
                        type="range"
                        min="0.5"
                        max="1"
                        step="0.02"
                        value={entry.opacity ?? 0.96}
                        onChange={(e) =>
                          onUpdateConfig({
                            floatingWidgets: { [item.id]: { opacity: parseFloat(e.target.value) } }
                          })
                        }
                        className="flex-1 accent-[#FF4D1C]"
                      />
                      <span className="w-8 text-right tabular-nums">
                        {Math.round((entry.opacity ?? 0.96) * 100)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* In-App Modules */}
          <div>
            <div className="mb-2 font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#FF4D1C]">
              In-App Modules
            </div>
            <div className="divide-y border" style={{ borderColor: 'var(--sd-rule-soft)' }}>
              {IN_APP_WIDGETS.map((item) => {
                const enabled = w[item.id] !== false;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5"
                    style={{
                      backgroundColor: 'var(--sd-surface)',
                      borderColor: 'var(--sd-rule-faint)'
                    }}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-semibold">{item.label}</div>
                      <div className="truncate font-mono text-[9px]" style={{ color: 'var(--sd-ink-muted)' }}>
                        {item.desc}
                      </div>
                    </div>
                    <button
                      onClick={() => onToggleInApp(item.id, !enabled)}
                      className={`shrink-0 px-2 py-1 font-mono text-[9px] font-bold uppercase tracking-[0.1em] ${
                        enabled ? 'bg-[#151412] text-[#F4F1EA]' : 'border opacity-55'
                      }`}
                      style={!enabled ? { borderColor: 'var(--sd-rule-soft)' } : undefined}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Local AI Model (agy.exe) */}
          <div>
            <div className="mb-2 font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#FF4D1C]">
              {showMobileAi ? 'AI Model // Gemini API' : 'AI Model // agy.exe'}
            </div>
            <select
              value={selectModelValue}
              onChange={(e) => onUpdateConfig({ aiModel: e.target.value })}
              className="w-full cursor-pointer border px-2.5 py-2 font-mono text-[10.5px] font-semibold outline-none focus:border-[#FF4D1C]"
              style={{
                borderColor: 'var(--sd-rule-soft)',
                backgroundColor: 'var(--sd-surface)',
                color: 'var(--sd-ink)'
              }}
              title="Used for Ask AGY copilot, news summarization, and hourly brief"
            >
              {modelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            {showMobileAi && (
              <div className="mt-2.5 space-y-2 border p-2.5" style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}>
                <div className="flex items-center gap-1.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em]">
                  <KeyRound className="h-3 w-3 text-[#10B981]" />
                  <span>AI Connection (Optional)</span>
                </div>
                <input
                  type="url"
                  value={aiSettings.aiProxyUrl || ''}
                  onChange={(e) => {
                    const next = saveMobileAiSettings({ aiProxyUrl: e.target.value });
                    setAiSettings(next);
                  }}
                  placeholder="Tailscale Toprak AI URL (https://toprak.tail4c4803.ts.net:8443/v1)"
                  className="w-full border px-2 py-1.5 font-mono text-[11px] outline-none focus:border-[#FF4D1C]"
                  style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)', color: 'var(--sd-ink)' }}
                />
                <input
                  type="password"
                  value={aiSettings.aiProxyToken || ''}
                  onChange={(e) => {
                    const next = saveMobileAiSettings({ aiProxyToken: e.target.value });
                    setAiSettings(next);
                  }}
                  placeholder="Proxy Bearer Token (AI_SERVER_API_KEY)"
                  className="w-full border px-2 py-1.5 font-mono text-[11px] outline-none focus:border-[#FF4D1C]"
                  style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)', color: 'var(--sd-ink)' }}
                />
                <input
                  type="password"
                  value={aiSettings.geminiApiKey || ''}
                  onChange={(e) => {
                    const next = saveMobileAiSettings({ geminiApiKey: e.target.value });
                    setAiSettings(next);
                  }}
                  placeholder="Or Gemini API Key (BYOK)"
                  className="w-full border px-2 py-1.5 font-mono text-[11px] outline-none focus:border-[#FF4D1C]"
                  style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-bg)', color: 'var(--sd-ink)' }}
                />
                <div className="font-mono text-[8.5px] leading-snug" style={{ color: 'var(--sd-ink-muted)' }}>
                  Tokens &amp; keys are encrypted via Android Keystore (excluded from backups). Leave empty for keyless mode.
                </div>
              </div>
            )}
            <div className="mt-1 font-mono text-[8.5px] uppercase tracking-[0.08em]" style={{ color: 'var(--sd-ink-muted)' }}>
              Applies to Ask AGY, summaries &amp; hourly brief
            </div>
          </div>

          {/* Refresh Cadence */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 font-mono text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#FF4D1C]">
              <Clock className="h-3 w-3" />
              Auto-Refresh Interval
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {INTERVALS.map((mins) => {
                const active = (config?.refreshIntervalMinutes || 60) === mins;
                return (
                  <button
                    key={mins}
                    onClick={() => onUpdateConfig({ refreshIntervalMinutes: mins })}
                    className={`border py-1.5 font-mono text-[10px] font-bold ${
                      active ? 'border-[#FF4D1C] bg-[#FF4D1C] text-[#FAF7F0]' : 'opacity-70 hover:opacity-100'
                    }`}
                    style={!active ? { borderColor: 'var(--sd-rule-soft)' } : undefined}
                  >
                    {mins >= 60 ? `${mins / 60}H` : `${mins}M`}
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex items-center justify-between border px-3 py-2" style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}>
              <span className="font-mono text-[10px] uppercase tracking-[0.1em]">
                Background Sync
              </span>
              <button
                onClick={() => onUpdateConfig({ autoRefreshEnabled: !config?.autoRefreshEnabled })}
                className={`px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                  config?.autoRefreshEnabled ? 'bg-[#10B981] text-[#0E0E0D]' : 'border opacity-60'
                }`}
              >
                {config?.autoRefreshEnabled ? 'ACTIVE' : 'PAUSED'}
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between border px-3 py-2" style={{ borderColor: 'var(--sd-rule-soft)', backgroundColor: 'var(--sd-surface)' }}>
              <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em]">
                {config?.notificationsEnabled ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3 opacity-50" />}
                Alerts
              </span>
              <button
                onClick={() => onUpdateConfig({ notificationsEnabled: !config?.notificationsEnabled })}
                className={`px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                  config?.notificationsEnabled ? 'bg-[#151412] text-[#F4F1EA]' : 'border opacity-60'
                }`}
              >
                {config?.notificationsEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
});

export default WidgetDrawer;
