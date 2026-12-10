import '@fontsource-variable/fredoka';
import './style.css';
import './hud.css';
import { assets } from './core/Assets';
import { Game } from './core/Game';
import { sfx } from './core/Sfx';

const container = document.getElementById('app');
if (!container) throw new Error('#app container missing');

// Models are small (~0.8 MB total); any that fail or time out fall back to greybox meshes.
void assets.preload().then(() => {
  const game = new Game(container);
  game.start();
  // Dev-only handle for scripted playtests (stripped from production builds).
  if (import.meta.env.DEV) Object.assign(window, { __game: game, __sfx: sfx });
});
