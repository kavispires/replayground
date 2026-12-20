import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Hub } from './Hub';
import './hub.css';

const root = document.getElementById('root');
if (!root) throw new Error('Application root is missing.');
createRoot(root).render(
  <StrictMode>
    <Hub />
  </StrictMode>,
);
