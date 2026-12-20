# Montréal 3D backlog

The goal is a walkable Montréal with as little repeat filming as possible. Villeray is the pilot. Keep the main viewer stable while we compare experiments in the [four-street study](https://montreal-3d-study.vercel.app/).

## Next experiment · Can Drolet help us reconstruct entrances on another street?

- [ ] Freeze the municipal estimates for the 193 study frontages. Keep the local door and landing experiment as a separate comparison. Record which parts of the final 3D model survive the viewer’s geometry checks.
- [ ] Use the [paired Drolet examples](neighbourhood/pairing.md) to recognize entrance arrangements. Label the evidence behind each example, especially where someone filled in a missing feature by hand. A similar house can suggest a second door. Its position must come from the target building.
- [ ] Test the door, landing and stair together. Look for the top of the stair, the edge of the landing and the door frame in separate views. Check alignment against nearby brickwork and windows. If the views disagree, keep the existing layout and record what a short clip could resolve.
- [ ] Compare three versions on the same buildings. Use the municipal baseline, the local geometry experiment alone, and that experiment with Drolet examples. Count missed and invented doors separately. Measure opening positions, height above the landing, stair direction and whether the stair reaches the landing. Report blocked views separately.
- [ ] Reserve an independent set of buildings before tuning. The three examples below are development cases. For a final comparison, freeze the predictions before looking at phone footage. Keep any footage used to improve a model separate from the views used to score it.

### Three useful cases on avenue De Chateaubriand

On 20 December 2026, the municipal input to the viewer had five windows and one door at three addresses. The [Drolet comparison](neighbourhood/similarity.md) suggested checking for a missing second door when we see this pattern. A visual check of three municipal views per address found the following.

| Address | What the photos suggest | What to test |
| --- | --- | --- |
| 7397–7401 | A stair rises to an upper balcony. The local experiment already proposes an upper door. | Does the rendered landing meet that door? |
| 7403–7405 | A curved stair leads to a partly screened upper entrance. The local experiment still calls it a window. | Can the stair and railing resolve the opening? |
| 7458–7460 | One visible entrance under a canopy, with no visible upper landing. | Can we avoid inventing a second door? |

## Capture and scale

- [ ] Prepare a second guided Frontage route on De Chateaubriand. The [iPhone app](ios/README.md) currently guides full walks on Drolet. Short video samples already work elsewhere. Compare the gain from targeted clips, one full pass and up to four passes on the same block.
- [ ] Grow the [component catalogue](row/CATALOGUE.md) where mistakes recur. Start with shared entrances, curved iron stairs and recessed balconies. Track which streets each example helped.
- [ ] Check panorama alignment and visibility before processing a whole street. Try the [smaller photo budget](neighbourhood/block_trial.md) first. Revisit Berri where trees or camera drift hide the façades.
- [ ] Once entrances line up, compare brick colour, cornices, glazing and ironwork under consistent lighting. Test the cost of streaming a second detailed street on a phone.

## Later · Utilities and street details

- [ ] Resume the Villeray utility study from the mini’s local files in `runs/utilities/`. The 20 December extract contains 1,075 wooden sign supports and 484 hydrants. Check the six De Chateaubriand pole examples first. Join signs by municipal pole ID and use photos to verify overhead wires and fixtures. Keep electrical connections unknown unless the evidence identifies them.
- [ ] Check [Énergir’s mapping terms](https://energir.com/fr/municipalites/amenagement-territoire/amenagement-territoire) for local gas mains and public 3D use before requesting files. No request has been sent.
- [ ] Expand storefront signs and review parking signs, cycle paths and pavement markings against street photos.
