<!-- convex-ai-start -->
This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read `convex/_generated/ai/guidelines.md` first** for important guidelines on how to correctly use Convex APIs and patterns. The file contains rules that override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running `npx convex ai-files install`.
<!-- convex-ai-end -->

# Project agents and coding flow

## Description
`wedstrijdformulieren-app` is a React + TypeScript + Convex app for uploading and editing spreadsheets.  
It supports:
- Upload `.xlsx` / `.xls` via drag/drop
- CSV conversion via `/convert` microservice (Excel → CSV, CSV → Excel)
- Persisting sheets in Convex tables (`spreadsheets`, `rows`)
- Export to Excel from UI

## Folder layout
- `/src`
  - `App.tsx` - app shell + selected spreadsheet flow
  - `FileUpload.tsx` - upload + conversion from Excel to CSV → Convex
  - `SpreadsheetEditor.tsx` - grid renderer + edit + Excel export
  - `csv.ts` - CSV helpers (`parseCsv`, `toCsv`)
- `/convex`
  - `schema.ts` - Convex tables
  - `spreadsheets.ts` - Convex queries and mutations
- `/public` static assets
- `vite.config.ts` - `/convert` proxy to local converter service

## Development commands
- `bun install`
- `bun dev`
- `bun build`
- `bun lint`
- `npx convex dev` (for local Convex backend emulation)
- local conversion service should run at `http://127.0.0.1:8080` for Excel import/export

## Convex agent skill use
Use relevant skill when implementing:
- New controlled data model / "component" → `convex-create-component` skill
- Schema changes / migrations → `convex-migration-helper`
- Performance/scale issues → `convex-performance-audit`
- Auth workflows → `convex-setup-auth`
- New project scaffolding → `convex-quickstart`

### Notable patterns
- Keep mutation logic in `convex/spreadsheets.ts`
- Convert .xlsx with backend microservice; UI uses `toCsv` and `parseCsv`
- `rows` table stores `cells` as fixed `string[]`

## Pull request checklist
- [ ] Convex schema change approved w/ migrations if required
- [ ] CSV parser implemented using `@std/csv`
- [ ] spreadsheet row alignment and offset matches UI to Excel
- [ ] error + fallback built for /convert endpoint failures
- [ ] updated `AGENTS.md` and high-level docs for architecture changes