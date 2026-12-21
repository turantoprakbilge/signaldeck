import React from 'react';
import {
  X,
  Sparkles,
  Trophy,
  Code2,
  ScatterChart,
  Newspaper,
  Rocket,
  Monitor,
  Clock,
  Bell,
  Power
} from 'lucide-react';

const IN_APP_WIDGETS = [
  { id: 'briefing', label: 'Antigravity Hourly Briefing', desc: 'Executive 3-bullet intelligence dispatch', icon: Sparkles },
  { id: 'lmarena', label: 'LMArena Frontier Leaderboard', desc: 'Live Elo rankings, deltas & lab filters', icon: Trophy },
  { id: 'swebench', label: 'SWE-bench Coding Arena', desc: 'Verified, Lite, Multilingual & Multimodal', icon: Code2 },
  { id: 'pareto', label: 'Intelligence vs. Cost Plot', desc: 'Interactive Pareto frontier scatter chart', icon: ScatterChart },
  { id: 'news', label: 'Zero-Click Tech & AI News', desc: 'Full agy-summarized feed with Signal Score', icon: Newspaper },
  { id: 'modelDrops', label: 'Frontier Model Radar', desc: 'Latest Epoch AI & OpenRouter releases', icon: Rocket }
];

const INTERVAL_OPTIONS = [
  { value: 30, label: '30m' },
  { value: 60, label: '1h' },
  { value: 120, label: '2h' },
  { value: 360, label: '6h' }
];

export default function WidgetDrawer({ open, onClose, config, onToggleInApp, onToggleFloating, onUpdateConfig }) {
  if (!open) return null;

  const widgets = config?.widgets || {};
  const floating = config?.floatingWidgets || {};

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        className="flex h-full w-[360px] flex-col border-l border-white/10 bg-obsidian-900/98 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 className="text-[15px] font-bold text-white">Widgets & Mission Control</h2>
            <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              All changes persist automatically
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Floating Desktop Widgets */}
          <section>
            <div className="mb-3 flex items-center gap-2">
              <Monitor className="h-3.5 w-3.5 text-signal-cyan" />
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-cyan-300">
                Floating Desktop Widgets
              </h3>
            </div>
            <div className="space-y-3">
              {[
                { key: 'benchmarks', title: 'Benchmark Pulse Widget', sub: 'Top 5 LMArena & SWE-bench always-on-top card' },
                { key: 'news', title: 'News Brief Flash Widget', sub: 'Cycling Antigravity headlines + why it matters' }
              ].map((fw) => {
                const cfg = floating[fw.key] || { enabled: true, opacity: 0.94 };
                return (
                  <div key={fw.key} className="rounded-xl border border-white/[0.08] bg-obsidian-800/70 p-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[13px] font-semibold text-slate-100">{fw.title}</div>
                        <div className="text-[11px] text-slate-400">{fw.sub}</div>
                      </div>
                      <button
                        onClick={() => onToggleFloating(fw.key, !cfg.enabled)}
                        className={`relative h-5 w-10 shrink-0 rounded-full transition ${
                          cfg.enabled ? 'bg-cyan-500' : 'bg-slate-700'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${
                            cfg.enabled ? 'left-5' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <span className="font-mono text-[10px] uppercase text-slate-400">Opacity</span>
                      <input
                        type="range"
                        min="0.5"
                        max="1"
                        step="0.02"
                        value={cfg.opacity ?? 0.94}
                        onChange={(e) =>
                          onUpdateConfig({
                            floatingWidgets: { [fw.key]: { opacity: parseFloat(e.target.value) } }
                          })
                        }
                        className="h-1 flex-1 cursor-pointer accent-cyan-400"
                      />
                      <span className="w-9 text-right font-mono text-[10px] tabular-nums text-slate-300">
                        {Math.round((cfg.opacity ?? 0.94) * 100)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* In-App Bento Widgets */}
          <section>
            <h3 className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-widest text-amber-300">
              In-App Bento Widgets
            </h3>
            <div className="space-y-2">
              {IN_APP_WIDGETS.map((w) => {
                const Icon = w.icon;
                const enabled = widgets[w.id] !== false;
                return (
                  <button
                    key={w.id}
                    onClick={() => onToggleInApp(w.id, !enabled)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                      enabled
                        ? 'border-white/12 bg-obsidian-800/80 hover:border-white/20'
                        : 'border-white/[0.05] bg-obsidian-950/60 opacity-60 hover:opacity-85'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`rounded-lg p-1.5 ${enabled ? 'bg-amber-500/15 text-amber-300' : 'bg-white/5 text-slate-500'}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-[12.5px] font-semibold text-slate-100">{w.label}</div>
                        <div className="text-[10.5px] text-slate-400">{w.desc}</div>
                      </div>
                    </div>
                    <div
                      className={`h-4 w-8 rounded-full transition ${
                        enabled ? 'bg-amber-500' : 'bg-slate-700'
                      } relative shrink-0`}
                    >
                      <span
                        className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition ${
                          enabled ? 'left-4' : 'left-0.5'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Scheduler & Notifications */}
          <section>
            <div className="mb-3 flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-emerald-400" />
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
                Auto-Refresh Scheduler
              </h3>
            </div>
            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-obsidian-800/70 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[12.5px] text-slate-200">Hourly Background Sync</span>
                <button
                  onClick={() => onUpdateConfig({ autoRefreshEnabled: !config?.autoRefreshEnabled })}
                  className={`relative h-5 w-10 rounded-full transition ${
                    config?.autoRefreshEnabled !== false ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${
                      config?.autoRefreshEnabled !== false ? 'left-5' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
              <div>
                <div className="mb-1.5 font-mono text-[10px] uppercase text-slate-400">Interval</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {INTERVAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => onUpdateConfig({ refreshIntervalMinutes: opt.value })}
                      className={`rounded-lg py-1.5 font-mono text-[11px] font-semibold transition ${
                        (config?.refreshIntervalMinutes || 60) === opt.value
                          ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40'
                          : 'bg-obsidian-950/70 text-slate-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-white/[0.06] pt-2.5">
                <div className="flex items-center gap-2 text-[12px] text-slate-300">
                  <Bell className="h-3.5 w-3.5 text-slate-400" />
                  <span>Desktop notifications</span>
                </div>
                <button
                  onClick={() => onUpdateConfig({ notificationsEnabled: !config?.notificationsEnabled })}
                  className={`relative h-5 w-10 rounded-full transition ${
                    config?.notificationsEnabled !== false ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${
                      config?.notificationsEnabled !== false ? 'left-5' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>
        </div>

        <div className="border-t border-white/[0.08] px-5 py-3">
          <button
            onClick={() => window.signalDeck?.windowControl('quit')}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 py-2 text-[12px] font-semibold text-rose-300 transition hover:bg-rose-500/20"
          >
            <Power className="h-3.5 w-3.5" />
            <span>Quit SignalDeck Completely</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
