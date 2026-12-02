// Blind Spot tracker API: a thin proxy between the public website and Notion.
// The Notion token lives only here (as a Worker secret), never in the browser.

const NOTION = 'https://api.notion.com/v1';
const VERSION = '2025-09-03';

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const url = new URL(req.url);
      const res = await route(req, url, env);
      return json(res, 200, cors);
    } catch (e) {
      const status = e.status || 500;
      return json({ error: e.message || 'Server error' }, status, cors);
    }
  }
};

async function route(req, url, env) {
  const p = url.pathname.replace(/\/+$/, '');
  const m = (re) => p.match(re);
  let r;
  if (req.method === 'GET' && p === '/api/state') return state(env);
  if (req.method === 'POST' && p === '/api/tasks') return createTask(env, await body(req));
  if (req.method === 'GET' && (r = m(/^\/api\/tasks\/([\w-]+)\/comments$/))) return listComments(env, r[1]);
  if (req.method === 'POST' && (r = m(/^\/api\/tasks\/([\w-]+)\/comments$/))) return addComment(env, r[1], await body(req));
  if (req.method === 'PATCH' && (r = m(/^\/api\/tasks\/([\w-]+)$/))) return updateTask(env, r[1], await body(req));
  if (req.method === 'POST' && (r = m(/^\/api\/tasks\/([\w-]+)\/proof$/))) return addProof(env, r[1], req);
  if (req.method === 'PATCH' && (r = m(/^\/api\/people\/([\w-]+)$/))) return renamePerson(env, r[1], await body(req));
  if (req.method === 'POST' && p === '/api/issues') return createIssue(env, await body(req));
  if (req.method === 'PATCH' && (r = m(/^\/api\/issues\/([\w-]+)$/))) return updateIssue(env, r[1], await body(req));
  if (req.method === 'POST' && (r = m(/^\/api\/issues\/([\w-]+)\/note$/))) return appendNote(env, r[1], await body(req));
  if (req.method === 'POST' && p === '/api/milestones') return createMilestone(env, await body(req));
  throw httpError(404, 'Not found');
}

// ---------- Notion helpers ----------
async function notion(env, path, init = {}) {
  const headers = { Authorization: `Bearer ${env.NOTION_TOKEN}`, 'Notion-Version': VERSION, ...(init.headers || {}) };
  if (init.body && typeof init.body === 'string') headers['Content-Type'] = 'application/json';
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(NOTION + path, { ...init, headers });
    if (r.status === 429) { await sleep(1000 * (attempt + 1)); continue; }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw httpError(r.status === 404 ? 404 : 502, `Notion: ${data.message || r.status}`);
    return data;
  }
  throw httpError(503, 'Notion is busy, try again in a moment');
}
async function queryAll(env, dsId) {
  const out = []; let cursor;
  do {
    const d = await notion(env, `/data_sources/${dsId}/query`, { method: 'POST', body: JSON.stringify({ page_size: 100, start_cursor: cursor }) });
    out.push(...d.results); cursor = d.has_more ? d.next_cursor : undefined;
  } while (cursor);
  return out;
}
const text = (prop) => (prop?.title || prop?.rich_text || []).map((t) => t.plain_text).join('');
const sel = (prop) => prop?.select?.name || '';
const rel = (prop) => (prop?.relation || []).map((x) => x.id);
const date = (prop) => prop?.date?.start || '';
const files = (prop) => (prop?.files || []).map((f) => ({ name: f.name, url: f.file?.url || f.external?.url || '' }));
const rt = (s) => [{ type: 'text', text: { content: String(s || '').slice(0, 1900) } }];
const id = (s) => String(s).replace(/-/g, '');

