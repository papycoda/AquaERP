/**
 * Application Entry Point
 */

import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Initialize Zustand devtools in development
if (import.meta.env.DEV) {
  (async () => {
    const { devtools } = await import('zustand/middleware');
    const { useToastStore } = await import('./components/common/Toast');
    // Uncomment to enable devtools:
    // useToastStore.subscribe(devtools(useToastStore));
  })();
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
