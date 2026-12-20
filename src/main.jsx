import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App.jsx';
import { StoreProvider } from './lib/store.jsx';
import { DemoProvider } from './components/DemoTour.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StoreProvider>
      <DemoProvider>
        <App />
      </DemoProvider>
    </StoreProvider>
  </StrictMode>,
);
