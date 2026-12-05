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
npm run reset     # fresh state (empties var/app.db and var/uploads)
npm start         # http://localhost:3000  (PORT to change)
npm run demo      # optional: reset the RUNNING app and load the full demo scenario via the API
```
Pages: `#/report` (staff), `#/in-house`, `#/outsourced`, `#/needs-review`, `#/wo/<id>` (job detail: estimate sources, quotes, calls, history). The footer has a "Reset demo to fresh state" button.

## Tests (live Grok calls; each suite starts its own server on a fresh temp DB)
```bash
npm run test:api   # node:test, 16 checks, includes server restart persistence
npm run test:e2e   # Playwright headless, 9 steps with page reloads; screenshots -> /workspace/school-facilities-shots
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
| `TELEPHONY_PROVIDER` | `simulated` | `twilio` dials for real **only if** `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` are set |
| `ALLOW_RESET` | on | Set `0` to disable the reset endpoint |

## Behaviour notes
- **Dedupe:** Grok compares a new report with the open work orders in the same room and suggests linking it. Staff confirm or create a separate order.
- **Routing:** Grok suggests a route and explains why. A confidence below 0.55 goes to Needs Review. Admin moves are logged and the Grok history is kept. Confirming scope re-runs routing and the estimate.
- **Estimates:** Grok must anchor on the comparable distribution (roughly P25–P90, at most ±50% with stated assumptions). Cited record IDs are checked against the sample. With no or too few comparables, the app shows "Insufficient data".
- **Ranking:** one list across In-House and Outsourced. Impact points (urgency, health/safety, asset protection, area, equity %, linked reports) are divided by the cost in $k. The cost is the selected quote, or else the midpoint of Grok's estimate. Only scoped, priced, routed jobs are ranked. Urgent unranked jobs stay listed for inspection. Admin overrides (CRITICAL > HIGH > none > LOW) sort first.
- **Calls:** a number must be approved **for that work order**, and the server checks this. The UI shows the number and Grok's script before dialing, and dialing requires that preview token. Mode is diagnostic pricing when scope is unconfirmed and a repair quote once it is confirmed. Each call captures price, inclusions, exclusions and availability.
- **Simulated personas** (fake numbers): `+1-555-0101` = Vendor A, $3,000, excludes access equipment. `+1-555-0102` = Vendor B, $4,500, includes it. Any other number in simulated mode gets a Grok role-played vendor, labeled SIMULATED. `+1-555-0100` is the demo "my test number". Replace it with your own in the UI.

## Other work in this repository

`main` previously held only a short README for a separate photo-to-work-order app (Boston Public Schools facilities, Grok Bot Hackathon, Massachusetts Infrastructure / Schools track). That Next.js MVP — photo classification, a Quincy Elementary facilities desk, an in-house vs outsource rule, and simulated quote approval — is on branch `workorder-ai-mvp` in [pull request #1](https://github.com/aidenmar21/Workorder-AI/pull/1). This tree is the school facilities work-order app above and does not replace that branch.
