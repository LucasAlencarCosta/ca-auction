import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/shared/styles/tokens.css';
import '@/shared/styles/design.css';
import '@/shared/styles/app.css';
import { initTheme } from '@/shared/lib/theme';
import App from './App';

initTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
