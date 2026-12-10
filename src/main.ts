// Entry: fonts and tokens first, then the game (load, offline, loop), then the UI.
import './ui/fonts';
import './ui/tokens.css';
import './ui/shell/global.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { game } from './ui/game.svelte';
import { boot } from './ui/loop';
import { setLook } from './ui/motion/look';

boot();
// The room's light for the loaded state, before the first paint of any component.
setLook(game.s.ended ? 'finale' : (String(game.s.movement) as '1' | '2' | '3'), 0);

const app = mount(App, { target: document.getElementById('app')! });

export default app;
