import React from 'react';
import ReactDOM from 'react-dom/client';
import { HubLink } from '../../../shared/HubLink';
import App from './App';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('The application root element is missing.');
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <App />
    <HubLink />
  </React.StrictMode>,
);
