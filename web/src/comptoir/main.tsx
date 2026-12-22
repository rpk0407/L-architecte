import { createRoot } from 'react-dom/client';
import '../ui/base.css';
import '../ui/components.css';
import './shell.css';
import { Root } from './App';

try {
  const t = localStorage.getItem('lx-theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  if (localStorage.getItem('lx-private') === '1') document.documentElement.dataset.private = '1';
} catch { /* storage off */ }

// Android offers to install once, early: kept for the « Ton appli » card (myapp.tsx)
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); (window as any).__lxPrompt = e; dispatchEvent(new Event('lx-install')); });
addEventListener('appinstalled', () => { (window as any).__lxPrompt = null; dispatchEvent(new Event('lx-install')); });

createRoot(document.getElementById('root')!).render(<Root />);
