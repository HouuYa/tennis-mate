import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { importSharedLink } from './utils/shareLink';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

importSharedLink();
// Opening a shared link in a tab that already runs the app only changes the hash
window.addEventListener('hashchange', () => {
  if (window.location.hash.startsWith('#data=')) window.location.reload();
});

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);