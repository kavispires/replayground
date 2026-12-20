import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HubLink } from '../../../shared/HubLink';
import './index.css';
import App from './App.tsx';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element #root not found');

createRoot(rootElement).render(
  <StrictMode>
    <App />
    <HubLink />
  </StrictMode>,
);
