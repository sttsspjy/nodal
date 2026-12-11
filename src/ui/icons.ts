// Line glyphs on a 24 × 24 grid, 2 px stroke, round caps (drawn with Icon.svelte). The settings
// cog follows Feather Icons (MIT); the rest are drawn for Nodal in the same style.

export const ICONS = {
  // ---- instruments
  fork: '<path d="M9 3v7a3 3 0 0 0 6 0V3"/><path d="M12 13v8"/>',
  glass: '<path d="M7 3h10l-.8 5.5a4.2 4.2 0 0 1-8.4 0z"/><path d="M12 13v7"/><path d="M8 21h8"/>',
  harp: '<path d="M6 3v18h13"/><path d="M6 3c7 1 11 8 13 18"/><path d="M10 6.5V21M14 11v10"/>',
  bowl: '<path d="M3 12h18a9 8 0 0 1-18 0z"/><path d="M8 8c1.2-1.3 2.4-1.3 3.6 0M12.4 6c1.2-1.3 2.4-1.3 3.6 0"/>',
  organ: '<path d="M3 21h18"/><path d="M6 21v-9a1 1 0 0 1 2 0v9M11 21V6a1 1 0 0 1 2 0v15M16 21V9a1 1 0 0 1 2 0v12"/>',
  bell: '<path d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21.5h4"/>',
  choir: '<circle cx="8" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M2.5 20c.4-3.8 2.6-6 5.5-6s5.1 2.2 5.5 6"/><path d="M14 14.6c.8-.4 1.6-.6 2.5-.6 2.6 0 4.5 2 5 5.5"/>',
  cathedral: '<path d="M3 21V11l3-2V6l3 2 3-5 3 5 3-2v3l3 2v10z"/><path d="M10 21v-4a2 2 0 0 1 4 0v4"/>',
  whale: '<path d="M2.5 12.5c0 4.2 3.8 6.5 9 6.5 5.3 0 8.5-3.2 8.5-7.5 0-1.4.8-3 2-4-2.2-.3-3.5.6-4 1.8C16.8 6.8 14.3 5.5 11 5.5c-5 0-8.5 3-8.5 7z"/><path d="M7 11.5h.01"/>',
  storm: '<path d="M7 16a4.5 4.5 0 0 1-.3-9A5.5 5.5 0 0 1 17.3 7 4.5 4.5 0 0 1 17 16"/><path d="M12.5 12l-2.5 4.5h4L11.5 21"/>',
  earth: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c3.2 3.3 3.2 14.7 0 18M12 3c-3.2 3.3-3.2 14.7 0 18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
  pulsar: '<circle cx="12" cy="12" r="3"/><path d="M14.2 9.8 20 4M9.8 14.2 4 20"/><path d="M16.5 4H20v3.5M7.5 20H4v-3.5"/>',
  blackhole: '<ellipse cx="12" cy="12" rx="10" ry="3.6"/><circle cx="12" cy="12" r="3.6" fill="currentColor"/>',
  bang: '<path d="m12 2 2.1 5.6L20 6l-3.4 4.9L21.5 15l-6 .6.8 6L12 18l-4.3 3.6.8-6-6-.6 4.9-4.1L4 6l5.9 1.6z"/>',

  // ---- currencies
  note: '<path d="M9 18V5.5L20 3v12.5"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="17" cy="15.5" r="3" fill="currentColor"/>',
  gem: '<path d="M6.5 3.5h11L22 9.5 12 21 2 9.5z"/><path d="M2 9.5h20M12 21 8.5 9.5l3.5-6 3.5 6z"/>',

  // ---- interface
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  restart: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 3.5v5h5"/>',
  hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5M14 10.5V5.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.4a6 6 0 0 1-4.8-2.4L2.9 16a1.5 1.5 0 0 1 2.3-1.9L8 16.5"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.5h11L20.5 7H6.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  mic: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  down: '<path d="M12 4v15M6 13l6 6 6-6"/>',
  boost: '<path d="M12 20V5M6 11l6-6 6 6"/>',
  ring: '<path d="M4 9.5v5M8 6.5v11M12 3.5v17M16 6.5v11M20 9.5v5"/>',
  pattern: '<rect x="3" y="3" width="18" height="18" rx="4.5"/><path d="M7.5 3.5c.5 6 8.5 11 9 17M3.5 14.5c5.5-.5 12-4.5 17-4"/>',
  bag: '<path d="M5 8h14l-1.2 13H6.2z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>',
  upgrades: '<circle cx="12" cy="12" r="9"/><path d="M12 16.5v-9M8 11l4-4 4 4"/>',
  soundOn: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  soundOff: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 21h8M9.5 17h5v4h-5z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  sparkle: '<path d="M12 3c.6 4.4 2.6 6.4 7 7-4.4.6-6.4 2.6-7 7-.6-4.4-2.6-6.4-7-7 4.4-.6 6.4-2.6 7-7z"/>',
} as const;

export type Icon = keyof typeof ICONS;
