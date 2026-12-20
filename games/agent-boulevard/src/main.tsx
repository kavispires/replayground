import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HubLink } from '../../../shared/HubLink';
import App from './App';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Application root is missing.');
createRoot(root).render(
  <StrictMode>
    <App />
    <HubLink />
  </StrictMode>,
);
