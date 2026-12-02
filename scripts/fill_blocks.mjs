// One-off: fill the Notion "Block" label on each task from its role (P1 to P5) and week.
// Usage: node scripts/fill_blocks.mjs <file with Notion token>
// Only fills empty Block values, so edits made by the team are kept.
import fs from 'node:fs';

const TOKEN = fs.readFileSync(process.argv[2], 'utf8').trim();
const TASKS = '429a892e-1d80-81b5-862f-000bd0cf826e', TEAM = '429a892e-1d80-81a4-bd0c-000b0c444f18';
const H = { Authorization: `Bearer ${TOKEN}`, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' };

// [first week, last week, label] per role; 0 = PDR
const PLAN = {
  P1: [[0, 0, 'Spec + complexity'], [1, 1, 'Pick + order'], [2, 2, 'Drivers'], [3, 4, 'Calibrate + coverage'], [5, 7, 'Mount + data runs'], [8, 9, 'Results'], [10, 11, 'Report'], [12, 12, 'Demo']],
  P2: [[0, 0, 'Spec + risk'], [1, 1, 'Zones + labels'], [2, 3, 'Baseline'], [4, 4, 'First model'], [5, 7, 'Label + retrain'], [8, 9, 'Compare'], [10, 11, 'Report'], [12, 12, 'Demo']],
  P3: [[0, 0, 'Block diagram'], [1, 1, 'Skeleton'], [2, 3, 'Scheduler + faults'], [4, 5, 'Integrate'], [6, 7, 'Reliability tests'], [8, 9, 'Endurance + release'], [10, 11, 'Report'], [12, 12, 'Demo']],
  P4: [[0, 0, 'Spec + labor'], [1, 1, 'Rig sketch'], [2, 3, 'Alerts'], [4, 4, 'Build rig'], [5, 7, 'Rig in use'], [8, 9, 'Re-test'], [10, 11, 'Report'], [12, 12, 'Demo stand']],
  P5: [[0, 0, 'Spec + schedule'], [1, 1, 'Schema + simulator'], [2, 2, 'Telemetry + logger'], [3, 3, 'Dashboard'], [4, 4, 'Ground truth'], [5, 7, 'Analysis tools'], [8, 9, 'Final results'], [10, 11, 'Report'], [12, 12, 'Demo']],
};

async function api(path, init = {}) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch('https://api.notion.com/v1' + path, { ...init, headers: H });
    if (r.status === 429) { await new Promise((s) => setTimeout(s, 1500 * (i + 1))); continue; }
    const d = await r.json();
    if (!r.ok) throw new Error(`${r.status} ${d.message}`);
    return d;
  }
  throw new Error('rate limited');
}
async function all(ds) {
  const out = []; let cursor;
  do { const d = await api(`/data_sources/${ds}/query`, { method: 'POST', body: JSON.stringify({ page_size: 100, start_cursor: cursor }) }); out.push(...d.results); cursor = d.has_more ? d.next_cursor : undefined; } while (cursor);
  return out;
}
const txt = (p) => (p?.title || p?.rich_text || []).map((t) => t.plain_text).join('');

const slot = new Map((await all(TEAM)).map((p) => [p.id, p.properties.Slot?.select?.name]));
const tasks = await all(TASKS);
let done = 0, skipped = 0;
for (const t of tasks) {
  if (txt(t.properties.Block)) { skipped++; continue; }
  const who = slot.get(t.properties.Person?.relation?.[0]?.id);
  const wk = t.properties.Week?.select?.name || '';
  const n = wk === 'PDR' ? 0 : parseInt(wk.replace('Week ', ''), 10);
  const hit = (PLAN[who] || []).find(([a, b]) => n >= a && n <= b);
  if (!hit) { skipped++; continue; }
  await api(`/pages/${t.id}`, { method: 'PATCH', body: JSON.stringify({ properties: { Block: { rich_text: [{ type: 'text', text: { content: hit[2] } }] } } }) });
  done++;
  await new Promise((s) => setTimeout(s, 350)); // stay under Notion's ~3 requests per second
}
console.log(`filled ${done}, skipped ${skipped} (goals, already labelled, or no matching week)`);
