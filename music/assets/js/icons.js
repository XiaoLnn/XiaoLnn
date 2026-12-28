const paths = {
  mic: '<rect x="8.5" y="2" width="7" height="13" rx="3.5"/><path d="M5 10v1.5a7 7 0 0 0 14 0V10M12 19v3M9 22h6"/>',
  radar:
    '<circle cx="12" cy="12" r="9.5"/><path d="M17 12a5 5 0 1 1-5-5m0 5 7-7"/><circle cx="12" cy="12" r="1.25"/>',
  focus: '<path d="M5 5h14M8 10h8M3 15h18M7 20h10"/>',
  home: '<circle cx="12" cy="12" r="9.3"/><path d="m16.1 7.9-2.5 5.7-5.7 2.5 2.5-5.7Z" fill="currentColor" stroke-width="1"/>',
  chart: '<path d="M4 20v-8m5.3 8V4m5.4 16V9m5.3 11V6" stroke-width="2.6"/>',
  comment:
    '<path d="M21 11.5a8.8 8.8 0 0 1-9 8.5 10 10 0 0 1-4-.9l-5 1.4 1.5-4.6A8.2 8.2 0 0 1 3 11.5C3 6.8 7 3 12 3s9 3.8 9 8.5Z"/><path d="M8 10h8m-8 4h5"/>',
  heart: '<path d="M12 20.6 4.1 13A5.8 5.8 0 1 1 12 4.9 5.8 5.8 0 1 1 19.9 13Z"/>',
  recent: '<circle cx="12" cy="12" r="9.3"/><path d="M12 6.7v5.6l3.7 2"/>',
  library: '<path d="M4 4v16M9 4v16m4-15 4.5-1 3.2 15-4.5 1Z"/>',
  queue: '<path d="M3 6h17M3 12h10M3 18h8"/><path d="M16 13v8l6-4Z" fill="currentColor" stroke-width="1.2"/>',
  import: '<path d="M12 3v12m-4.5-4.5L12 15l4.5-4.5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  expand:
    '<path d="M9 4H5a1 1 0 0 0-1 1v4m11-5h4a1 1 0 0 1 1 1v4M4 15v4a1 1 0 0 0 1 1h4m11-5v4a1 1 0 0 1-1 1h-4"/>',
  gear: '<circle cx="12" cy="12" r="3.3"/><path d="m10 2-.7 2.1-2 .9-2.1-.9-2.3 3.8 1.6 1.8V12l-1.7 1.8 2.1 4 2.4-.5L9 18.5l.7 2.5h4.4l.7-2.3 2-1.2 2.3.5 2.1-3.9-1.6-1.8v-2.2l1.6-1.9-2.2-4-2.2.8-2-1-.7-2Z"/>',
  plus: '<path d="M12 5v14m-7-7h14"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.4"/><path d="m16 16 5 5" stroke-width="2.2"/>',
  note: '<path d="M10 17V5l10-2v12M10 9l10-2"/><ellipse cx="6.5" cy="17.5" rx="3.5" ry="2.8"/><ellipse cx="16.5" cy="15.5" rx="3.5" ry="2.8"/>',
  wave: '<path d="M2.5 10v4M7 6v12m5-15v18m5-14v10m4.5-7v4" stroke-width="2.5"/>',
  play: '<path d="M6 4.4C6 3.2 7.3 2.6 8.3 3.2l12 7.6c.9.6.9 1.8 0 2.4l-12 7.6C7.3 21.4 6 20.8 6 19.6Z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="5" stroke-linecap="round"/>',
  next: '<path d="M2 5.3q0-1.7 1.6-.8l7.7 5.8V5.2q0-1.7 1.6-.7l8.6 6.4q1.4 1 0 2.2l-8.6 6.4q-1.6 1-1.6-.7v-5.1l-7.7 5.8q-1.6.9-1.6-.8Z" fill="currentColor" stroke="none"/>',
  shuffle: '<path d="M3 6h2c5 0 8 12 13 12h3m-3-3 3 3-3 3M3 18h2q2.6 0 5-3.8M14 9q2-3 4-3h3m-3-3 3 3-3 3"/>',
  repeat: '<path d="m15 2 3 3-3 3M18 5H7a4 4 0 0 0-4 4v4m6 9-3-3 3-3m-3 3h11a4 4 0 0 0 4-4v-4"/>',
  single:
    '<path d="m15 2 3 3-3 3M18 5H7a4 4 0 0 0-4 4v4m6 9-3-3 3-3m-3 3h11a4 4 0 0 0 4-4v-4M11 11l1.6-1v4"/>',
  loud: '<path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor"/><path d="M16 9q2 3 0 6m3-9q5 6 0 12"/>',
  muted: '<path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor"/><path d="m16 10 5 5m-5 0 5-5"/>',
  lyrics:
    '<path d="M6 4h12q3 0 3 3v9q0 3-3 3h-6l-4 3v-3H6q-3 0-3-3V7q0-3 3-3Z"/><path d="M8 10h2v2l-1.5 2m5.5-4h2v2l-1.5 2" stroke-width="2.3"/>',
  refresh: '<path d="M20 10a8.3 8.3 0 1 0-.7 6m.7-11v5h-5"/>',
  left: '<path d="m14.5 5-7 7 7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.4.1l3-3a5.1 5.1 0 0 0-7.3-7.2l-1.6 1.6m2.5 6.4a5 5 0 0 0-7.4-.1l-3 3a5.1 5.1 0 0 0 7.3 7.2l1.6-1.6"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  trash: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  thumb: '<path d="M3 10h4v11H3ZM7 10l4-4 1-4q4 0 2 7h5q3 0 2 4l-2 7H7"/>',
  edit: '<path d="M5 15 17 3l4 4L9 19l-6 2ZM14 6l4 4"/>',
  headset: '<path d="M3 14v-2a9 9 0 1 1 18 0v2M3 14q0-2 2-2h2v8H5q-2 0-2-2zm18 0q0-2-2-2h-2v8h2q2 0 2-2Z"/>',
}
paths.prev = '<g transform="translate(24,0) scale(-1,1)">' + paths.next + '</g>'
export function icon(name) {
  return (
    '<svg class="icon i-' +
    name +
    '" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">' +
    (paths[name] || paths.note) +
    '</svg>'
  )
}
