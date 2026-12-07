import './style.css';
import { startPlaceholderSky } from './render/placeholderSky';
import { buildApp } from './ui/layout';
import { Store } from './ui/state';

const app = document.querySelector<HTMLElement>('#app');
const sky = document.querySelector<HTMLCanvasElement>('#sky');
if (app) {
  buildApp(app, new Store());
  if (sky) startPlaceholderSky(sky, document.querySelector<HTMLElement>('.hero__inner'));
}
