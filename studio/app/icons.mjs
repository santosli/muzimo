const paths = {
  splitView: 'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM12 4v16M7.5 9v6M16.5 9v6',
  rig: 'M8 8 4 12m12-4 4 4m-8-4v6m0 0-5 6m5-6 5 6M8 8h8M14.8 4.2a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0M5.6 13.2a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0M21.5 13.2a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0M8 21a1 1 0 1 1-2 0 1 1 0 0 1 2 0M18 21a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  waveHand:
    'M6 11 4.5 9.3a1.3 1.3 0 0 0-2 1.6l5.3 7.6A7 7 0 0 0 20 13l-2-6a1.3 1.3 0 0 0-2.5.7l.4 1.6-2-5.6a1.3 1.3 0 0 0-2.5.8l1.3 4.7L9.8 3.6a1.3 1.3 0 0 0-2.3 1.2l2.4 5.3L7.1 6.4a1.3 1.3 0 0 0-2.2 1.4L8 13M18 2q3 1 4 5M2 16q1 4 5 6',
  bow: 'M17 10a5 5 0 1 1-10 0 5 5 0 0 1 10 0M3 21q1-5 5-5m8 0q4 0 5 5M9 10l3 2 3-2',
  heart: 'M12 16 5 9A4.25 4.25 0 1 1 12 4.6 4.25 4.25 0 1 1 19 9ZM3 16l7 5h4l7-5',
  reach: 'M3 12h4l4-3 5 1c2 1 1 3-1 3h-4m5 0 4-3c2-1 3 1 1 3l-7 5h-4l-4-2H3ZM4 11v6M16 6V2m-4 5-2-3m10 3 2-3',
  layers: 'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
  eye: 'M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  off: 'M4 4l16 16M2 12q2-3 4-4m4-3q7-1 12 7l-3 4m-4 2q-8 3-13-6',

  play: '<path d="M6 4.3v15.4a1.2 1.2 0 0 0 1.8 1l12-7.7a1.2 1.2 0 0 0 0-2l-12-7.7a1.2 1.2 0 0 0-1.8 1Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7.75 5v14M16.25 5v14" stroke-width="4"/>',
  loop: 'M17 2l4 4-4 4 M3 11V9a3 3 0 0 1 3-3h15 M7 22l-4-4 4-4 M21 13v2a3 3 0 0 1-3 3H3',
  start: 'M5 5v14 M19 5 8 12l11 7Z',
  file: 'M13.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8L13.5 2Z M13 3v5h6 M8 15h8 M12 11v8',
  folder: 'M3 18V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v1M3 18l2-7h17l-2 8H4a1 1 0 0 1-1-1Z',
  mic: 'M15.5 6v6a3.5 3.5 0 0 1-7 0V6a3.5 3.5 0 0 1 7 0ZM5 11v1a7 7 0 0 0 14 0v-1 M12 19v3 M9 22h6',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2.4" fill="currentColor"/>',
  export: 'M12 3v12 M7 8l5-5 5 5 M4 13v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  download: 'M12 15V3 M7 10l5 5 5-5 M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  reset: 'M4 10a8.5 8.5 0 1 1 .5 6M3 4v6h6',
  fit: 'M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5',
  shrink: 'M4 9h5V4 M15 4v5h5 M9 20v-5H4 M15 20v-5h5',
  orbit: 'M8 9C4.5 9.6 2 11 2 13c0 2.4 4.5 4.2 10 4.2S22 15.4 22 13c0-2-2.7-3.6-6-4M8 14l4 3.2L8 21 M12 4v7',
  plus: 'M5 12h14 M12 5v14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12 M6 18 18 6',
  check: 'M4 12l5.5 5.5L20 6',
  settings:
    'M4 7h4m5 0h7M4 17h9m5 0h2 M12.5 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  camera:
    'M4 7h3l1.7-2.7h6.6L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  cube: 'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5m-9 5v10',
  wave: 'M3 10v4 M7.5 6v12M12 3v18m4.5-14v10M21 9v6',
  video: 'M4 5h11v14H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM15 10l6-4v12l-6-4Z',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9.3 9.4a2.8 2.8 0 1 1 4 2.6c-.9.5-1.3 1-1.3 1.9M12 17v.4',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.4',
  monitor: 'M4 4.5h16a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2ZM12 17v4m-4 0h8',
  undo: 'M9 5 3 11l6 6M3 11h11q6 0 6 6v1',
  pin: 'M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17l-6-4-6 4Z',
  up: 'M12 20V4m-6 6 6-6 6 6',
  walk: 'M14.6 4a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 1 1 3.6 0ZM6 12l1.5-3.5L12 7l3 4 3.5 1M12 7l-1.6 7 4.6 3 1.6 4.4M10.4 14l-2.2 5L5 21',
  run: 'M18 4a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 1 1 3.6 0ZM5 9l4-2.5 4.4 1 2.2 4.2 4.9-2M13.4 7.5L9 14l6 1 2.3 6M9 14l-3 4-4-2.2',
  jump: 'M14 4.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM3 4l4 4.5L12 9l5-.5L21 4M12 9v4.6M5 18l3.4-4.8L12 14l3.6-.8L19 18M8 21.5h8',
  nod: 'M5 5.5 12 12l7-6.5M5 12l7 6.5 7-6.5',
  shake: 'M8 6l-6 6 6 6M16 6l6 6-6 6M2 12h20',
  hand: 'M6 12V6.5a1.5 1.5 0 0 1 3 0V11 4.5a1.5 1.5 0 0 1 3 0V11 5.5a1.5 1.5 0 0 1 3 0V12 8a1.5 1.5 0 0 1 3 0v7a6 6 0 0 1-6 6h-1c-3 0-4.3-2.4-6.7-6.3C3 12.4 4 11 6 12Z',
  question: 'M8.2 7.9a4 4 0 1 1 6.5 3.2c-1.8 1.1-2.7 1.7-2.7 4M12 19v.7M3 5l2 1M21 5l-2 1',
  shrug: 'M9 8a3 3 0 1 1 6 0 3 3 0 1 1-6 0ZM2 11l3 5 3-2q4-2 8 0l3 2 3-5M1 10h4m14 0h4M9 16v4m6-4v4',
  wink: 'M3 10a9.1 9.1 0 1 0 1.4-3.5M7 10l1.5-1 1.5 1m5 0v.6M9 15q3 3 6 0',
  blink: 'M2 9q10 12 20 0 M6 12.5 4 15m6-1.5L9.5 17m5-3.5L15 17m3-4.5 2 2.5',
  emphasis: 'M12 3v11M12 18.3v1M5 6l2 4M19 6l-2 4',
  compare: 'M12 3v17m-5 0h10 M4 7l16-2 M5 7l-4 8h8L5 7ZM19 6l-4 7h8Z',
  thanks: 'M12 20C8 16 3 12.5 3 8a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 4.5-5 8-9 12Z',
  drag: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  photo: 'M4 4h16v16H4Z M4 16l5-6 4 4 2-2 5 5M15 8h.5',
};
export function icon(name, size = 18) {
  const v = paths[name];
  if (!v) throw new Error('Unknown icon ' + name);
  return (
    '<svg aria-hidden="true" focusable="false" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
    (v.startsWith('<') ? v : '<path d="' + v + '"/>') +
    '</svg>'
  );
}
export function setIcon(el, name, size) {
  el.innerHTML = icon(name, size);
}
export function hydrate(root = document) {
  for (const o of root.querySelectorAll('[data-i]')) setIcon(o, o.dataset.i, Number(o.dataset.size) || 18);
}
