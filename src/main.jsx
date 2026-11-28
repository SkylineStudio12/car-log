import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/app.css';
import { App } from './App.jsx';
import { applyTheme, watchSystemTheme } from './theme.js';

applyTheme();
watchSystemTheme();

createRoot(document.getElementById('root')).render(<App />);
