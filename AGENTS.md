# Montréal 3D

Building a neighbourhood? [CONTRIBUTING.md](CONTRIBUTING.md) has the whole path and what never to do.

Read [the project map](ROADMAP.md) and [experiment log](LEARNINGS.md) before changing reconstruction. Montréal is the goal. Villeray is the pilot.

## Fix the algorithm

When a building looks wrong, identify the class of failure. Save it as a regression example. Change the shared inference, component or rendering rule. Run it again from municipal inputs, report regressions across the development street and test the frozen method on unseen data. An address-specific patch cannot count as progress on automatic reconstruction.

- Keep street names and civic numbers in cohort selection, joins and reports. Keep them out of architectural decisions. No address exceptions or visual corrections in the automatic path.
- Use municipal geometry and original public imagery as evidence. Keep reviewed plans, previous renders, Frontage and hand-picked cameras out of automatic generation. Reserve validation cameras before fitting. Exclude them across nearby façades too.
- Include failures, obscured views and missing coverage in totals. Mark uncertainty. A change in agreement with a previous drawing is a diagnostic. Compare with photographs before claiming greater accuracy.
- Once results inform a change, record the street as development data. Choose a fresh test to measure transfer. Keep raw photos and working galleries private. Preserve the public baseline until a release decision.
- Record each consequential experiment in LEARNINGS.md with the question, inputs, code version, outcome, limitations and next test. Put planned work in BACKLOG.md and priorities in ROADMAP.md.
