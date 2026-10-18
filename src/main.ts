import './ui/style.css';
import { startApp } from './ui/app.ts';
import { registerServiceWorker } from './ui/pwa.ts';

void startApp(document.getElementById('app')!);
registerServiceWorker();
