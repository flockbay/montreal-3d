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
