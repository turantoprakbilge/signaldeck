import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import './mobile.css';
import { initSignalDeckMobile } from './lib/mobileBridge';
import { scheduleDeckUpdateCheck } from './lib/mobileUpdater';

initSignalDeckMobile();
scheduleDeckUpdateCheck('signaldeck');

const App = lazy(() => import('./App'));
const FloatingBenchmarksWidget = lazy(() => import('./widgets/FloatingBenchmarksWidget'));
const FloatingNewsWidget = lazy(() => import('./widgets/FloatingNewsWidget'));
const FloatingMarketsWidget = lazy(() => import('./widgets/FloatingMarketsWidget'));
const FloatingMediaWidget = lazy(() => import('./widgets/FloatingMediaWidget'));
const FloatingPipWidget = lazy(() => import('./widgets/FloatingPipWidget'));

const params = new URLSearchParams(window.location.search);
const widgetMode = params.get('widget');

// Apply persisted theme synchronously before first React paint to avoid light-mode flash in Carbon theme.
let initialTheme = params.get('theme');
if (initialTheme !== 'carbon' && initialTheme !== 'broadsheet') {
  try {
    const rawCfg = window.localStorage?.getItem('sd-mobile-config-v2');
    const parsedCfg = rawCfg ? JSON.parse(rawCfg) : null;
    if (parsedCfg?.theme === 'carbon' || parsedCfg?.theme === 'broadsheet') {
      initialTheme = parsedCfg.theme;
    }
  } catch {}
}
if (initialTheme === 'carbon' || initialTheme === 'broadsheet') {
  document.documentElement.setAttribute('data-theme', initialTheme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', initialTheme === 'carbon' ? '#0d0d0c' : '#f1ece1');
}

let RootComponent = App;
if (widgetMode === 'benchmarks') RootComponent = FloatingBenchmarksWidget;
else if (widgetMode === 'news') RootComponent = FloatingNewsWidget;
else if (widgetMode === 'markets') RootComponent = FloatingMarketsWidget;
else if (widgetMode === 'media') RootComponent = FloatingMediaWidget;
else if (widgetMode === 'pip') RootComponent = FloatingPipWidget;

const syncVisibilityAttr = () => {
  document.documentElement.setAttribute('data-hidden', document.hidden ? 'true' : 'false');
};
syncVisibilityAttr();
document.addEventListener('visibilitychange', syncVisibilityAttr);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Suspense fallback={<div className="h-screen w-screen bg-transparent" />}>
      <RootComponent />
    </Suspense>
  </React.StrictMode>
);
