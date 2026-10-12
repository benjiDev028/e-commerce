import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import './assets/styles/index.scss';
import App from './App';
import { queryClient } from './lib/queryClient';
import { initCardTables } from './utils/cardTables';
import { z } from 'zod';

initCardTables();
// Messages de validation par défaut en français (champ sans message personnalisé)
z.config(z.locales.fr());

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>
);
