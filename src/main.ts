import './style.css';
import { buildApp } from './ui/layout';
import { Store } from './ui/state';

const app = document.querySelector<HTMLElement>('#app');
if (app) buildApp(app, new Store());
