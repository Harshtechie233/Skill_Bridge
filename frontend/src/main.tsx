import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/inter/wght.css';
import './index.css';
import App from './App';
import { AppProvider } from './state';
import { ErrorBoundary } from './ErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AppProvider><App /></AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