// ---------- read ----------
async function state(env) {
  const [schema, tasks, people, issues, milestones] = await Promise.all([
    notion(env, `/data_sources/${env.TASKS_DS}`),
    queryAll(env, env.TASKS_DS),
    queryAll(env, env.TEAM_DS),
    queryAll(env, env.ISSUES_DS),
    queryAll(env, env.CALENDAR_DS)
  ]);
  return {
    notionUrl: env.NOTION_PAGE_URL || '',
    weeks: (schema.properties?.Week?.select?.options || []).map((o) => o.name),
    people: people.map((p) => ({ id: id(p.id), name: text(p.properties.Name), slot: sel(p.properties.Slot), role: text(p.properties.Role), url: p.url }))
      .sort((a, b) => a.slot.localeCompare(b.slot)),
    tasks: tasks.map((t) => ({
      id: id(t.id), url: t.url, title: text(t.properties.Task), personId: rel(t.properties.Person).map(id)[0] || '',
      week: sel(t.properties.Week), type: sel(t.properties.Type) || 'task',
      start: t.properties['Due date']?.date?.end ? date(t.properties['Due date']) : '',
      due: t.properties['Due date']?.date?.end || date(t.properties['Due date']),
      done: !!t.properties.Done?.checkbox, notes: text(t.properties.Notes), proof: files(t.properties.Proof),
      block: text(t.properties.Block),
      edited: t.last_edited_time
    })),
    issues: issues.map((i) => ({
      id: id(i.id), url: i.url, title: text(i.properties.Title), entryType: sel(i.properties['Entry type']),
      personId: rel(i.properties.Person).map(id)[0] || '', taskId: rel(i.properties['Related task']).map(id)[0] || '',
      status: sel(i.properties['Issue status']), section: sel(i.properties['Report section']),
      date: date(i.properties.Date), summary: text(i.properties.Summary), attachments: files(i.properties.Attachments),
      created: i.created_time
    })).filter((i) => !i.title.includes('<')), // hide the template pages
    milestones: milestones.map((m) => ({
      id: id(m.id), url: m.url, title: text(m.properties.Milestone), date: date(m.properties.Date),
      end: m.properties.Date?.date?.end || '',
      kind: sel(m.properties.Kind), required: text(m.properties["What's required"]), source: text(m.properties.Source)
    })),
    loadedAt: new Date().toISOString()
  };
}

