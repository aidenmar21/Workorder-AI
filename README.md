# School Facilities (Grokathon schools dataset)

Staff report room problems on a clickable floor map. Grok drafts the work order. Admins route the job (In-House / Outsourced / Needs Review), see cost estimates grounded in the dataset, keep one shared impact-per-dollar ranking, and collect phone quotes for Outsourced jobs. The calls are simulated until real telephony credentials are configured.

Data: `data/schools/` was downloaded from https://github.com/Enlaye/Grokathon/tree/main/data/schools (CSV/JSON files only; the large energy CSV, sqlite copy and PDFs were skipped).
- Floor maps: room numbers found in `SIMULATED_work_orders.csv` per building (floor = first digit). These are schematic, not architectural plans. The default building is Boston Latin Academy (BPS-049).
- Cost comparables: rows of `SIMULATED_work_orders.csv` with labor hours and material cost. Total = material + hours × `LABOR_RATE_USD`, which is an assumption because the dataset has hours but no rates.
- Equity / enrollment: `DERIVED_school_buildings.csv`. Priorities: `SIMULATED_district_context.json`.

## Setup
```bash
npm install
npx playwright install --with-deps chromium   # only for e2e tests
export XAI_API_KEY=...                        # never commit it
```

## Run
```bash
npm run reset     # fresh state — see below. This is the ONLY way to reset: there is no reset button in the UI
npm start         # http://localhost:3000  (PORT to change)
npm run demo      # optional: reset the RUNNING app and load the full demo scenario via the API
```
`npm run reset` works whether or not the server is running. If a server is up for this `VAR_DIR` (port in `var/server.json`, or `$PORT`, default 3000), the script calls `POST /api/admin/reset` so the live database handle is closed and reopened in-process. If no server is reachable, it resets the SQLite files (`var/app.db`, `-wal`, `-shm`) and `var/uploads` directly. Do not delete `app.db` by hand while the server is running — that leaves stale data or can crash the process. The footer also has a "Reset demo to fresh state" button, which hits the same endpoint.

