# Montréal 3D

Start with [README.md](README.md) to get the map running and [CONTRIBUTING.md](CONTRIBUTING.md) for how a change is made, checked and sent. Building a neighbourhood? [NEIGHBOURHOOD.md](NEIGHBOURHOOD.md) has the whole path.

If you work for a contributor:

- Get the map on their screen first, then change something. Compare the same view before and after, and look at the pictures yourself before you say it works.
- The pull request is the proposal: open it once the change works. Pictures of the map in it are welcome, not required.
- Never ask for a key in the chat. They write it to `.env` themselves.
- Use the photos of Mapillary as evidence, never Google Street View or Apple Look Around.
- Before you model from photos, read [From photo to model](neighbourhood/PHOTO-TO-MODEL.md). Work from flattened fronts (`neighbourhood.front_views`) and several photos, never from one raw 360° photo.
- Before you model a landmark, search the web for photos from every side, drawings and real dimensions. List them with their sources, then compare the model with them from the same angles.
- Say what is still wrong, and which tests failed.

Read [the project map](ROADMAP.md) and [experiment log](LEARNINGS.md) before changing reconstruction. Montréal is the goal. Villeray is the pilot.

## Fix the algorithm

When a building looks wrong, identify the class of failure. Save it as a regression example. Change the shared inference, component or rendering rule. Run it again from municipal inputs, report regressions across the development street and test the frozen method on unseen data. An address-specific patch cannot count as progress on automatic reconstruction.

- Keep street names and civic numbers in cohort selection, joins and reports. Keep them out of architectural decisions. No address exceptions or visual corrections in the automatic path.
- Use municipal geometry and original public imagery as evidence. Keep reviewed plans, previous renders, Frontage and hand-picked cameras out of automatic generation. Reserve validation cameras before fitting. Exclude them across nearby façades too.
- Include failures, obscured views and missing coverage in totals. Mark uncertainty. A change in agreement with a previous drawing is a diagnostic. Compare with photographs before claiming greater accuracy.
- Once results inform a change, record the street as development data. Choose a fresh test to measure transfer. Keep photos out of git. An issue or pull request may show one from Mapillary with its credit. Preserve the public baseline until a release decision.
- Record each consequential experiment in LEARNINGS.md with the question, inputs, code version, outcome, limitations and next test. Put planned work in BACKLOG.md and priorities in ROADMAP.md.
