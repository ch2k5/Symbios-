# 08 — Visual Design Direction

## 1. What is decided and what is proposed

| Item | Status |
|---|---|
| Name "OILFLOW AI" | Working title from the brief |
| Logo, colours, typeface, brand rules | **None exist** |
| Government visual identity to follow | Unknown (OQ-02) |
| Everything below | **Recommendation** |

If the government body has its own visual identity, its rules take priority over this document.

## 2. Personality

The product should feel like **a well-run public service with the practicality of a good tool**.

| It should feel | It should not feel |
|---|---|
| Dependable | Bureaucratic |
| Direct | Cold or commanding |
| Practical | Playful or decorative |
| Honest about uncertainty | Magical or "AI-powered" for show |

**How each user should see it**
- Site owner: "They will come, and I have proof."
- Collector: "It makes my day easier; it is not watching me."
- Government: "I can trust and explain these figures."

## 3. Design principles

| ID | Principle | In practice |
|---|---|---|
| DP-1 | **Next action first** | Each mobile screen has one main action. The next stop or next event comes before everything else |
| DP-2 | **Litres are the hero** | Volume is the most prominent figure on stock, stop, route and collection screens |
| DP-3 | **Show what is measured and what is estimated** | Different treatment and wording for measured, estimated and forecast values |
| DP-4 | **Explain, then let people decide** | Route proposals show reasons beside the controls to change them |
| DP-5 | **Designed for the workshop** | Works in sunlight, with dirty hands, weak signal and interruptions |
| DP-6 | **Neutral about people** | Missed stops, differences and inactivity are facts to check, not accusations |

## 4. Visual direction

**Main idea: the gauge.** Everyone in this trade reads levels: dipsticks, drum marks, fuel gauges. A simple level mark can represent site stock, truck load and route capacity. Used consistently, it becomes the product's recognisable element.

- Mobile: calm surfaces, very large figures, few elements.
- Web: dense but ordered; tables and maps do the work; little decoration.
- The level mark appears only where something is filled. It is not used for general progress.

**Avoid:** oil-drop decorations, leaves and recycling symbols everywhere, glowing "AI" effects, gradients, stock photos of clean mechanics, and dashboards made only of number cards.

## 5. Colour

Petrol blue-green gives a stable, institutional base without copying national flag colours. Amber recalls clean oil and workshop warning signs, and is used sparingly.

| Role | Value | On white | Use |
|---|---|---|---|
| Ink | `#14272B` | 15.5:1 | Main text |
| Muted text | `#51656A` | 6.1:1 | Secondary text |
| Petrol | `#0B5563` | 8.4:1 | Main actions, links, optimised route |
| Petrol dark | `#083F4A` | 11.5:1 | Pressed state, side menu |
| Amber | `#F2A900` | 2.0:1 | Fill only, always with ink on top (7.7:1). **Never as text or as a lone marker** |
| Amber text | `#8A5A00` | 5.9:1 | Amber meaning in text, icons and map markers |
| Background | `#F3F6F6` | — | Page background |
| Surface | `#FFFFFF` | — | Working areas |
| Control border | `#74888C` | 3.7:1 | Fields and controls |
| Divider | `#C9D3D4` | 1.5:1 | Decorative separation only |

### Meaning

| Meaning | Value | Second signal, always present |
|---|---|---|
| Urgent | `#B3261E` | Label and exclamation icon |
| Ready | `#0B5563` | Label and filled marker |
| Soon | `#8A5A00` | Label and half-filled marker |
| Not ready | `#51656A` | Label and empty marker |
| Collected or confirmed | `#2B6B3F` | Label and check mark |
| Baseline route | `#6B5B73` | Dashed line and label |
| Quality: Likely good | `#2B6B3F` | Label and check mark |
| Quality: To check | `#8A5A00` | Label and question mark |
| Quality: Likely mixed | `#8A5A00` | Label and layered-liquid icon |
| Quality: Not enough information | `#51656A` | Label and dash |

**Rules**
- Colour is never the only signal.
- The optimised route is a solid petrol line and the baseline is a dashed line, so they remain distinct in print and for colour-blind users.
- Red is kept for Urgent and for errors. A poor quality estimate is not an error, so it is never red.
- Used oil and oily water are told apart by label and by a solid or striped fill in the level mark.
- Charts with several categories need their own tested palette at the design stage.
- A dark theme is not in the MVP. The collector screens should be tested in sunlight first.

## 6. Typography

| Choice | Recommendation |
|---|---|
| Family | **IBM Plex Sans** for French and **IBM Plex Sans Arabic** for Arabic |
| Why | Designed to work together, clear at small sizes, open licence |
| Alternative | Noto Sans and Noto Sans Arabic |

