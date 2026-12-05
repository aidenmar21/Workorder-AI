# Demo

School: Josiah Quincy Elementary, BPS-123, 885 Washington Street. Say “simulated” for tickets, the labor rate, system repair costs, vendor calls, and quote amounts. The address and the statutes are not simulated. Enrollment 719 is also stored on Quincy Upper (BPS-126). Do not add them.

The recording is `docs/demo/workorder-ai-demo.mp4`.

## Phone, about half a minute

Open `/report?building=BPS-123&room=214` at a phone width.

1. Photo. Tap the cold-radiator sample. The line under the photo says not to photograph students.
2. Issue. Chips show the detected issue, HVAC, and the priority color. Remove is there if it is wrong.
3. Details. The description, room 214, floor, and who is affected are editable. The mini plan can change the room.
4. Place. The map pin is the school. If the browser blocks location, the screen says it is using the school pin. Coordinates are not stored. Submit.

The confirmation names the new id and the priority score, and shows Sent → Queued.

## Wide desk

At 1440px or wider, `/` is three columns.

- Left: the queue, warm scores first. A new live report is marked.
- Center: the grey Quincy plan. Dots use the priority colors.
- Right: the selected ticket.

Open the boiler lockout. It stays in-house. The estimate uses median hours, a simulated $85 an hour, and the median material for that issue. The target date is a simulated SLA plus backlog. Assign records a name and a reason.

Open the steam-trap ticket. The one-line reason is the repeating distribution campaign. **Call all 3** runs the simulated phone agent: dialing, connected, then a short transcript, a price, and an earliest date. The numbers are not real. Approve Harbor & Heat, the lowest responsible quote, not the cheaper firm that is not prequalified. The audit line records who, when, and why.

Worked scores, unchanged: boiler lockout **146**, rooms 310–313 **140**, roof drain **85**, lights in room 209 **55**. Route order, on the narrow desk, still does not change those scores.
