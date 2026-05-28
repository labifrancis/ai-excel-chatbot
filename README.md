# 📊 Excel AI Agent

A web app where users ask plain‑English questions about a spreadsheet stored on
the server, and the **Claude API** answers them — grounded only in the data.

- **Frontend:** TypeScript + HTML + CSS (no framework, no bundler)
- **Backend:** Vercel serverless functions (TypeScript)
- **Excel parsing:** [SheetJS (`xlsx`)](https://sheetjs.com/) reads the workbook on the server
- **AI:** Anthropic Claude (`claude-opus-4-8` by default) with prompt caching

```
┌────────────┐   POST /api/ask    ┌──────────────────┐   Messages API   ┌────────┐
│  Browser   │ ─────────────────▶ │ Vercel function  │ ───────────────▶ │ Claude │
│ (app.js)   │ ◀───────────────── │ reads data.xlsx  │ ◀─────────────── │        │
└────────────┘    { answer }      └──────────────────┘                  └────────┘
```

## Project structure

```
.
├── api/
│   ├── ask.ts            # POST: question -> Claude answer (reads the workbook)
│   └── info.ts           # GET: sheet names, columns, row counts
├── lib/
│   └── excel.ts          # Loads & caches the workbook, renders it as CSV text
├── data/
│   └── data.xlsx         # The spreadsheet the agent reads (swap with your own)
├── public/
│   ├── index.html        # UI
│   ├── styles.css        # Styling
│   └── app.js            # Compiled from src/frontend/app.ts (build output)
├── src/frontend/
│   └── app.ts            # Frontend TypeScript source
├── scripts/
│   └── generate-sample.mjs  # Creates the sample data/data.xlsx
├── tsconfig.json         # Type-checks api/ + lib/
├── tsconfig.frontend.json# Compiles src/frontend -> public/app.js
└── vercel.json           # Build + bundles data/** into the functions
```

## Quick start (local)

```bash
npm install
npm run generate:sample      # creates data/data.xlsx (skip if you add your own)
npm run build                # compiles the frontend to public/app.js
cp .env.example .env.local   # then put your real ANTHROPIC_API_KEY in it
npx vercel dev               # runs the static site + /api functions locally
```

Open the printed URL (usually http://localhost:3000) and start asking questions.

> No `vercel` CLI? Install with `npm i -g vercel`, or just deploy and test in the
> cloud. The static front end also opens directly, but the `/api` routes need the
> serverless runtime (`vercel dev` or a deployment) to work.

## Use your own spreadsheet

Replace `data/data.xlsx` with any `.xlsx` workbook. Multiple sheets are
supported — each becomes its own labelled section in the prompt. The first row
of each sheet is treated as the header. No code changes needed; redeploy and the
agent reads the new file. (To point at a different filename, set
`EXCEL_FILE_PATH`.)

## Deploy

### Vercel (recommended)

1. Push this folder to a Git repo (GitHub/GitLab/Bitbucket).
2. In Vercel, **New Project → Import** the repo. The settings come from
   `vercel.json` (build command `npm run build`, output `public`).
3. Add the environment variable **`ANTHROPIC_API_KEY`** (Project → Settings →
   Environment Variables).
4. Deploy. Or from the CLI:

   ```bash
   npm i -g vercel
   vercel            # preview
   vercel --prod     # production
   ```

> **Make sure `data/data.xlsx` is committed** (it is not git‑ignored). It is what
> the deployed functions read. Run `npm run generate:sample` first if you haven't
> added your own.

### Netlify

This is optimized for Vercel, but it runs on Netlify with a small shim:

1. Move the functions: create `netlify/functions/ask.ts` and `info.ts` that
   re-export the handlers, or set `[functions] directory = "api"` and adapt the
   handler signature to Netlify's `(event, context)`.
2. Add `netlify.toml`:
   ```toml
   [build]
   command = "npm run build"
   publish = "public"
   [functions]
   node_bundler = "esbuild"
   included_files = ["data/**"]
   ```
3. Set `ANTHROPIC_API_KEY` in Site settings → Environment variables.

The Vercel path is simpler — prefer it unless you specifically need Netlify.

## How it works

1. `lib/excel.ts` reads `data/data.xlsx` once per cold start (cached by file
   mtime) and renders every sheet as CSV text.
2. `api/ask.ts` sends that text as a **cached** system prompt plus the user's
   question to Claude. Caching means each follow-up question reuses the data
   prefix at ~10% of the input cost.
3. The model is instructed to answer only from the data and to show its working
   for any calculations.

## Configuration

| Variable           | Required | Default            | Purpose                          |
| ------------------ | -------- | ------------------ | -------------------------------- |
| `ANTHROPIC_API_KEY`| Yes      | —                  | Auth for the Claude API          |
| `ANTHROPIC_MODEL`  | No       | `claude-opus-4-8`  | Model to use                     |
| `EXCEL_FILE_PATH`  | No       | `data/data.xlsx`   | Path to the workbook to read     |

## Security notes

- The API key lives only in server-side environment variables — it is never sent
  to the browser.
- Questions are length-capped and the model is constrained to the provided data.
- The whole sheet is sent to the model as context; don't load a workbook with
  data you wouldn't want processed by the API.
