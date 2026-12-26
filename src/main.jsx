import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/app.css';
import './styles/screens.css';
import { App } from './App.jsx';
import { applyTheme, applyMelted, watchSystemTheme } from './theme.js';

applyTheme();
applyMelted();
watchSystemTheme();

createRoot(document.getElementById('root')).render(<App />);
