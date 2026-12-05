# Two-minute demo

School: Josiah Quincy Elementary, BPS-123, 885 Washington Street. Start at http://localhost:3000. Say “simulated” whenever a number comes from the work-order file, the systems file, the labor rate, or the vendor roster. The statutes, the building address, and the enrollment row are not simulated. Enrollment 719 is also printed on Quincy Upper (BPS-126). Do not add them.

## 0:00–0:30 Capture

Open **Report from Quincy** (the link already carries `building=BPS-123`). Point at the privacy line: no students in the photo, and GPS coordinates are not stored.

Tap the **Cold radiator** sample. The mock classifier prefills “Radiators cold or failed steam trap,” HVAC, health / heat. (With `XAI_API_KEY` set, a real photo uses Grok instead. The sample path does not need a key.)

On the schematic, tap **Rooms 310–313** on floor 3, or confirm room 310. Add one sentence if you want. Submit.

## 0:30–1:10 Ranked queue

Open **Facilities desk**. The new ticket is on the list and on the floor plan, tagged **Live report**. The seeded tickets are tagged **Simulated**.

Read the worked examples off the screen, in tier-then-score order:

- `WO-S-015588` boiler lockout, **146** (health, building-wide, plant is Good so no condition points, a repeat, 11 days).
- `WO-S-015585` radiators cold in rooms 310–313, **140** (distribution is Poor, four classrooms, a repeat, age capped at 20).
- Other open heat tickets sit between that and the roof drain. That is the real 2026 queue, not a trimmed slide.
- `WO-S-015664` roof drain clogged, **85**.
- `WO-S-015797` lights out in room 209, **55**.

Say that distance did not set this order. Press **Route from here** on the steam-trap ticket. A technician already on floor 3 is offered the nearby traps before a walk to room 209 or the boiler room. That list is the route. The numbered queue did not change.

The file’s own Emergency tag is shown and is not the sort key. Optional: turn on the 2021–2025 backlog. Age is capped at 20, and tier still comes first, so an old open ticket does not leap over a new life-safety job by age alone.

## 1:10–1:40 Why this is not another boiler reset

Open `WO-S-015588`. The recommendation is **in-house**. The boiler / heating plant is Good ($210,000 simulated repair). A reset stays with the shop even though Quincy HVAC has a pile of open 2026 tickets.

Open `WO-S-015585` or the live radiator ticket. Heating distribution is **Poor**, simulated repair **$3,768,000**. That capital figure is not the work-order price. Historical material on this type is a few hundred dollars. The rule treats the repeating pattern as a campaign and uses a simulated estimate of **$18,500**, which is building repair over $10,000. Say clearly: the ticket file has no in-house or contractor column. This is a rule.

## 1:40–2:00 Quotes and sign-off

On that steam-trap ticket, enter your name and **Request simulated quotes**. Three firms appear, labeled simulated. Nobody was called.

The cheapest firm is not prequalified. **Harbor & Heat Mechanical** is the lowest responsible quote. Approve that one and type a reason. Deny is the other button. The audit log shows who asked, the scope, who responded, the date and amount, then who approved, when, and why.

Mention the school-district figure on the panel: under c.30B §4 a school district’s written-quote ceiling is **$100,000**, not the $50,000 cap for other municipal departments. This job is building repair under c.149, so the written-response band ends at $50,000 and needs public notice. A person awards. The model does not.