**Reset is not in the UI** (not on the staff page, the admin pages or the 404 page). `npm run reset` is a developer tool: it needs the server running with `NODE_ENV` unset (dev/test). With `NODE_ENV=production`, `POST /api/admin/reset` returns 403, and `npm run reset` refuses to run (and never falls back to deleting a live server's files when the server refuses). `npm run demo` also needs the reset endpoint, so it works in dev only.

Pages: `#/report` (staff), `#/in-house`, `#/outsourced`, `#/needs-review`, `#/wo/<id>` (job detail: estimate sources, quotes, calls, history).

## Tests (live Grok calls; each suite starts its own server on a fresh temp DB)
```bash
npm run test:api   # node:test: unit + classifier + CSS contrast/mobile rules + idempotency + live-Grok API checks (incl. server restart and CLI reset)
npm run test:e2e   # Playwright headless (desktop walkthrough + Phase 1 UX checks incl. a 390px touch viewport); screenshots -> /workspace/school-facilities-shots
```

## Environment variables
| Var | Default | Purpose |
|---|---|---|
| `XAI_API_KEY` | (required) | xAI key for all Grok calls. Read from the environment only. |
| `GROK_MODEL` | `grok-4.20-0309-non-reasoning` | Triage (incl. photo vision), dedupe, routing, estimates, call scripts, simulated vendor role-play |
| `GROK_SEARCH_MODEL` | = `GROK_MODEL` | Vendor search via xAI Responses API `web_search` tool (live web) |
| `PORT` | 3000 | HTTP port |
| `VAR_DIR` / `DB_PATH` | `./var`, `./var/app.db` | SQLite + uploaded photos |
| `LABOR_RATE_USD` | 95 | Assumed loaded labor rate for comparables |
| `MIN_COMPARABLES` | 5 | Below this, the estimate shows "Insufficient data" |
| `MAX_ESTIMATE_USD` | 1000000 | Server rejects Grok ranges whose high exceeds this |
| `MAX_RANGE_RATIO` | 20 | Server rejects Grok ranges wider than this multiple (high/low) |
| `TELEPHONY_PROVIDER` | `simulated` | `twilio` dials for real **only if** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` are set |
| `NODE_ENV` | unset | `production` disables `POST /api/admin/reset` (403) and `npm run reset` |
| `ALLOW_RESET` | on | Set `0` to disable the reset endpoint in any environment |

## Behaviour notes
- **Photo step reads as required:** the photo field comes first, is labelled "Photo" with a visible "Required" tag, and the Analyze button is described by "Add a photo to continue" until a photo is attached.
- **Errors are inline:** a message appears next to the field that needs fixing (`role="alert"`, `aria-invalid`, `aria-describedby`), and what was typed is kept. Toasts are only for confirmations. They live in one `aria-live="polite"` region, stay inside the viewport on phones, and are cleared when you move to another page.
- **Status is never color only:** a room with open work orders shows an icon plus the word "Open" (one job) or a count badge such as "2 open" (several), and its accessible name says so ("Room 204, 2 open work orders").
- **Double taps are safe:** buttons disable while a request is in flight, and every `POST /api/...` from the UI carries an `Idempotency-Key`. The server stores the first successful (2xx) response for the key for 24 hours, replays it for repeats (`Idempotent-Replay: true`), makes a concurrent duplicate wait for the first request, and answers `422` if a key is reused for a different request. Requests without the header behave as before. A failed network request is retried with the same key.
- **Design tokens (WCAG):** `public/styles.css` `:root` holds the colors copied from the UX mockups. Muted text is `#5c6372` (5.57:1 on the page background, 6.03:1 on white), and control borders are `#7a808d` (3.66:1 on the page background, 3.96:1 on white). `tests/css.test.js` recomputes these ratios.
- **Mobile:** form controls are 16px (no iOS zoom), the modal uses `88dvh`, hover styles only apply on hover-capable devices, buttons are at least 44px tall on touch screens or narrow windows, nav links wrap whole instead of splitting mid-word, and the page never scrolls sideways at 390px (wide tables scroll inside their card).
- **Photo required:** every report, including a second report linked to an existing work order, must include a photo. Analyze and Submit stay disabled in the UI with the message "Add a photo to continue" until a photo is attached. A note is optional. `POST /api/reports/analyze` and `POST /api/reports` reject requests with no photo. Fixture images in `tests/fixtures/` are generated drawings, not real school photos.
- **Dedupe:** Grok compares a new report with the **open** work orders in the same room and suggests linking it. Staff confirm or create a separate order. The server rejects `link_to` unless the target is Open, in the same building and room.
- **Routing:** Grok suggests a route and explains why. A confidence below 0.55 goes to Needs Review. Admin moves are logged and the Grok history is kept. Confirming scope re-runs routing and the estimate.
- **Estimates:** the dataset comparables (SIMULATED in-house tickets) are nearly flat across trades, so they are treated as a floor, not a price list. Grok also gets `data/public_benchmarks.json`: public benchmark ranges per trade with source URLs (labeled **estimates, not quotes**; national/Boston homeowner or small-commercial pricing, not school contract rates). There is **no** server-side ±50% cap, including for outsourced jobs (mobilization, access equipment, permit and warranty are added as explicit assumptions). For in-house jobs the prompt asks Grok to price from a matching public benchmark when there is one, and otherwise to stay near the comparables' P25–P90; that ±50% guidance is prompt-only. The server accepts a range only when `low > 0`, `high >= low`, `high` is at most `$MAX_ESTIMATE_USD` (default $1,000,000) and `high/low` is at most `MAX_RANGE_RATIO` (default 20). Absurd or invalid ranges are treated as "Insufficient data". Each estimate shows `basis` (comparables / public benchmark / mixed), `confidence`, assumptions, cited records and benchmark links. Cited IDs are checked server-side. With no comparables and no confirmed scope, or when nothing supports a range, the app shows "Insufficient data".
- **Scope:** comes only from Grok's triage (`scope_clarity`) or an admin "Confirm scope"; routing no longer flips it automatically.
- **Admin cost override:** an admin can enter an internal cost for a job (labeled, reason logged). Ranking cost basis order: selected quote > admin cost override > Grok estimate midpoint. Grok's estimate is always kept visible. The demo uses it on the in-house comparison job (WO-0004) to pin its cost between the roof job's Grok-estimate and $4,500-quote values, so the rank swap is deterministic regardless of Grok's exact estimate.
- **Suggested vendors:** `data/seed_vendors.json` (Boston roofing/HVAC/electrical/plumbing, from public pages) can be added to a work order by trade. They are labeled "Unverified, not called", never approved and never dialed.
- **Ranking:** one list across In-House and Outsourced. Impact points (urgency, health/safety, asset protection, area, equity %, linked reports) are divided by the cost in $k. The cost is the selected quote, or else the midpoint of Grok's estimate. Only scoped, priced, routed jobs are ranked. Urgent unranked jobs stay listed for inspection. Admin overrides (CRITICAL > HIGH > none > LOW) sort first.
- **Calls:** a number must be approved **for that work order**, and the server checks this. The UI shows the number and Grok's script before dialing, and dialing requires that preview token. Mode is diagnostic pricing when scope is unconfirmed and a repair quote once it is confirmed. Each call captures price, inclusions, exclusions and availability.
- **Simulated personas** (fake numbers): `+1-555-0101` = Vendor A, $3,000, excludes access equipment. `+1-555-0102` = Vendor B, $4,500, includes it. These two demo persona quotes stay in the scope-difference comparison (still labeled SIMULATED). Any other number in simulated mode, including `+1-555-0100` ("my test number"), gets a Grok role-played vendor answer tagged **Simulated test call**. Test-call quotes are excluded from the comparable comparison and cannot be selected for ranking. Replace the test number with your own in the UI if you want to try a real number (still simulated unless Twilio is configured).

## Other work in this repository

`main` previously held only a short README for a separate photo-to-work-order app (Boston Public Schools facilities, Grok Bot Hackathon, Massachusetts Infrastructure / Schools track). That Next.js MVP — photo classification, a Quincy Elementary facilities desk, an in-house vs outsource rule, and simulated quote approval — is on branch `workorder-ai-mvp` in [pull request #1](https://github.com/aidenmar21/Workorder-AI/pull/1). This tree is the school facilities work-order app above and does not replace that branch.
