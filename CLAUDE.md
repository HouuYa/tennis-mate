# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

---

# Project: Tennis Mate

Mobile web app for doubles meetups: rotation, scoring, rankings. The users are Korean club players, mostly on phones and not developers. Read [ARCHITECTURE.md](./ARCHITECTURE.md) before changing storage, scheduling or admin code; it has the diagrams.

## Commands

```bash
npm run dev      # http://localhost:3000, no admin login (Netlify Functions do not run)
netlify dev      # with admin login; needs the ADMIN_* and SUPABASE_SECRET_KEY values in .env.local
npm test         # vitest on utils, services, netlify
npm run build    # does not type-check
```

- For a build you will inspect or share, blank the Gemini key so it is not baked into the bundle: `VITE_GEMINI_API_KEY= npm run build` (Bash).
- `npx tsc --noEmit` already reports old errors (`AnalyticsView`, `ResultShare`, `SupabaseDataService`, Deno functions). Compare before and after; add none.
- `test-cloud-guest-modes.spec.cjs` is an old script, not a vitest test. Plain `npx vitest run` reports it as failed; use `npm test`.

## Three storage modes

`LOCAL`, `GOOGLE_SHEETS` and `CLOUD` share the same screens. A change to players, matches, rankings or saving must be checked in all three.

- `LOCAL` saves on every change. The other two keep a draft in localStorage and send unsaved matches when the user saves or ends the meetup.
- Saving to Google Sheets always adds a row, so a saved match must never be sent again. Only `updateMatch` changes a row, and only one the script marked with `{row: n}`: an older script would add a row instead. Players there are identified by name.
- Users have real records under the current localStorage keys. If a key or format changes, keep reading the old one.
- The Apps Script exists in three places: `services/appsScript.ts` and both `GOOGLE_SHEETS_SETUP_GUIDE_*.md`. A test compares them. Scripts that users already deployed do not update, so the app must keep working with the old one (100 rows, 9 columns).
- Personal notes (`utils/notes.ts`) stay on the phone in all three modes. Never write them to the sheet or Supabase; they leave the phone only when the user asks the AI.
- Stats are derived from matches. Do not store them.
- In `CLOUD`, saved matches are deleted and players are renamed only on the admin page. Do not add those writes to the public screens.

## Production data and secrets

- Local, preview and production all use the **same live Supabase database**. Tests and UI checks must mock Supabase, or only read.
- This repository is public. Never commit or print values from `.env.local`; list the names in `.env.local.example`.
- Anything named `VITE_*` ships to every visitor. Never use that prefix for a secret, and never set `VITE_GEMINI_API_KEY` on Netlify.
- `SUPABASE_SECRET_KEY` bypasses RLS. Use it only in `netlify/functions/admin-ops.ts`, after the JWT check.
- Do not restore public delete policies to fix an admin error. `supabase_schema.sql` still contains them, so on a new database apply `supabase/migrations/` after it.
- `tennis_rules` and the `tennis-rag-query` function are shared with the Tennis_Rules_RAG repository. Check both apps when changing them.
- Do not write Gemini model names into the code. The list comes from Google; the default is a `-latest` name.
- Get the user's yes before merging to `main` (it deploys to production), changing the database, or deleting data.

## UI

- Use the colour and font names in `tailwind.config.js`, not raw values. Text contrast at least 4.5:1, touch targets at least 44px.
- Use `components/Dialog.tsx` for anything that opens over the page. Load big screens through `components/laterScreens.tsx`.
- Check at 360px wide first, then on desktop.
- UI text is Korean: short, polite (`-습니다`, `-세요`), no developer words such as session, sync or mode.

## Documents

- Korean documents: explain with a Mermaid diagram, table or screenshot where it helps. Use invented player names in pictures.
- Before finishing Korean text, check it for translated-sounding and AI-sounding phrasing with the `ko-lint:ko-lint` and `humanize-korean` skills, and fix what they find.
- When behaviour changes, update README and ARCHITECTURE in the same pull request, plus DEPLOYMENT, SECURITY or the Sheets guides if affected. Open work goes in `TODO.md`, finished releases in `HISTORY.md`.
- Line endings are mixed (CRLF and LF). Keep each file's own, so diffs show only real changes.
