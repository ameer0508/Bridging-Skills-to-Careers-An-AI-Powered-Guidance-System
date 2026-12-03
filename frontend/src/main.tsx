import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
// Bundled fonts, so the app works offline and sends no font requests to a third party
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import './styles/main.css';

ReactDOM.createRoot(window.document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
