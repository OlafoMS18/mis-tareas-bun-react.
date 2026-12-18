import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('No se encontró el elemento raíz de la aplicación.');
}

// Se omite StrictMode para evitar una segunda carga inicial de tareas en desarrollo.
createRoot(rootElement).render(<App />);
