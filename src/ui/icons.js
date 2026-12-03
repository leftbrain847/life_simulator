// Our own icon set: 24x24 rounded line icons drawn for Neighborhood. icon(name, cls) -> inline SVG string.
const P = {
  // needs
  hunger: '<path d="M7 3v7a2 2 0 0 0 2 2v9M11 3v7a2 2 0 0 1-2 2M9 3v6"/><path d="M17 21V3c-2 1.5-3 4-3 7 0 1.6.9 2.8 3 3"/>',
  energy: '<path d="M13 2 5 13.5h6L10 22l8-11.5h-6z"/>',
  bladder: '<path d="M12 3c3.5 4.3 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.5-6.7 6-11z"/><path d="M9.5 15a2.6 2.6 0 0 0 2.5 2.4"/>',
  hygiene: '<circle cx="9" cy="14" r="5"/><circle cx="17" cy="8" r="3"/><circle cx="18.5" cy="16.5" r="1.8"/><path d="M7 12.5a2 2 0 0 1 2-1.5"/>',
  fun: '<path d="M12 3.5l2.5 5.2 5.6.8-4.1 4 1 5.6L12 16.4l-5 2.7 1-5.6-4.1-4 5.6-.8z"/>',
  social: '<path d="M4 5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M19 9h1a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-1v3l-4-3h-3"/>',
  comfort: '<path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3"/><path d="M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M6 19v2M18 19v2"/>',
  room: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M12 13.5l.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z"/>',
  // speed and time
  pause: '<rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/>',
  play1: '<path d="M8 5.5v13l10-6.5z"/>',
  play2: '<path d="M4 6v12l8-6zM12 6v12l8-6z"/>',
  play3: '<path d="M2 7v10l6-5zM9 7v10l6-5zM16 7v10l6-5z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  // modes and tools
  live: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  buy: '<path d="M4 9h16l-1.5 10.5a2 2 0 0 1-2 1.5h-9a2 2 0 0 1-2-1.5z"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2"/>',
  build: '<path d="M3 21h18"/><path d="M5 21V11l7-6 7 6v10"/><path d="M10 21v-5h4v5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  wallsUp: '<path d="M4 20V7l8-3 8 3v13z"/><path d="M4 12h16M12 4v16"/>',
  wallsCut: '<path d="M4 20v-9l8-3 8 3v9z"/><path d="M4 15h16" stroke-dasharray="2 2"/>',
  wallsDown: '<path d="M4 20v-3h16v3z"/><path d="M4 17l8-2 8 2"/>',
  levelUp: '<path d="M12 4v14M6 10l6-6 6 6"/><path d="M5 21h14"/>',
  levelDown: '<path d="M12 20V6M6 14l6 6 6-6"/><path d="M5 3h14"/>',
  focus: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  more: '<circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/>',
  sound: '<path d="M4 9.5h4l5-4v13l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  mute: '<path d="M4 9.5h4l5-4v13l-5-4H4z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
  save: '<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M8 3v5h7V3M8 21v-6h8v6"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  map: '<path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
  // panel tabs
  heart: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14a4.5 4.5 0 0 0 8 0"/><path d="M9 9.5h.01M15 9.5h.01"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8.5 7V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V7M3 12.5h18"/>',
  people: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 19a6 6 0 0 1 12 0M14.5 15a4.5 4.5 0 0 1 7 3.5"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  bolt: '<path d="M13 2 5 13.5h6L10 22l8-11.5h-6z"/>',
  walk: '<circle cx="13" cy="4.5" r="2"/><path d="M10 21l2-6 3 3v3M8 12l2.5-4.5L15 9l2 3M12.5 7.5 11 15"/>',
  chat: '<path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>',
  sleep: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  cook: '<path d="M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z"/><path d="M2 11h20M9 7c0-1.5 1-1.5 1-3M14 7c0-1.5 1-1.5 1-3"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  brush: '<path d="M14.5 4.5 19.5 9.5 11 18l-5-5z"/><path d="M6 13c-2 0-3 1.5-3 3.5V20h3.5C8.5 20 10 19 10 17"/>',
  shower: '<path d="M5 21V7a4 4 0 0 1 8 0"/><path d="M10 9h6"/><path d="M11 13v1M14 13v1M17 13v1M12 17v1M15 17v1"/>',
  toilet: '<path d="M6 3h5v7H6z"/><path d="M4 10h16a8 8 0 0 1-8 8h-1l1 3H8l1-4a7 7 0 0 1-5-7z"/>',
  dance: '<circle cx="12" cy="4.5" r="2"/><path d="M6 9l6 1 5-3M12 10v5l-4 6M12 15l4 2 1 4"/>',
  work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8.5 7V5.5A1.5 1.5 0 0 1 10 4h4a1.5 1.5 0 0 1 1.5 1.5V7"/>',
  computer: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  sit: '<path d="M7 3v10h9l2 8M7 13l-2 8M7 8h6"/>',
  eat: '<circle cx="12" cy="13" r="6"/><path d="M3 4v5a2 2 0 0 0 2 2V20M21 4v16M18 4v5a3 3 0 0 0 3 3"/>',
  clean: '<path d="M14 3l-3 9M6 21l2.5-9h7L18 21z"/><path d="M9 16h6"/>',
  fix: '<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5L15 12l-3-3z"/>',
  exercise: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  idle: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7"/>',
  think: '<circle cx="12" cy="10" r="6"/><circle cx="6" cy="18" r="1.6"/><circle cx="4" cy="21" r=".8"/>',
  hug: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>',
  money: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
  star: '<path d="M12 3.5l2.5 5.2 5.6.8-4.1 4 1 5.6L12 16.4l-5 2.7 1-5.6-4.1-4 5.6-.8z"/>',
};
const ANIM_ICON = { walk: 'walk', run: 'walk', sit: 'sit', sleep: 'sleep', eat: 'eat', cook: 'cook', shower: 'shower', bath: 'shower', toilet: 'toilet', talk: 'chat', laugh: 'smile', wave: 'chat', hug: 'hug', kiss: 'heart', argue: 'chat', dance: 'dance', read: 'book', watch_tv: 'tv', computer: 'computer', exercise: 'exercise', clean: 'clean', fix: 'fix', play: 'fun', cry: 'chat', phone: 'phone', paint: 'brush', instrument: 'music', think: 'think', idle: 'idle' };
const INTERACTION_ICON = [[/sleep|nap|bed/, 'sleep'], [/cook|meal|snack|prep|eat|pizza/, 'cook'], [/toilet/, 'toilet'], [/shower|bath|wash/, 'shower'], [/tv/, 'tv'], [/read|book/, 'book'], [/music|instrument|guitar|piano/, 'music'], [/dance/, 'dance'], [/paint/, 'brush'], [/game|browse|computer|work_from/, 'computer'], [/work_out|exercise/, 'exercise'], [/clean|trash|dishes/, 'clean'], [/repair|fix/, 'fix'], [/call|phone|invite/, 'phone'], [/hug|kiss|flirt|propose|romance|baby/, 'heart'], [/joke|tickle|laugh/, 'smile'], [/go_here|walk/, 'walk'], [/sit/, 'sit'], [/chat|greet|talk|compliment|apolog|insult|argue|goodbye|deep/, 'chat'], [/job|career/, 'briefcase']];

export function icon(name, cls = '') {
  return `<svg class="nb-ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.idle}</svg>`;
}
/** Icon name for an action (anim word first, then the interaction id). */
export function actionIcon(a) {
  const id = a?.interaction || a?.id || '';
  for (const [re, n] of INTERACTION_ICON) if (re.test(id)) return n;
  return ANIM_ICON[a?.anim] || 'idle';
}
export const hasIcon = (n) => !!P[n];
