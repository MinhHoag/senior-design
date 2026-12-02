// Writes pdr/block-diagram-pi.svg and pdr/timeline.svg (1920x1080, plain pastel style).
// Usage: node scripts/make_pdr_svgs.js
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', 'pdr');
const K = 144; // 1 inch of the 13.333 x 7.5 in layout = 144 px
const px = v => +(v * K).toFixed(1);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = 'Arial, Helvetica, sans-serif';

function doc(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080" font-family="${FONT}">
<defs>
<marker id="ak" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#111827"/></marker>
<marker id="ao" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#DC2626"/></marker>
</defs>
<rect width="1920" height="1080" fill="#FFFFFF"/>
${body.join('\n')}
</svg>`;
}
const text = (t, x, y, size, opt = {}) =>
  `<text x="${px(x)}" y="${px(y)}" font-size="${size}" fill="${opt.color || '#111827'}"${opt.bold ? ' font-weight="700"' : ''}${opt.italic ? ' font-style="italic"' : ''} text-anchor="${opt.anchor || 'start'}">${esc(t)}</text>`;

// ---------------- block diagram ----------------
{
  const b = [];
  const C = { blue: '#C9DCF3', purple: '#DDB8DD', green: '#CDE6C4', gray: '#D9D9D9', orange: '#F7C9A6', yellow: '#FBE29B' };
  const box = (x, y, w, h, fill, lines) => {
    b.push(`<rect x="${px(x)}" y="${px(y)}" width="${px(w)}" height="${px(h)}" fill="${fill}" stroke="#6B7280" stroke-width="2"/>`);
    const sizes = lines.map((t, i) => (i === 0 ? (t.length > 18 ? 26 : 29) : 22));
    const total = sizes.reduce((a, s) => a + s * 1.25, 0);
    let yy = px(y) + (px(h) - total) / 2;
    lines.forEach((t, i) => {
      yy += sizes[i] * 1.25;
      b.push(`<text x="${px(x + w / 2)}" y="${(yy - sizes[i] * 0.3).toFixed(1)}" font-size="${sizes[i]}" text-anchor="middle" fill="${fill === '#DC143C' ? '#FFFFFF' : (i ? '#374151' : '#111827')}"${i ? '' : ' font-weight="700"'}>${esc(t)}</text>`);
    });
  };
  const line = (pts, dashed) => b.push(`<polyline points="${pts.map(([x, y]) => `${px(x)},${px(y)}`).join(' ')}" fill="none" stroke="${dashed ? '#DC2626' : '#111827'}" stroke-width="3" marker-end="url(#${dashed ? 'ao' : 'ak'})"/>`);
  const label = (t, x, y, color) => b.push(text(t, x, y, 22, { color: color || '#374151', anchor: 'middle' }));

  b.push(text('System Block Diagram', 0.5, 0.75, 56, { bold: true, color: '#1F2937' }));
  box(0.6, 1.3, 2.0, 0.9, C.blue, ['Left Rear Radar', '24 GHz mmWave']);
  box(0.6, 2.6, 2.0, 0.9, C.blue, ['Right Rear Radar', '24 GHz mmWave']);
  box(0.6, 4.0, 2.0, 1.2, C.purple, ['Vehicle Signal Board', 'Left, Right, Reverse']);
  box(4.0, 2.0, 2.6, 1.6, C.green, ['ESP32 Microcontroller', 'custom PCB', 'detection + warning logic']);
  box(7.6, 1.0, 2.2, 0.8, C.orange, ['Left / Right LEDs']);
  box(7.6, 2.1, 2.2, 0.8, C.orange, ['Buzzer']);
  box(7.6, 3.6, 2.8, 1.2, '#F3F4F6', ['Dashboard Monitor', 'Live readings and alert status', 'Record sensor and event logs']);
  box(0.6, 6.1, 2.0, 0.8, C.gray, ['12 V Car Supply']);
  box(3.6, 6.1, 3.0, 0.8, C.yellow, ['Voltage Regulator', '12 V to 5 V']);

  line([[2.6, 1.75], [3.3, 1.75], [3.3, 2.4], [4.0, 2.4]]); label('UART', 2.95, 1.65);
  line([[2.6, 3.05], [4.0, 3.05]]); label('UART', 3.4, 2.95);
  line([[2.6, 4.6], [3.3, 4.6], [3.3, 3.3], [4.0, 3.3]]); label('GPIO', 2.95, 4.5);
  line([[6.6, 2.3], [7.1, 2.3], [7.1, 1.4], [7.6, 1.4]]); label('GPIO', 7.35, 1.3);
  line([[6.6, 2.55], [7.6, 2.55]]); label('PWM', 7.25, 2.48);
  line([[6.6, 3.3], [7.1, 3.3], [7.1, 4.2], [7.6, 4.2]]); label('UART', 6.75, 3.85);
  line([[2.6, 6.5], [3.6, 6.5]], true); label('12 V', 3.1, 6.4, '#DC2626');
  line([[5.3, 6.1], [5.3, 3.6]], true); label('5 V', 5.55, 4.95, '#DC2626');
  line([[6.6, 6.5], [9.0, 6.5], [9.0, 4.8]], true); label('5 V', 7.4, 6.4, '#DC2626');
  // legend
  b.push(`<line x1="${px(7.6)}" y1="${px(6.95)}" x2="${px(8.1)}" y2="${px(6.95)}" stroke="#111827" stroke-width="3" marker-end="url(#ak)"/>`);
  b.push(text('Signal', 8.2, 7.02, 22, { color: '#374151' }));
  b.push(`<line x1="${px(8.8)}" y1="${px(6.95)}" x2="${px(9.3)}" y2="${px(6.95)}" stroke="#DC2626" stroke-width="3" marker-end="url(#ao)"/>`);
  b.push(text('Power', 9.4, 7.02, 22, { color: '#374151' }));
  fs.writeFileSync(path.join(OUT, 'block-diagram-pi.svg'), doc(b).replace('width="1920" height="1080" viewBox="0 0 1920 1080"', 'width="1560" height="1080" viewBox="0 0 1560 1080"'));
}

// ---------------- timeline ----------------
{
  const b = [];
  const day = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const T0 = day('2026-12-01'), T1 = day('2027-04-26');
  const X0 = 4.1, X1 = 12.95, ROW = 0.32, Y0 = 1.55;
  const xAt = s => X0 + (day(s) - T0) / (T1 - T0) * (X1 - X0);
  const ROLE = {
    team: ['Whole team', '#64748B'],
    radar: ['Radar sensing', '#3B82F6'],
    detect: ['Detection & TinyML', '#8E44AD'],
    fw: ['Firmware & integration', '#F59E0B'],
    hw: ['Alerts, PCB & test rig', '#16A34A'],
    dash: ['Dashboard & test tools', '#E040C8'],
  };
  const rows = [
    ['Review and planning', '2026-12-07', '2027-01-15', 'team'],
    ['Dashboard on simulated data', '2027-01-04', '2027-02-05', 'dash'],
    ['Component selection and ordering', '2027-01-11', '2027-01-22', 'team'],
    ['Milestone 1: Parts ordered', '2027-01-22', null, 'team'],
    ['Radar and switch bench tests', '2027-01-25', '2027-02-05', 'radar'],
    ['Detection and warning logic', '2027-01-25', '2027-02-19', 'detect'],
    ['Milestone 2: Breadboard alerts working', '2027-02-12', null, 'team'],
    ['PCB design and review', '2027-02-01', '2027-02-19', 'hw'],
    ['Milestone 3: PCB ordered', '2027-02-19', null, 'team'],
    ['Dashboard on live data, test logs', '2027-02-08', '2027-03-05', 'dash'],
    ['Full-system testing (breadboard, then PCB)', '2027-02-22', '2027-04-02', 'fw'],
    ['Milestone 4: Feature freeze, full demo', '2027-03-05', null, 'team'],
    ['PCB fabrication, assembly, bring-up', '2027-02-22', '2027-03-26', 'hw'],
    ['TinyML feasibility from logs', '2027-03-08', '2027-03-26', 'detect'],
    ['Report and demo rehearsal', '2027-03-29', '2027-04-15', 'team'],
    ['Milestone 5: Final demo', '2027-04-16', null, 'team'],
  ];
  const H = rows.length * ROW;
  b.push(text('Gantt Chart', 0.5, 0.75, 56, { bold: true, color: '#1F2937' }));
  b.push(`<rect x="${px(0.5)}" y="${px(Y0 - 0.55)}" width="${px(X1 - 0.5)}" height="${px(0.55)}" fill="#E8EDF3"/>`);
  rows.forEach((_, i) => {
    b.push(`<rect x="${px(0.5)}" y="${px(Y0 + i * ROW)}" width="${px(X1 - 0.5)}" height="${px(ROW)}" fill="${i % 2 ? '#F6F8FA' : '#FFFFFF'}"/>`);
  });
  const shade = (a, z, name) => {
    b.push(`<rect x="${px(xAt(a))}" y="${px(Y0)}" width="${px(xAt(z) - xAt(a))}" height="${px(H)}" fill="#EEF0F3"/>`);
    b.push(text(name, (xAt(a) + xAt(z)) / 2, Y0 + H + 0.25, 18, { color: '#6B7280', anchor: 'middle' }));
  };
  shade('2026-12-19', '2027-01-17', 'Winter break');
  shade('2027-03-15', '2027-03-20', 'Spring break');
  for (let t = day('2026-12-07'); t < T1; t += 7) {
    const x = X0 + (t - T0) / (T1 - T0) * (X1 - X0);
    b.push(`<line x1="${px(x)}" y1="${px(Y0)}" x2="${px(x)}" y2="${px(Y0 + H)}" stroke="#E5E7EB" stroke-width="1.5"/>`);
    const dd = new Date(t * 864e5).getUTCDate(); if (dd > 3) b.push(text(String(dd), x, Y0 - 0.1, 16, { color: '#6B7280', anchor: 'middle' }));
  }
  [['Dec 2026', '2026-12-01'], ['Jan 2027', '2027-01-01'], ['Feb 2027', '2027-02-01'], ['Mar 2027', '2027-03-01'], ['Apr 2027', '2027-04-01']].forEach(([m, s]) => {
    const x = Math.max(X0, xAt(s));
    b.push(`<line x1="${px(x)}" y1="${px(Y0 - 0.48)}" x2="${px(x)}" y2="${px(Y0 + H)}" stroke="#9CA3AF" stroke-width="2"/>`);
    b.push(text(m, x + 0.05, Y0 - 0.38, 21, { bold: true }));
  });
  // role key (top right)
  Object.values(ROLE).forEach(([name, col], i) => {
    const lx = 6.6 + (i % 3) * 2.15, ly = 0.28 + Math.floor(i / 3) * 0.32;
    b.push(`<rect x="${px(lx)}" y="${px(ly)}" width="${px(0.32)}" height="${px(0.2)}" rx="4" fill="${col}"/>`);
    b.push(text(name, lx + 0.42, ly + 0.17, 19, { color: '#374151' }));
  });
  b.push(text('Task', 0.5, Y0 - 0.12, 22, { bold: true }));
  rows.forEach(([name, a, z, role], i) => {
    const col = ROLE[role][1];
    const y = Y0 + i * ROW;
    b.push(`<line x1="${px(0.5)}" y1="${px(y + ROW)}" x2="${px(X1)}" y2="${px(y + ROW)}" stroke="#E5E7EB" stroke-width="1.5"/>`);
    b.push(text(name.replace(/^Milestone \d+: /, ''), 0.5, y + ROW * 0.68, 20, { bold: !z }));
    if (z) b.push(`<rect x="${px(xAt(a))}" y="${px(y + 0.065)}" width="${px(xAt(z) - xAt(a))}" height="${px(ROW - 0.13)}" rx="2" fill="${col}"/>`);
    else { const cx = px(xAt(a)), cy = px(y + ROW / 2), r = 10; b.push(`<path d="M${cx},${cy - r} L${cx + r},${cy} L${cx},${cy + r} L${cx - r},${cy} z" fill="#000000"/>`); }
  });
  b.push(text('Rough plan. Dates will move once the official course calendar is in.', 0.5, 7.2, 19, { italic: true, color: '#6B7280' }));
  fs.writeFileSync(path.join(OUT, 'timeline.svg'), doc(b));
}
console.log('wrote pdr/block-diagram-pi.svg and pdr/timeline.svg');
