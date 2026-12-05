# Color system

The page stays about 60% white, 30% light grey cards and dark grey text, and 10% accent. Color is only on small things: the priority score, chips, trade avatars, floor-plan dots, the thread rule, the active nav pill, and button hover or a decision button. Nothing large is painted.

Tokens live in `:root` in `src/app/globals.css`, in OKLCH so hues can change without the lightness jumping around.

## Brand

The priority score stays blue-violet, refined to `oklch(0.52 0.16 285)`. That same hue is the link color, the active nav tint, the thread rule, and the hover state of the black Submit button. White text on a slightly deeper brand fill clears WCAG AA (about 5.8:1).

## Priority, warm to cool

The ranked feed should read warm at the top and cool at the bottom. Hue follows urgency. The number is colored, and the tier name is still written out.

| Tier | Hue | Role |
|---|---|---|
| Life safety | 28, red-coral | Emergency |
| Security | 62, amber | High |
| Health / heat / water | 92, gold | Still urgent, less alarm |
| Access | 285, brand blue-violet | Normal-important |
| Operations | 255, blue | Calmer work |
| Cosmetic | 168, sage | Low |

Text colors are darkened until they clear 4.5:1 on white and on `#f5f5f5`. Chips use a ~95% lightness tint of the same hue with that darker text.

## Decisions

Approve is green (hue 150). Deny reuses the coral, so “stop” matches life safety. A quote request is amber (hue 78), meaning pending. In-house is the sage. Outsource is the brand violet. The two are far enough apart to tell apart, and both sit on the cool side of the wheel so they don’t compete with the emergency red. The word is always next to the color.

## Trades

Avatars are a categorical set: one lightness (`0.47` on the letter, `0.955` on the disc) so no trade looks louder. Hues sit in two analogous families. Warm: roofing 30, carpentry 55, electrical 85. Cool: plumbing 200, HVAC 250, elevator 310. Grounds is green at 145. Life safety is coral at 18, next to the emergency tier but not the same chip. Plumbing’s chroma is lower (`0.09`) because a brighter cyan leaves the screen gamut. Each letter still clears 4.5:1 on its tint.

## Floor plan

The drawing stays neutral grey. Dots use the priority hues above, with a written legend. A selected dot gets a dark ring so selection is not color alone.
