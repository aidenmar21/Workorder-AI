# Submission description

Workorder AI turns a photo of a broken fixture into a facilities work order for Boston Public Schools, demoed at Josiah Quincy Elementary (BPS-123, 885 Washington Street).

Staff submit from a phone. Vision, or a deterministic fallback when no API key is set, prefills the issue type, trade, and urgency from the same taxonomy as the ticket text. The room comes from a QR code or a tap on a schematic of the spaces the Quincy tickets actually name. GPS only checks the nearest school in the derived building file. It is too coarse for a room, and the coordinates are not stored. Photos that appear to include a person are rejected.

The desk ranks open work by an explainable score: life safety, security, health and heat and water, then who is affected, the simulated system condition, a 30-day repeat, and age capped at 20 days. Distance orders a technician’s walk. It does not set priority. A door that will not lock outranks a closet door. The queue is seeded from the 18,969 simulated work orders and updates when a new report is filed.

In-house versus outsource is a rule, not a field in the file. Licensed elevator and fire-protection work goes out. A repeating Quincy steam-trap pattern on a Poor distribution system is priced as a simulated campaign above $10,000, separate from the $3.8 million capital figure and from the small historical material cost. Massachusetts thresholds are on the ticket: c.149 for building repair, c.30 §39M for grounds, and the $100,000 school-district written-quote ceiling in c.30B §4. A simulated roster returns three quotes. The cheapest firm is not always responsible. A person approves or denies, and the audit log keeps the name, time, reason, who was asked, and each amount.

Simulated tickets, systems, labor rate, campaign allowances, and vendor calls are labeled on screen. Building facts are labeled derived. The statutes are public.