// ---------- write ----------
function taskProps(b) {
  const props = {};
  if ('done' in b) props.Done = { checkbox: !!b.done };
  if ('notes' in b) props.Notes = { rich_text: rt(b.notes) };
  if ('due' in b || 'start' in b) {
    if (b.start && (!b.due || b.start > b.due)) throw httpError(400, 'Start date must be on or before the due date');
    props['Due date'] = { date: b.due ? { start: b.start || b.due, end: b.start ? b.due : null } : null };
  }
  if ('title' in b) props.Task = { title: rt(b.title) };
  if ('week' in b) props.Week = b.week ? { select: { name: b.week } } : { select: null };
  if ('type' in b) props.Type = { select: { name: b.type || 'task' } };
  if ('personId' in b) props.Person = { relation: b.personId ? [{ id: b.personId }] : [] };
  return props;
}
async function updateTask(env, taskId, b) {
  if ('due' in b && !('start' in b)) {
    const page = await notion(env, `/pages/${taskId}`);
    b.start = b.due && page.properties['Due date']?.date?.end ? date(page.properties['Due date']) : '';
  }
  await notion(env, `/pages/${taskId}`, { method: 'PATCH', body: JSON.stringify({ properties: taskProps(b) }) });
  return { ok: true };
}
async function createTask(env, b) {
  if (!b.title?.trim()) throw httpError(400, 'A task needs a name');
  const page = await notion(env, '/pages', { method: 'POST', body: JSON.stringify({ parent: { type: 'data_source_id', data_source_id: env.TASKS_DS }, properties: taskProps(b) }) });
  return { ok: true, id: id(page.id), url: page.url };
}
async function renamePerson(env, personId, b) {
  const name = String(b.name || '').trim().slice(0, 40);
  if (!name) throw httpError(400, 'Type a name');
  await notion(env, `/pages/${personId}`, { method: 'PATCH', body: JSON.stringify({ properties: { Name: { title: rt(name) } } }) });
  return { ok: true };
}
async function addProof(env, taskId, req) {
  const form = await req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') throw httpError(400, 'Choose an image or file');
  if (file.size > 20 * 1024 * 1024) throw httpError(400, 'File is over 20 MB');
  // 1. create the upload, 2. send the bytes, 3. attach to the page
  const up = await notion(env, '/file_uploads', { method: 'POST', body: JSON.stringify({ filename: file.name, content_type: file.type || 'application/octet-stream' }) });
  const fd = new FormData(); fd.append('file', file, file.name);
  await notion(env, `/file_uploads/${up.id}/send`, { method: 'POST', body: fd });
  const isImage = (file.type || '').startsWith('image/');
  await notion(env, `/blocks/${taskId}/children`, { method: 'PATCH', body: JSON.stringify({ children: [
    isImage ? { type: 'image', image: { type: 'file_upload', file_upload: { id: up.id } } }
            : { type: 'file', file: { type: 'file_upload', file_upload: { id: up.id }, name: file.name } }
  ] }) });
  // The Proof column keeps the first file (Notion cannot re-send existing hosted files); every file is in the page body.
  const page = await notion(env, `/pages/${taskId}`);
  if (!(page.properties.Proof?.files || []).length) {
    const up2 = await notion(env, '/file_uploads', { method: 'POST', body: JSON.stringify({ filename: file.name, content_type: file.type || 'application/octet-stream' }) });
    const fd2 = new FormData(); fd2.append('file', file, file.name);
    await notion(env, `/file_uploads/${up2.id}/send`, { method: 'POST', body: fd2 });
    await notion(env, `/pages/${taskId}`, { method: 'PATCH', body: JSON.stringify({ properties: { Proof: { files: [{ type: 'file_upload', file_upload: { id: up2.id }, name: file.name }] } } }) });
  }
  return { ok: true };
}
function issueProps(b) {
  const props = {};
  if ('title' in b) props.Title = { title: rt(b.title) };
  if ('entryType' in b) props['Entry type'] = { select: { name: b.entryType } };
  if ('status' in b) props['Issue status'] = b.status ? { select: { name: b.status } } : { select: null };
  if ('section' in b) props['Report section'] = b.section ? { select: { name: b.section } } : { select: null };
  if ('summary' in b) props.Summary = { rich_text: rt(b.summary) };
  if ('personId' in b) props.Person = { relation: b.personId ? [{ id: b.personId }] : [] };
  if ('taskId' in b) props['Related task'] = { relation: b.taskId ? [{ id: b.taskId }] : [] };
  if ('date' in b) props.Date = b.date ? { date: { start: b.date } } : { date: null };
  return props;
}
const para = (s) => ({ type: 'paragraph', paragraph: { rich_text: rt(s) } });
const heading = (s) => ({ type: 'heading_2', heading_2: { rich_text: rt(s) } });
async function createIssue(env, b) {
  if (!b.title?.trim()) throw httpError(400, 'Give it a title');
  const children = [];
  for (const [h, v] of (b.sections || [])) { children.push(heading(h)); if (v) String(v).split(/\n{2,}/).forEach((t) => children.push(para(t))); }
  const page = await notion(env, '/pages', { method: 'POST', body: JSON.stringify({ parent: { type: 'data_source_id', data_source_id: env.ISSUES_DS }, properties: issueProps(b), children }) });
  return { ok: true, id: id(page.id), url: page.url };
}
async function updateIssue(env, issueId, b) {
  await notion(env, `/pages/${issueId}`, { method: 'PATCH', body: JSON.stringify({ properties: issueProps(b) }) });
  return { ok: true };
}
async function appendNote(env, pageId, b) {
  if (!b.text?.trim()) throw httpError(400, 'Write something first');
  const stamp = new Date().toISOString().slice(0, 10);
  await notion(env, `/blocks/${pageId}/children`, { method: 'PATCH', body: JSON.stringify({ children: [para(`${stamp}: ${b.text}`)] }) });
  return { ok: true };
}
async function createMilestone(env, b) {
  if (!b.title?.trim() || !b.date) throw httpError(400, 'A course date needs a name and a date');
  const props = { Milestone: { title: rt(b.title) }, Date: { date: { start: b.date } } };
  if (b.kind) props.Kind = { select: { name: b.kind } };
  if (b.required) props["What's required"] = { rich_text: rt(b.required) };
  if (b.source) props.Source = { rich_text: rt(b.source) };
  const page = await notion(env, '/pages', { method: 'POST', body: JSON.stringify({ parent: { type: 'data_source_id', data_source_id: env.CALENDAR_DS }, properties: props }) });
  return { ok: true, id: id(page.id) };
}

// ---------- comments (Notion page comments) ----------
async function listComments(env, pageId) {
  const d = await notion(env, `/comments?block_id=${pageId}&page_size=100`);
  return { comments: (d.results || []).map((c) => ({ id: id(c.id), text: (c.rich_text || []).map((t) => t.plain_text).join(''), created: c.created_time })) };
}
async function addComment(env, pageId, b) {
  const textIn = String(b.text || '').trim();
  if (!textIn) throw httpError(400, 'Write a comment first');
  const who = String(b.author || '').trim().slice(0, 40);
  const c = await notion(env, '/comments', { method: 'POST', body: JSON.stringify({ parent: { page_id: pageId }, rich_text: rt(who ? `${who}: ${textIn}` : textIn) }) });
  return { ok: true, id: id(c.id) };
}

// ---------- plumbing ----------
async function body(req) { try { return await req.json(); } catch { throw httpError(400, 'Bad request body'); } }
function corsHeaders(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '*').split(',').map((s) => s.trim());
  const ok = allowed.includes('*') || allowed.includes(origin);
  return { 'Access-Control-Allow-Origin': ok ? (allowed.includes('*') ? '*' : origin) : 'null', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
}
function json(data, status, headers) { return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }); }
function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
