// Panels bench: renders one score-column panel (tuning, overtones, figures) against a real game
// state, so the panels can be built and screenshotted while the shell is built in parallel.
//
//   /demos/panels.html?panel=tuning|overtones|figures&jump=tuning|firstRingOut|movement2|movement3|perseus|ending|freePlay
//   optional: &rm=1 (reduced motion)  &tick=0 (freeze the game)  &overtones=N (grant)  &resonance=N
//
// window.__nodal = { game, G } for scripted shots (tools/shot.mjs --script ... { "eval": ... }).
import '../src/ui/fonts';
import '../src/ui/tokens.css';
import { mount } from 'svelte';
import PanelsHarness from './PanelsHarness.svelte';

mount(PanelsHarness, { target: document.getElementById('app')! });
