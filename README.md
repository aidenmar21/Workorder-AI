# Workorder AI

A photo-to-work-order desk for Boston Public Schools facilities. The demo school is **Josiah Quincy Elementary** (`BPS-123`, 885 Washington Street).

On a phone, a staff member walks through four steps: a photo, the detected issue, a short description with the room, and a pin on the school. On a wide screen the desk is a queue, the Quincy floor plan, and the selected ticket. In-house jobs show a simulated labor and materials estimate. Outsourced jobs can place a simulated call to three vendors. A person approves or denies. Nothing is dialed for real.

## Run

Node.js 22 or newer.

```sh
npm install
npm run dev
```

Open http://localhost:3000. Phone report: http://localhost:3000/report?building=BPS-123&room=214. Wide desk (about 1440px or more): http://localhost:3000/?building=BPS-123. A screen recording is at `docs/demo/workorder-ai-demo.mp4`.

The first request seeds a local SQLite file at `data/app.db` (gitignored) from the CSVs in `data/`. New reports are appended there and show up on the desk within a few seconds.

```sh
npm test
npm run typecheck
```

## Environment

Copy `.env.example` to `.env.local`.

| Variable | Purpose |
|---|---|
| `XAI_API_KEY` | Optional. Vision prefill through the xAI API. |
| `XAI_BASE_URL` | Default `https://api.x.ai/v1` (OpenAI-compatible). |
| `XAI_VISION_MODEL` | Default `grok-4.7` (image input). |
| `QUOTE_PROVIDER` | `simulated` only. Any other value refuses to run. |

With no key, bundled sample photos and filename or note rules still prefill the form. An unrecognized photo becomes “General repair” so the trade can be changed with one tap. The demo does not depend on the network.

## Deploy on Vercel

The app does not use a writable database. Seed CSVs load into memory on the server, and a report filed in the docked phone also lands in the desk through this browser (`localStorage` and a `BroadcastChannel`), so the demo does not depend on server memory.

```sh
npm install
npm run build
```

Import the repo in Vercel and leave the framework as Next.js. No environment variables are required. Set `XAI_API_KEY` only if you want Grok to read real photos. `npm run build` succeeds with none set.

## Data and labels

Files are copied from the public organizer repo [Enlaye/Grokathon](https://github.com/Enlaye/Grokathon), `data/schools/`. Nothing in those files was rewritten.

| Label | What |
|---|---|
| **Derived** | `DERIVED_school_buildings.csv` — name, address, latitude, longitude, year, 2015 condition, SY2026 enrollment, BERDO site EUI and ENERGY STAR on the building row. |
| **Simulated** | `SIMULATED_work_orders.csv` (18,969 tickets, 141 buildings) and `SIMULATED_building_systems.csv`. Also the labor rate, campaign dollar allowances, vendor roster, and quote calls. |
| **Public** | The procurement thresholds: [M.G.L. c.30B §4](https://malegislature.gov/Laws/GeneralLaws/PartI/TitleIII/Chapter30B/Section4), [c.149 §44A](https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXXI/Chapter149/Section44A), [c.30 §39M](https://malegislature.gov/Laws/GeneralLaws/PartI/TitleIII/Chapter30/Section39M). |

Quincy’s SY2026 enrollment (719) is also stored on Quincy Upper modulars (`BPS-126`). The desk says so. Do not add the two rows.

The floor plan is a schematic of spaces named in Quincy tickets (floors 1–3, stairs, library, gym, cafeteria, auditorium, north wing, 1960s addition, main corridor, boiler room, main entrance, play yard, perimeter, rooms 100–417). There is no CAD file in the data.

## Score

Sort by urgency tier, then by score. Walking distance is not in the score. It only orders a technician’s route.

`score = U + S + C + R + A`

- **U** urgency: life safety 100, security 90, health/heat/water 80, accessibility 70, operations 40, cosmetic 15.
- **S** who is affected: building-wide outage +40, instructional rooms or a floor +15, stair/corridor/entrance +10, closet or storage 0.
- **C** system condition at that building: Critical +20, Poor +10, otherwise 0.
- **R** repeat: +15 if another ticket of the same type at the building opened in the previous 30 days.
- **A** age: +1 per day, capped at 20, as of 29 November 2026 (the last date in the file) for tickets opened on or before that day.

Worked Quincy examples as of that date: boiler lockout `WO-S-015588` = 146, steam traps in rooms 310–313 `WO-S-015585` = 140, roof drain `WO-S-015664` = 85, lights in room 209 `WO-S-015797` = 55. A front door that will not lock is security and outranks a closet door. Tickets opened before 2026 that are still not closed are flagged as stale simulated backlog and hidden until asked for.

## In-house, outsource, procurement

The ticket file has **no** in-house or contractor field. The desk applies a rule:

1. Elevator, wheelchair lift, fire alarm, and sprinkler go out. No staffing file shows those licenses in-house.
2. A repeating steam-trap, uneven-heat, or active roof-leak job on a Poor or Critical system uses a **simulated** campaign estimate ($18,500 or $22,000), which is above $10,000 even though historical material cost is not.
3. Otherwise an estimate at or above $10,000 goes out.
4. A trade with 8 or more still-open 2026 tickets at the building is treated as jammed, except boiler resets and life-safety grounds work.
5. Everything else routine and under $10,000 stays in-house.

Single-ticket estimates use the median material and hours of closed tickets of that type, plus a **simulated** labor rate of $85 an hour. That rate is not in the file.

Statute by work:

- Building repair (most trades): c.149. Under $10,000 sound business practices. $10,000–$50,000: public notice and at least three written responses. $50,000.01–$150,000: sealed bids under c.30 §39M. Over $150,000: c.149 filed sub-bids.
- Grounds and site work: c.30 §39M. Written responses through $50,000, then competitive bids.
- Supplies or services under c.30B: a **school district** may use written quotations through **$100,000** (other municipal departments stop at $50,000). Over $100,000: advertised bids under c.30B §5.

Award is to the lowest **responsible** quote. The simulated roster includes a cheaper firm that is not prequalified. A person approves or denies. The model never awards.

## Privacy

The report screen says not to photograph students. A note or file name that looks like a person is rejected, and a vision call that reports a face is rejected. Rejected photos are not stored. GPS coordinates are used only in the browser to name the nearest school and are not written to the database.

## Limits

- Vendor contact is simulated. `QUOTE_PROVIDER` will not dial anyone.
- The floor plan is not a measured drawing.
- Campaign prices and the labor rate are labeled assumptions, not bids and not the system repair costs in the simulated systems file.
- Quincy heat complaints in meeting minutes are not loaded here. The systems file does say heating distribution is Poor, with steam traps failing.
- On a laptop the database is a file. A serverless host would not keep it.

## Docs

- Two-minute demo: `docs/demo-script.md`
- Submission blurb: `docs/submission-description.md`
