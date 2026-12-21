# Montréal 3D experiment log

[Project map](ROADMAP.md) · [Operating rules](AGENTS.md) · [Backlog](BACKLOG.md)

Use this log to decide which results transfer to another street. Keep detailed methods beside the code. For each experiment record the date, question, input cohort, exclusions, code revision, results, counterexamples and next test. Distinguish measurements, estimates and visual judgments.

## 2026-12-21 | What can the reviewed street teach us?

The [reviewed De Chateaubriand pilot](neighbourhood/avenue.md) at revision `47b12c1` covers 53 addresses. It combines municipal geometry and photos with address-specific interpretations, corrections and component choices. Its detail is useful for comparison. Its accuracy cannot predict performance on a new street.

- A fence proposal agreed 93.9% with a drawing that enclosed the wrong part of a garden. Check panel positions and clear routes against photographs. Keep historical overlap as a diagnostic.
- A garage floor used as the street datum made a pedestrian walkway climb a metre. Separate the driveway, threshold and sidewalk elevations. Four reviewed garage examples show the component can render this configuration. They do not establish that an algorithm can identify it.
- An upstairs door can serve a balcony reached from an interior staircase. Do not infer an exterior stair just from a threshold. Mark unobserved circulation as unknown.
- [The transfer study](neighbourhood/transfer.md) found a façade where strong edge agreement coexisted with six missed doors. Report semantic counts and spatial agreement separately.
- A neighbour can change an apparently untouched view. Save the camera, source, drawing and rendered evidence for each evaluation. Re-check affected neighbours.

Next test the automatic pipeline on the same 53 addresses without feeding it any of these reviewed plans or their correction files. Then freeze it and run a separate street.

<a id="automatic-reconstruction"></a>
## 2026-12-21 | Can the automatic method transfer to another street?

**Decision.** Keep the reviewed viewer live. We can generate models at scale, but we cannot yet trust their entrances or openings. The largest measured loss on the second street occurred before any window detection.

**Design.** We built from [district geometry and municipal panoramas](neighbourhood/blind_inputs.md). The automatic path used no Frontage, previous plans, hand-selected views or per-address corrections. The [architect](neighbourhood/blind_architect.py) aligns image edges and proposes three layouts. The [reviewer](neighbourhood/blind_review.py) renders each in Three.js and compares edges across working cameras. Both steps use deterministic computer vision. AI agents inspected reserved photos independently for the Casgrain audit. Their descriptions never entered the generated models.

The [registration and scoring notes](neighbourhood/blind_benchmark.md) document the street selection and the role and position checks. We froze revision `fee3908` before projecting Casgrain. The source and development checksum list in `runs/blind/freeze.sha256` had SHA-256 `ecab39d45dd7541658861674f5b9d34a472fd309d9fab70f49d43c456cc1c2be`. All 21 entries verified after evaluation. Subsequent formatting of the reviewer is outside that snapshot.

| Sample | Working crops / cameras | Reserved crops / cameras | Draft edge score | Selected | Reviewed viewer |
| --- | ---: | ---: | ---: | ---: | ---: |
| De Chateaubriand, 53 | 268 / 36 | 53 / 15 | 0.406 | 0.412 | 0.454 |
| Casgrain, 24 | 131 / 42 | 24 / 15 | 0.219 | 0.222 | No reference |

Each row covers mapped addresses in the 7300–7499 range. One camera can show several façades. No reserved camera was used anywhere in that street's fit. On Casgrain 23 of 24 reserved views shared a date with a working view. The comparison uses mean edge similarity in a fixed central region of a 480 × 520 crop. It can reward trees, extra windows and neighbouring geometry. Compare methods within each row. These numbers cannot establish architectural accuracy.

### What failed on De Chateaubriand

- The first pass missed a floor at 7477–7479. Seven roof records supply heights for 53 civic ranges. Searching up to 3.6 m above the mapped height recovered the upper level here. The garage remained missing.
- Maximizing edge overlap alone changed 30 layouts and added 52 windows overall. Spatial window matches with the reviewed drawings fell from 48 to 47. Requiring stable photographic support for the proposed edges reduced changes to 10 and net additions to 15. All 10 gained edge score in the reserved camera. The spatial match count still fell from 48 to 47.
- The reviewed model beat the selected one on edge score at 40 of 53 addresses. The selected drawings matched 14 of 160 doors and 47 of 318 windows by role and normalized position. They proposed 45 upper balconies against 84 reviewed, no upper flights against 33 and no garages against eight. The generator has no garage proposal and the two-camera tread check accepted no flights. The reviewed drawings can also be wrong.
- At 7469–7471 the draft identifies multiple ground doors, but only models access to one. A single entrance assembly cannot express every visible access arrangement. An upper balcony door alone gives no evidence of exterior stairs.

### What the unseen block revealed

On Casgrain the selector changed five drawings. Three reserved views gained edge score and two lost it. Six of the 24 primary drawings had no openings. Three agents independently assessed eight reserved photos each without seeing the predictions. Ten photos were unscorable across all five roles. Darkness, extreme tilt, vegetation and crops cutting through a building made many counts uncertain. The [audit](neighbourhood/blind_audit.py) keeps those entries unknown. The selected model matched door counts on 1 of 4 scorable views, window counts on 0 of 4 and upper balcony counts on 4 of 13. It missed all three visible upper flights. No garage was visible in the ten scorable garage views. These small samples and ambiguous boundaries rule out a citywide accuracy estimate.

### Follow-up after inspecting Casgrain

The longest-wall rule discarded 3.30 of 414.56 m on De Chateaubriand (1 of 53 addresses had multiple segments). On Casgrain it discarded 61.45 of 160.82 m (19 of 24 addresses). These are summed segment lengths, including recesses. They differ from frontage width along a street.

The [multi-wall experiment](neighbourhood/blind_planes.py) at `3d0e2fa` reprojected the same cameras at each additional wall depth and ran the same inference and selection. It included 54 segments on De Chateaubriand and 45 on Casgrain. Eight of 21 added Casgrain segments still had no openings. One original Casgrain proposal selection changed when its neighbours appeared in the render. Recovering the walls does not prove their alignment or detail. At 7385–7389 the two mapped planes are roughly 1.7 m apart in setback. Independent fitting leaves one blank and misses the stair.

**Next experiment.** Estimate a common floor layout across the connected wall planes and check camera visibility before accepting an edge vote. Compare missing and invented features separately. Both streets now count as development evidence. Register a new street before testing transfer again. [Replay and file locations](neighbourhood/blind_benchmark.md#private-results).
