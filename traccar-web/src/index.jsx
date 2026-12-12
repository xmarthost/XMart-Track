import './domGuard';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { CssBaseline, StyledEngineProvider } from '@mui/material';
import store from './store';
import { LocalizationProvider } from './common/components/LocalizationProvider';
import MessageHandler from './common/components/MessageHandler';
import Navigation from './Navigation';
import preloadImages from './map/core/preloadImages';
import NativeInterface from './common/components/NativeInterface';
import ServerProvider from './ServerProvider';
import ErrorBoundary from './ErrorBoundary';
import AppThemeProvider from './AppThemeProvider';

preloadImages();

// XMart: after a new version is installed an open page may ask for script files of the previous
// version that are gone; reload once to get the new version instead of loading for ever
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const last = Number(window.sessionStorage.getItem('xmReloadedAt') || 0);
    if (Date.now() - last < 30000) return;
    window.sessionStorage.setItem('xmReloadedAt', String(Date.now()));
  } catch {
    // storage not available: reload anyway
  }
  window.location.reload();
});

const root = createRoot(document.getElementById('root'));
root.render(
  <ErrorBoundary>
    <Provider store={store}>
      <LocalizationProvider>
        <StyledEngineProvider injectFirst>
          <AppThemeProvider>
            <CssBaseline />
            <ServerProvider>
              <BrowserRouter basename={new URL(document.baseURI).pathname}>
                <Navigation />
              </BrowserRouter>
              <MessageHandler />
              <NativeInterface />
            </ServerProvider>
          </AppThemeProvider>
        </StyledEngineProvider>
      </LocalizationProvider>
    </Provider>
  </ErrorBoundary>,
);
