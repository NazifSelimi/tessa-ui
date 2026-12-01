import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { setupNativeKeyboard } from './shared/native/keyboard'

// Fail fast if API URL is not configured
if (!import.meta.env.VITE_API_URL) {
  throw new Error(
    'VITE_API_URL is not defined. Set it in your .env file (e.g. VITE_API_URL=https://api.example.com/api).'
  );
}

setupNativeKeyboard();

// npm run mobile:live: a small tag so it's clear the phone is loading from the Mac.
if (import.meta.env.MODE === 'mobile-live') {
  const tag = document.createElement('div');
  tag.textContent = 'LIVE';
  tag.style.cssText = 'position:fixed;top:calc(env(safe-area-inset-top) + 4px);left:50%;transform:translateX(-50%);z-index:99999;padding:1px 8px;border-radius:999px;background:#c0392b;color:#fff;font:700 10px/16px system-ui;pointer-events:none';
  document.body.appendChild(tag);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
