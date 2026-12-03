// Boot. Owned by the live-mode integration: screens (title -> neighborhood -> creator -> live) and the game loop.
import { CONFIG } from './config.js';

const app = document.getElementById('app');
app.textContent = `${CONFIG.game.title} (${import.meta.env.VITE_BUILD})`;