| Use | Mobile | Web |
|---|---|---|
| Main figure (litres) | 40–48 | 32–40 |
| Screen title | 24 | 24 |
| Section title | 18–20 | 18 |
| Body | 16–18 | 14–16 |
| Smallest text | 14 | 12–13 |

- Figures in tables use equal-width digits and align by unit.
- Arabic needs more line height (about 1.6–1.7) and must never be letter-spaced or artificially slanted.
- Use Western digits (0–9) in both languages, as is usual in Algeria. Confirm with users.
- Keep the unit with the number: "120 L".
- Use sentence case. Avoid capital-letter labels.

## 7. Icons and images

- One simple outlined icon family with consistent stroke. Filled icons only for the active tab and map markers.
- Icons support a label and never replace one on main actions.
- Site types may have their own icons, tested for recognition with real users.
- Icons that show direction are mirrored in Arabic. Check marks, clocks and vehicle photos are not.
- Photos are mainly content created by users: containers, access points, visible problems.
- Illustration is limited to moments that need explanation, such as reading a drum level.

## 8. Layout and spacing

| Topic | Recommendation |
|---|---|
| Base unit | 4, with steps of 8, 12, 16, 24, 32, 48 |
| Mobile | One column, 16 margin, main action within thumb reach at the bottom |
| Web | Fixed side menu and flexible content; tables may use the full width |
| Map pages | Map and list side by side; the list is never hidden behind the map |
| Corners | Small and consistent (4–8) |
| Depth | Use spacing and dividers; shadows only for elements that float above others |
| Grouping | Prefer sections and lists to boxes inside boxes |

**Screen sizes:** mobile from 360 wide. Web designed for 1280 and above, usable from 1024. The web dashboard on a phone is not an MVP target.

## 9. Components

| Component | Principle |
|---|---|
| Main button | One per screen; names the action, such as "Send request" |
| Level mark | Shows amount, capacity and unit in text; estimates have a visibly different edge from measured values |
| Status label | Text and icon; the same words everywhere (02, section 5) |
| Stop row | Order, name, litres, hours, status; readable at arm's length |
| Volume entry | Large number pad, clear unit, planned value beside it |
| Tables | Fixed header, numbers aligned, filters visible, totals always shown |
| Reason list | Short plain sentences: "Request waiting 6 days", "On the way to site 12" |
| Map marker | Shape and fill show readiness; number shows stop order |
| Alert row | What happened, where, when, what to do |

## 10. Interaction and feedback

- **Confirm only what matters.** Publishing, cancelling and unusual volumes need confirmation. Saving does not.
- **Use the same words** from button to result: "Send request", then "Request sent".
- **Errors say what to do:** "This is more than the 300 L left in the truck. Correct the amount or drop off oil first."
- **Offline is normal, not an error.** Show "Saved on this phone. Will be sent later" calmly.
- **Long calculations** show the current step and can be cancelled.
- **Collector feedback** combines a visual change and vibration.
- **Motion** is short and explains a change, such as stops moving to a new order. Respect the system's reduced-motion setting.
- **No interaction is required while driving.**

### Writing about forecasts

| Write | Do not write |
|---|---|
| "About 120 L expected Tuesday" | "120 L available Tuesday" |
| "Low confidence: only 2 past collections" | "AI confidence 0.42" |
| "Suggested route" | "Perfect route" |
| "8 L difference to check" | "8 L missing" |
| "Likely mixed: water layer seen" | "Bad oil" or "Contaminated" |
| "Likely good (estimate)" | "Quality approved" |

## 11. Accessibility

| Topic | Requirement |
|---|---|
| Text contrast | At least 4.5:1, or 3:1 for large text |
| Controls and meaningful graphics | At least 3:1 |
| Touch targets | At least 48 × 48 dp; main collector actions 56 or more |
| Text size | Usable at 200% |
| Keyboard | All web functions, with visible focus |
| Maps | An equivalent list for all information and actions |
| Reordering stops | Buttons as well as dragging |
| Charts | Text summary and data table |
| Screen readers | Status changes and saving results are announced in the chosen language |
| Right to left | The whole layout is mirrored; phone numbers and references stay left to right |

## 12. References

No competitor screenshots, inspiration or brand files were supplied. The folders under `references/` are ready for them:

| Folder | Suggested content |
|---|---|
| `competitor_screenshots/` | Used-oil and waste collection apps, delivery driver apps |
| `design_inspiration/` | Real drum marks, gauges, workshop signs and paper receipts photographed in Algeria |
| `brand_assets/` | Logo and government identity rules, if any |

The most useful addition would be photos of real workshops, containers and current paper forms.

## 13. Decisions needed

1. Must the product follow an official visual identity? (OQ-02)
2. Is "OILFLOW AI" the final name, and does it need an Arabic form?
3. Do users read Western digits comfortably in the Arabic version?
