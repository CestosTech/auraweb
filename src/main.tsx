import { createRoot } from 'react-dom/client';
import App from './platform/WebPlatform';
import { AuthProvider } from './context/AuthContext';
import { ErrorBoundary } from './platform/ErrorBoundary';
import { registerServiceWorker } from './utils/serviceWorkerRegistration';
import './index.css';

// Register service worker with instant auto-update
registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AuthProvider>
      <App />
    </AuthProvider>
  </ErrorBoundary>
);
