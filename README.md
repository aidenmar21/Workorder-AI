# Workorder AI

Staff pick a room and snap a photo. Grok writes the work order, merges repeat reports of the same problem, judges **urgency by impact**, decides **In-house or Outsourced**, and gives a **cost estimate** (an estimated quote for outsourced jobs). Admins get one job list sorted most-urgent-first and collect phone quotes for outsourced jobs. Calls are simulated until real telephony credentials are configured.

Data: `data/schools/` was downloaded from https://github.com/Enlaye/Grokathon/tree/main/data/schools (CSV/JSON files only; the large energy CSV, sqlite copy and PDFs were skipped).
- Floor maps: room numbers found in `SIMULATED_work_orders.csv` per building (floor = first digit). These are schematic, not architectural plans. The default building is Boston Latin Academy (BPS-049).
- Cost comparables: rows of `SIMULATED_work_orders.csv` with labor hours and material cost. Total = material + hours × `LABOR_RATE_USD`, which is an assumption because the dataset has hours but no rates.
- Equity / enrollment: `DERIVED_school_buildings.csv`. Priorities: `SIMULATED_district_context.json`.

## Setup
```bash
npm install
npx playwright install --with-deps chromium   # only for e2e tests
cp .env.example .env                          # then paste your XAI_API_KEY (never commit .env)
```

## Run
```bash
npm run reset     # fresh state (in demo mode: reloads the sample jobs). There is no reset button in the UI
npm start         # http://localhost:3000  (PORT to change)
npm run demo      # same as reset: reload the sample jobs into the running app
```
`npm run reset` works whether or not the server is running. If a server is up for this `VAR_DIR` (port in `var/server.json`, or `$PORT`, default 3000), the script calls `POST /api/admin/reset` so the live database handle is closed and reopened in-process. If no server is reachable, it resets the SQLite files (`var/app.db`, `-wal`, `-shm`) and `var/uploads` directly. Do not delete `app.db` by hand while the server is running — that leaves stale data or can crash the process.

**Demo mode** (`DEMO_MODE=1` in `.env`, the default): the app opens with 8 pre-written sample jobs (3 outsourced, 5 in-house, labeled "Sample data"; no Grok calls), the report form offers sample photos, and **every report you file is pinned to the top** of its page with a "Your report" tag (newest first), above the sample jobs. Set `DEMO_MODE=0` for real use. With `NODE_ENV=production` or `ALLOW_RESET=0`, `POST /api/admin/reset` returns 403 and `npm run reset` refuses to run.

## Pages
| Page | For | What it does |
|---|---|---|
| `#/` | everyone | Pick: Report a problem or Admin. |
| `#/report` | staff, phone-first | 2 steps: pick the room → take a photo (opens the camera on phones) + optional note → **Send**. Grok does the rest (`POST /api/reports/quick`): write-up, duplicate check (auto-links at ≥70% confidence), urgency, team, price. The confirmation shows the urgency and when to expect action. |
| `#/admin/in-house` | admins | **Admin**, tab 1 (`#/admin` opens here). Each in-house job has **🔔 Notify employees**: tells the district team for that trade (electricians, plumbers, HVAC…) to handle it within the urgency window; in demo mode it is logged in the history, not sent.  Jobs the district's own team fixes. **No quotes.** Most urgent first, each row says when to act ("Within 1–2 school days"). Open / Done. |
| `#/admin/outsourced` | admins | **Admin**, tab 2.  Contractor jobs with Grok's **estimated quote** (or the chosen quote). Most urgent first. Open / Done. |
| `#/job/<id>` | admins | Three answers up top: **Urgency** (why; change it), **Who fixes it** (why; one-click switch), **Estimated quote / cost**. Outsourced jobs then show **Get the actual quote**: set the number once, press **📞 Call for actual quote**, check the script, confirm; the quote appears under *Quotes received* and can be chosen. Other vendors (Grok web search, manual numbers) and *Enter a quote yourself* are folded below. Staff photos and Grok's write-up follow; scope, must-include items, internal cost, pricing sources and history are under **More options**. |

Old links (`#/admin/...`, `#/needs-review`, `#/wo/<id>`, `#/demo`) redirect. Earlier UI versions are kept in `backup/`.

## Tests (live Grok calls; each suite starts its own server on a fresh temp DB)
```bash
npm run test:api   # node:test: unit + classifier + CSS contrast/mobile rules + idempotency + live-Grok API checks (incl. server restart and CLI reset)
npm run test:e2e   # Playwright headless (tests/ui.spec.js): phone staff flow at 390px, admin desktop, quotes, demo mode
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
| `DEMO_MODE` | `1` | Sample jobs, sample photos, your reports pinned on top. `0` for real use |
| `DEMO_CALL_NUMBER` | empty | Number **Call for actual quote** dials (can also be set in the app; saved in the database) |
| `TELEPHONY_PROVIDER` | `simulated` | `twilio` dials for real **only if** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` are set |
| `NODE_ENV` | unset | `production` disables `POST /api/admin/reset` (403) and `npm run reset` |
| `ALLOW_RESET` | on | Set `0` to disable the reset endpoint in any environment |

