import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { applyTokens } from './tokens.js';
import './styles.css';
import App from './App.jsx';

applyTokens();
window.addEventListener('vite:preloadError', () => { window.location.reload(); });
createRoot(document.getElementById('root')).render(<React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>);
