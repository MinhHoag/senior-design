// Builds tracker/sample.json (demo data in the same shape as GET /api/state) from the plan arrays.
// Usage: node scripts/make-sample.mjs <path-to-old-index.html>
import fs from 'node:fs';
const html = fs.readFileSync(process.argv[2], 'utf8');
const src = html.match(/<script>([\s\S]*?)\/\/ ---- data store/)[1];
const ctx = new Function(src + '; return {P, TEAM, START, PDR, col};')();
const { P, TEAM, START, PDR } = ctx;
const day = 864e5, iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const fri = (w) => w === 'PDR' ? PDR : new Date(START.getTime() + ((w <= 8 ? w : w + 1) - 1) * 7 * day + 4 * day);
const wk = (w) => w === 'PDR' ? 'PDR' : 'Week ' + w;
const people = P.map((p, i) => ({ id: 'person' + (i + 1), name: 'P' + (i + 1), slot: 'P' + (i + 1), role: p.t, url: '' }));
const tasks = []; let n = 0;
const add = (title, personId, w, type) => tasks.push({ id: 'task' + (++n), url: '', title, personId, week: wk(w), type, due: iso(fri(w)), done: false, notes: '', proof: [] });
P.forEach((p, i) => {
  for (const [w, list] of Object.entries(p.w)) list.forEach((t) => add('PDR' === w ? 'PDR: ' + t : t, 'person' + (i + 1), w === 'PDR' ? 'PDR' : +w, 'task'));
  p.a[1].forEach((t) => add('Sign-off: ' + t, 'person' + (i + 1), p.a[0], 'sign-off'));
});
TEAM.forEach(([head, items]) => { const [nm, w] = head.split('|'); items.forEach((t) => add(`${nm}: ${t}`, '', w === 'PDR' ? 'PDR' : +w, 'goal')); });
const fill = (t) => t.replace(/\{p(\d)\}/g, 'P$1');
tasks.forEach((t) => t.title = fill(t.title));
const out = { demo: true, notionUrl: 'https://app.notion.com/p/429a892e1d8081969cd5f87ff43d2cb0', weeks: ['PDR', ...Array.from({ length: 12 }, (_, i) => 'Week ' + (i + 1))],
  people, tasks, issues: [], milestones: [{ id: 'm1', url: '', title: 'Spring break', date: '2027-03-15', kind: 'Break', required: '', source: 'Assumed' }], loadedAt: new Date().toISOString() };
fs.writeFileSync('tracker/sample.json', JSON.stringify(out));
console.log('tasks', tasks.length, 'people', people.length);