## Behaviour notes
- **Colors:** cool slate base; cool hues for categories and actions (indigo = brand, buttons, In-house; teal = Outsourced); warm hues only for urgency (red = Emergency, orange = High, slate = Normal, sage = Low), so attention goes to what is urgent. All pairs ≥ 4.5:1, checked in `tests/css.test.js`.
- **Errors are inline:** a message appears next to the field that needs fixing (`role="alert"`, `aria-invalid`, `aria-describedby`), and what was typed is kept. Toasts are only for confirmations. They live in one `aria-live="polite"` region, stay inside the viewport on phones, and are cleared when you move to another page.
- **Status is never color only:** urgency and team are always written out next to their color; rooms with open jobs say "1 open" / "2 open".
- **Double taps are safe:** buttons disable while a request is in flight, and every `POST /api/...` from the UI carries an `Idempotency-Key`. The server stores the first successful (2xx) response for the key for 24 hours, replays it for repeats (`Idempotent-Replay: true`), makes a concurrent duplicate wait for the first request, and answers `422` if a key is reused for a different request. Requests without the header behave as before. A failed network request is retried with the same key.
- **Design tokens:** all colors are `:root` variables in `public/styles.css`.
- **Mobile:** form controls are 16px (no iOS zoom), the modal uses `88dvh`, hover styles only apply on hover-capable devices, buttons are at least 44px tall on touch screens or narrow windows, nav links wrap whole instead of splitting mid-word, and the page never scrolls sideways at 390px (wide tables scroll inside their card).
- **Photo required:** every report must include a photo. Send stays disabled until one is attached, and the API rejects reports without one.
- **Dedupe:** Grok compares a new report with the **open** work orders in the same room. On the one-step staff path it links automatically when confident (≥ 0.7); the more reports a job has, the more impact it carries. The server rejects `link_to` unless the target is Open, in the same building and room.
- **Triage (Grok):** every job gets `urgency` (Emergency / High / Normal / Low) judged by **impact**: safety risk, how many people are affected (room < floor < building), whether damage spreads, whether teaching is blocked, repeat reports. Plus `urgency_reason`, a team (`in_house` or `outsourced`, always one of the two) with a reason, and `needs_inspection` when the cause is unknown (leaks, odors, noises, intermittent faults; not for obvious failures like a light out). Re-runs when a report is linked or the scope is confirmed. An admin-set urgency is kept. Without Grok, a rule of thumb routes licensed trades (roofing, elevator, life safety) outside and flags the job to inspect.
- **Estimates:** Grok prices every job from `data/public_benchmarks.json` (public price pages and hourly rates, labeled estimates not quotes) and the SIMULATED past tickets. Outsourced jobs show an **estimated quote**; in-house jobs an estimated cost. When the job is flagged to inspect first, Grok prices a **diagnostic visit** instead (`kind: "diagnostic"`) until the scope is confirmed. Moving a job between teams re-prices it. The server rejects ranges with `low ≤ 0`, `high < low`, `high > MAX_ESTIMATE_USD` or `high/low > MAX_RANGE_RATIO`, and any range not backed by a cited benchmark or comparable.
- **Scope:** comes only from Grok's triage (`scope_clarity`) or an admin "Confirm scope"; routing no longer flips it automatically.
- **Admin cost override:** an admin can enter an internal cost for a job (labeled, reason logged). Ranking cost basis order: selected quote > admin cost override > Grok estimate midpoint. Grok's estimate is always kept visible. The demo uses it on the in-house comparison job (WO-0004) to pin its cost between the roof job's Grok-estimate and $4,500-quote values, so the rank swap is deterministic regardless of Grok's exact estimate.
- **Suggested vendors:** `data/seed_vendors.json` (Boston roofing/HVAC/electrical/plumbing, from public pages) can be added to a work order by trade. They are labeled "Unverified, not called", never approved and never dialed.
- **Sorting:** one list across both teams: admin priority override first, then urgency, then impact points per $1k (impact = urgency, health/safety, asset protection, area, equity %, linked reports; cost = chosen quote > internal cost > Grok estimate midpoint). Jobs with no price yet are listed after the ranked ones.
- **Calls:** a number must be approved **for that work order**, and the server checks this. The UI shows the number and Grok's script before dialing, and dialing requires that preview token. Mode is diagnostic pricing when scope is unconfirmed and a repair quote once it is confirmed. Each call captures price, inclusions, exclusions and availability.
- **Simulated personas** (fake numbers): `+1-555-0101` = Vendor A, $3,000, excludes access equipment. `+1-555-0102` = Vendor B, $4,500, includes it. These two demo persona quotes stay in the scope-difference comparison (still labeled SIMULATED). Any other number in simulated mode, including `+1-555-0100` ("my test number"), gets a Grok role-played vendor answer tagged **Simulated test call**. Test-call quotes are excluded from the comparable comparison and cannot be selected for ranking. Replace the test number with your own in the UI if you want to try a real number (still simulated unless Twilio is configured).

- **Call for actual quote:** pressing the button approves that number **for that job only** (logged), shows the number and Grok's script, and nothing dials until you confirm. This is a demo: the call is simulated by Grok playing the vendor, and its quote is labeled.
- **Switching teams re-prices:** moving a job between In-house and Outsourced re-runs Grok's estimate for the new team (an outside quote vs. an internal cost).
