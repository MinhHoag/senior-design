# Connect the tracker website to Notion

Notion is the backend. The website reads and writes everything through a small Cloudflare Worker that holds the Notion key, so the key never reaches the browser.

```
website (GitHub Pages)  ->  Worker (Cloudflare)  ->  Notion
```

## 1. Notion key (5 minutes)

1. Go to notion.so/profile/integrations, click **New integration**, type **Internal**, name it "Blind Spot tracker".
2. Under **Capabilities**, allow read content, update content and insert content.
3. Copy the **Internal integration secret**.
4. Open the **Senior Design Project** page in Notion, click **...** then **Connections**, and add "Blind Spot tracker". This gives it access to Tasks, Team, Issues & Report Drafts and Course Calendar.

## 2. Deploy the Worker

```
cd worker
npx wrangler login
npx wrangler secret put NOTION_TOKEN      # paste the secret from step 1
npx wrangler deploy
```

Copy the URL it prints, for example `https://blind-spot-tracker-api.yourname.workers.dev`.
Check it: open `<that URL>/api/state` in a browser. You should see JSON with your tasks.

## 3. Point the website at the Worker

Edit `tracker/config.js`:

```js
window.TRACKER_API = 'https://blind-spot-tracker-api.yourname.workers.dev';
```

## 4. Publish the website

Push the repo to GitHub, then **Settings > Pages > Deploy from branch**, folder `/tracker` (or copy `tracker/` to a `docs/` folder and pick `/docs`).
Then lock the Worker to your site: in `worker/wrangler.toml` set `ALLOWED_ORIGINS = "https://yourname.github.io"` and run `npx wrangler deploy` again.

## What the website can do

| On the website | Saved in Notion as |
|---|---|
| Tick or untick a task or team goal | Tasks: **Done** |
| Type your name | Team: page title (replaces P1 to P5 everywhere) |
| Write a note on a task | Tasks: **Notes** |
| Change a due date | Tasks: **Due date** |
| Upload a screenshot or file as proof | Tasks: image in the task page, first file also in **Proof** |
| Add a task or team goal | New row in Tasks |
| Log an issue (what happened, tried, why, impact, next step) | New page in Issues & Report Drafts, with those headings |
| Change an issue's status, add an update | Issue status, a dated line in the page |
| Write a report draft, test result or meeting note | New page in Issues & Report Drafts |
| Add a course date (a "Break" adds a break column) | New row in Course Calendar |

The site re-reads Notion every minute, so edits made directly in Notion show up too.

## How the Gantt chart reads Notion

Keep the chart compact: it shows a short label for each block of work, not every task.

| Chart part | Comes from |
|---|---|
| Columns (PDR, Week 1 to Week 12) | Tasks: **Week** select options |
| Bar label (e.g. "Calibrate + coverage") | Tasks: **Block**, a short title of 1 to 3 words |
| Bar length | Consecutive weeks for one role with the same **Block** merge into one bar |
| Bar line (progress) | Share of that block's tasks marked **Done** |
| Red outline | A task in the block is past its **Due date** and not done |
| Phase row | Course Calendar rows with Kind = **Phase** (start and end date) |
| Grey break column | Course Calendar rows with Kind = **Break** |
| Team goals row | Tasks with Type = **goal** |

When you change the plan in Notion to match real progress:

- Give every task a short **Block** (e.g. "Drivers", "Rig in use"). The full detail stays in the task title, which shows in the checklist, not on the chart.
- Use the exact same **Block** text in consecutive weeks to make one long bar. A different text starts a new bar.
- Move a task to another week by changing its **Week**. The bar moves with it.
- A task with no **Block** shows as "N tasks" on the chart.

## Notes

- Anyone with the website link can make changes. Share it only with the team.
- Notion allows about 3 requests per second. Normal team use is far below that.
- Without a Worker URL in `config.js`, the site runs in demo mode with sample data, and changes stay in that browser only.
- `tracker/sample.json` is the demo data. Rebuild it from an old plan with `node scripts/make-sample.mjs <old index.html>`.
