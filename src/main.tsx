import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

// Timestamp for the first-frame measurement (read by StatsProbe / Playwright).
(window as unknown as { __vwT0: number }).__vwT0 = performance.now();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
