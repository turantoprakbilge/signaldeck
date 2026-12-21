import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import FloatingBenchmarksWidget from './widgets/FloatingBenchmarksWidget';
import FloatingNewsWidget from './widgets/FloatingNewsWidget';
import './index.css';

const params = new URLSearchParams(window.location.search);
const widgetMode = params.get('widget');

let RootComponent = App;
if (widgetMode === 'benchmarks') RootComponent = FloatingBenchmarksWidget;
else if (widgetMode === 'news') RootComponent = FloatingNewsWidget;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RootComponent />
  </React.StrictMode>
);
