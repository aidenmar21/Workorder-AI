# Workorder AI

**Snap a photo of a problem. AI does the rest.**

Workorder AI turns a school staff member's photo into a fully triaged work order in about 15 seconds: written up, checked for duplicates, ranked by urgency using the district's own building data, sent to the right team, and priced. In-house jobs go straight to the district's tradespeople. Outsourced jobs get an estimated quote, and then an AI phone call to a contractor for the real one.

> This document describes the app as it would run in production: AI phone calls to real contractors and notifications to real employees. The current build is a demo; [the last section](#demo-vs-production) lists exactly what is simulated today.

Screenshots are in [`docs/screenshots/`](screenshots/).

---

## Slide 1 · The problem

- A teacher sees a leak, a broken window or a sparking outlet. Today they email, call or fill in a long form, often with too little detail.
- Facilities staff re-read every request, decide how urgent it is, decide who should fix it, chase quotes by phone, and juggle hundreds of open jobs.
- Urgency is decided by whoever shouts loudest, not by real impact.
- Contractor quotes aren't apples to apples: the cheapest one quietly leaves out the lift, the permit or the cleanup.

## Slide 2 · The idea in one line

**Staff send a photo. Grok decides what it is, how urgent it is, who fixes it, and what it should cost. Admins confirm with one click.**

Three things Grok decides for every job:

| | Grok's call | Based on |
|---|---|---|
| **Urgency** | Emergency · High · Normal · Low | Real impact: safety, how many people affected, damage spreading, plus the district's building-condition data |
| **Who fixes it** | In-house or Outsourced | Licensed trades, height/lift work, hazards, job size |
| **Cost** | Estimated cost (in-house) or estimated quote (outsourced) | Public price benchmarks + 19,000 past district tickets |

---

## Slide 3 · Step 1: staff report a problem (phone)

![Pick the room](screenshots/02-phone-pick-room.jpg)

- Open Workorder AI on any phone. No app to install.
- Pick the room on the floor map, or type the number.
- Rooms that already have an open job show **"1 open"**, so staff know it's being handled.

## Slide 4 · Step 2: take a photo, send

![Photo and note](screenshots/03-phone-photo-and-note.jpg)

- One big **Take a photo** button opens the camera directly.
- A note is optional. The photo does most of the talking.
- **Send report**. That's the whole job for staff: **two steps, about 15 seconds.**

![Grok reading the photo](screenshots/04-phone-grok-reading.jpg)

## Slide 5 · Step 3: instant confirmation

![Report sent](screenshots/05-phone-report-sent.jpg)

Within seconds, Grok has:

1. **Written the work order** from the photo and note: what, where, hazard, suspected cause.
2. **Checked for duplicates.** If the same problem is already open in that room, the report is added to the existing job instead of creating a second one. More reports mean more impact.
3. **Set the urgency** and told the reporter in plain words: *"High · Within 1–2 school days. Broken glass is a safety hazard…"*
4. **Picked the team** and **priced the job** in the background.

Staff see what happens next. They never see costs or internal routing.

---

## Slide 6 · How Grok decides urgency

Urgency is judged by **impact**, not by how alarming the wording sounds, and it is checked against the district's own data:

| Data Grok looks at | Example |
|---|---|
| **Condition of the related building system** (1–5 rating, assessor urgency, known deficiency, age vs. expected life) | "Fire sprinklers rated 5/5 Critical, assessor: Immediate" |
| **Repeat failures** in the same room or trade (19,000-ticket history) | "3 HVAC tickets in this room in 2 years" |
| **How similar tickets were prioritized** across the district | "185 of 821 similar tickets were High" |
| **Who is affected**: enrollment, low-income share, building age | "1,669 students, 50% low-income, built 1926" |
| **School Committee priorities** | Health & safety first, then equity |

Rules: a failing or end-of-life system, or a repeat failure, raises urgency. Data can move urgency about one level, but it never turns a cosmetic issue into an emergency.

![Urgency with school data](screenshots/08-job-three-answers-urgency-evidence.jpg)

Every urgency shows **"Based on school data"**: the 2–4 facts Grok used, so any decision can be explained at a public meeting.

| Urgency | Means | Color |
|---|---|---|
| **Emergency** | Act today | Red |
| **High** | Within 1–2 school days | Orange |
| **Normal** | Within 1–2 weeks | Slate |
| **Low** | When convenient | Sage |

---

## Slide 7 · The admin view: two lists, already sorted

Admins have one **Admin** page with two tabs.

**In-house:** jobs for the district's own team. No quotes needed.

![In-house list](screenshots/07-admin-in-house-list.jpg)

**Outsourced:** jobs for contractors, each with Grok's estimated quote.

![Outsourced list](screenshots/06-admin-outsourced-list.jpg)

- **Sorted by Grok:** most urgent first, then best value for the money (impact points per $1,000).
- The colored edge shows urgency at a glance. Each row says when to act or what it should cost.
- **Done** keeps finished jobs out of the way.
- Works on a phone too:

![Admin on a phone](screenshots/16-phone-admin-list.jpg)

## Slide 8 · One job: three answers on one screen

Opening a job shows Grok's three calls side by side, each with its reason and a one-click override:

- **Urgency**, with the school data behind it. Admins can change it, and their choice sticks.
- **Who fixes it**, with the reason and an **Inspect first** flag when the cause is unknown. **Switch to In-house / Outsourced** is one click, and **Grok immediately re-prices the job** for the new team.
- **Estimated cost / quote**, with confidence and sources (public price benchmarks + past tickets). When the cause is unknown, Grok prices the **diagnostic visit** first.

---

## Slide 9 · In-house jobs: notify the team

![Notify employees](screenshots/13-in-house-job-notify.jpg)

- **🔔 Notify employees** sends the job straight to the right trade team: electricians, plumbers, HVAC technicians, carpenters, grounds crew and so on, picked from the job type.
- The message includes the job, school, room, photo, and the deadline that matches the urgency: *"High job WO-0010: Smashed window in Room 112 (Boston Latin Academy). Please handle within 1–2 school days."*
- The job then shows who was notified and when, and the list shows **"🔔 Team notified."**

![Team notified](screenshots/14-team-notified.jpg)

*(Production: delivered by text/email/push to the team's on-call staff. The demo only logs it.)*

## Slide 10 · Outsourced jobs: from estimate to real quote

![Call for actual quote](screenshots/09-call-for-actual-quote.jpg)

1. Grok shows the **estimated quote** (for example $200–$400 for a boiler diagnostic visit).
2. Press **📞 Call for actual quote**.
3. Review exactly what the AI assistant will say. Nothing dials until the admin confirms.

![Call preview](screenshots/11-call-preview-script.jpg)

4. The **AI voice agent phones the contractor**, introduces itself as an automated assistant for the school's facilities team, and asks for: price, what's included, what's excluded, and earliest availability. It never commits to work.
5. Grok reads the call transcript and files the quote automatically.

![Quote received](screenshots/12-quote-received.jpg)

**Safety built in:** a number can only be called after an admin approves it **for that specific job**. The server checks every call. Contractors can also be found by Grok's live web search, or typed in by hand.

## Slide 11 · Comparing quotes fairly

![Not apples to apples](screenshots/10-quotes-not-apples-to-apples.jpg)

- Grok lists the items every quote **must** include for this job (for example *access equipment: boom lift or scaffold*).
- Each quote is checked against that list: ✓ included, ✗ excluded, ? not mentioned.
- **"Not apples to apples"** warns when the cheapest quote leaves something out: *"The cheapest quote ($3,000) leaves out access equipment. The cheapest complete quote is $4,500."*
- **Choose** the right quote. The job's cost and its place in the priority order update automatically, and Grok's original estimate stays on record for comparison.

---

## Slide 12 · Everything is explainable

![School data and history](screenshots/15-school-data-and-history.jpg)

Under **More options** on every job:

- **School data Grok used:** system conditions, ticket counts, enrollment, low-income share.
- **How Grok priced it:** benchmark sources with links, similar past tickets, assumptions.
- **History:** every step, with who did it (staff, Grok, admin) and when. Moves, overrides, calls and notifications are all logged, and Grok's original suggestions are never overwritten.
- **Confirm scope:** after an inspection, the admin describes what was found and Grok re-checks urgency, team and price.
- **Internal cost:** if the cost is already known, enter it and it's used instead of the estimate.

---

## Slide 13 · The full flow

```
 STAFF (phone)                 GROK (≈15 s)                          ADMIN (desktop)
 ─────────────                 ────────────                          ───────────────
 Pick room ──► Photo + note ──► Write up the work order
                                Same problem already open? ──yes──► add to that job
                                Urgency  ◄── impact + school data
                                Team     ──► In-house ─────────────► 🔔 Notify employees ──► Team fixes it ──► Mark as done
                                         └─► Outsourced ──► Estimated quote
                                                              📞 Call for actual quote (AI voice agent)
                                                              Grok files the quote, flags gaps
                                                              Admin chooses quote ──► Contractor fixes it ──► Mark as done
 "Report sent · High ·
  within 1–2 school days" ◄──┘
```

## Slide 14 · Why it works

- **For staff:** two steps, about 15 seconds, no training. They see what happens next.
- **For admins:** the triage, routing and first estimate are already done. They review and click.
- **For the district:** urgency follows real impact and district priorities (safety first, equity), backed by building-condition data, and every decision can be explained.
- **For budgets:** estimates up front, real quotes by phone without staff time, and quotes compared on the same scope.

## Slide 15 · Design choices

- **Phone-first for staff, desktop-first for admins.** Both work on any screen.
- **Color with meaning:** warm colors (red, orange) only for urgency, cool colors for categories (indigo = In-house, teal = Outsourced), so attention goes to what's urgent. All text meets WCAG contrast (≥ 4.5:1).
- **Status is never color alone:** every color has a label.
- **Safe by default:** double taps never create duplicate jobs; numbers must be approved per job before calling; scripts are previewed before dialing.

## Slide 16 · Under the hood

| Piece | What it does |
|---|---|
| **Grok (xAI)** | Reads photos, writes work orders, matches duplicates, sets urgency from impact + data, routes, estimates cost, finds vendors (live web search), writes call scripts, extracts quotes from call transcripts |
| **District data** (Grokathon schools dataset) | Building-system conditions, 19,000 past tickets, building facts (enrollment, low-income %, condition index), School Committee priorities |
| **Public price benchmarks** | Labeled estimates (not quotes) from public pricing pages, with source links |
| **AI phone calls** | A voice agent places the quote call and returns the transcript |
| **Employee notifications** | Text/email/push to the trade team |
| **App** | Node.js server, SQLite database, lightweight web app (no install) |

---

## Demo vs. production

| | Demo (today) | Production |
|---|---|---|
| Sample data | 8 pre-filled jobs, re-checked by Grok on start | The district's real jobs |
| Your reports | Pinned to the top of the list with a "Your report" tag | Sorted by urgency like everything else |
| Sample photos | One-tap sample photos on the report form | Camera only |
| Quote calls | Grok plays the contractor (labeled *Simulated*); simulated quotes can't be chosen | AI voice agent calls the real contractor; quotes can be chosen |
| Notify employees | Logged in the job history only | Sent to the trade team by text/email/push |
| Data | Grokathon dataset (simulated conditions and tickets) | District's own condition assessments and ticket history |

## Suggested demo script (5 minutes)

1. **Phone:** report the broken window in Room 112 with a photo → "High · within 1–2 school days" with the reason. *(Slides 3–5)*
2. **Admin → In-house:** it's at the top. Open it → three answers + "Based on school data". *(Slides 6–8)*
3. **🔔 Notify employees** → District carpenters notified. *(Slide 9)*
4. **Admin → Outsourced → Cold classrooms (boiler)** → estimated $200–$400 → **📞 Call for actual quote** → preview → call → quote appears. *(Slide 10)*
5. **Ceiling leak** → two quotes, "Not apples to apples" → choose the complete $4,500 quote. *(Slide 11)*
6. **More options** → school data + full history. *(Slide 12)*
