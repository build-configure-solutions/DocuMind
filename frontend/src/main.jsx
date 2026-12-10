import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App.jsx';
// Font dell'interfaccia (Titillium Web, Designers Italia) incluso nel bundle: funziona offline
import '@fontsource/titillium-web/400.css';
import '@fontsource/titillium-web/600.css';
import '@fontsource/titillium-web/700.css';
import './index.css';
import { initBranding } from './stores/brandingStore.js';

// Recupero automatico dopo un deploy: se un chunk lazy (hash vecchio) non si carica più
// (404 perché il build è cambiato mentre la SPA era già aperta), Vite emette
// `vite:preloadError`. Ricarichiamo UNA volta per prendere index.html + chunk aggiornati.
// Guardia temporale anti-loop: niente reload ripetuti se il chunk manca davvero.
window.addEventListener('vite:preloadError', (event) => {
  const KEY = 'documind-chunk-reload-at';
  const last = Number(sessionStorage.getItem(KEY) || 0);
  if (Date.now() - last < 10000) return; // già ricaricato di recente → non andare in loop
  event.preventDefault();
  sessionStorage.setItem(KEY, String(Date.now()));
  window.location.reload();
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Carica e applica il branding (nome/logo/favicon/colori) PRIMA del primo render,
// per evitare il flash del brand di default. initBranding ha un timeout interno:
// se l'endpoint è lento/non raggiungibile, si procede comunque con i default.
initBranding().finally(() => {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </React.StrictMode>
  );
});
