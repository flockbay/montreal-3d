# Exterior entrances on avenue De Chateaubriand

On 20 December 2026 we tested whether dimensions from 11 [Drolet references](pairing.md) could help reconstruct an upper entrance elsewhere. The five-address comparison runs locally. Production has no new study data.

## What the photographs support

Of 193 four-street façades, 167 lacked a supported combination of openings and setback, eight had competing openings and one lacked space or usable views. We fitted a curved stair and landing on the remaining 17. Those filters leave most of the street unassessed.

The [photo review](block_assembly_marks.json) found 11 visible flights, two apparent absences and four unclear cases among the 17. The model accepted four left-side flights, all on De Chateaubriand. Each landed on the side visible in the photo. At 7397–7401 and 7403–7405 we had already inspected the buildings during development. At 7443–7445 and 7473–7475 the model found them during the full run. The control at 7458–7460 kept its single entrance.

All seven missed flights failed the repeated diagonal test. Six also lacked two views with simultaneous landing, slope and railing evidence. The best candidate had the correct side on all three visible right-hand flights. It picked the wrong side on three of the four missed left-hand flights. Simply lowering the threshold would introduce mistakes.

## Did the Drolet measurements help?

The target building supplies the openings, dimensions and camera views. The nearest three eligible Drolet examples by width and height suggest stair width, landing size, upper floor level and door height. Each reference includes upper-door source and check frames. Parts of the Drolet models are estimates and the catalogue can contain manual decisions. We used the existing Frontage work without a new phone capture.

The same curved stair search with fixed dimensions found all four plus one unclear case on Saint-Denis. In five audit views covering the four common cases, the Drolet fit beat a copy lowered by 68 cm five times. The fixed fit passed that check three times. This tests sensitivity to a deliberately wrong height. It does not measure the true height or prove the Drolet fit is more accurate.

The door audit uses 47 façades with both visible annotations and municipal panels after viewer filtering. It pairs opening centres once within 60 cm. A prediction outside the annotations remains unverified.

| Model | Matched doors of 91 | Missed | Doors at marked windows | Unverified doors |
| --- | ---: | ---: | ---: | ---: |
| Municipal baseline | 7 | 84 | 0 | 14 |
| Local fit | 27 | 64 | 4 | 43 |
| Local fit with Drolet dimensions | 27 | 64 | 4 | 43 |

We reviewed the 17 candidates after the first predictions and tightened door clearance on the landings. The same four passed. The audit images come from the same municipal survey. Reserve another block before tuning the next version. Score all buildings, including skipped ones. Compare landing height, stair foot position and direction against independent measurements.

## Reproduce on the mini

Use the cached district geometry in `street/public/district`, the baseline and local fit in `runs/blocks`, and the dense, check and audit crops in `runs/blocks-*`. Drolet references need `runs/pairing/index.json`, `runs/entries/block/trial/{block,designs}.json` and `runs/sampling/site/odd.json`. From the repository root run the following commands.

```sh
export PYTHONPATH="$PWD/runs/pano-full/tools/lib/python3.12/site-packages:$PWD/runs/entries/pysun:$PWD/runs/city-only/lib:$PWD/runs/layers/packages:$PWD"
q=runs/align-dec19/env/bin/python
"$q" -m neighbourhood.block_assembly --pilot
"$q" -m neighbourhood.block_assembly
"$q" -m neighbourhood.block_assembly --fixed
node street/entrance-study.mjs --measure
"$q" -m neighbourhood.block_assembly_review
node street/entrance-study.mjs
"$q" -m unittest discover -s neighbourhood -p 'block*test.py'
npm --prefix street test
```

In `runs/assemblies`, open `index.html` for the photo and three model variants. The fixed-dimension control appears only in `evaluation.json`. The `study-*` files record input hashes, fitted models, selection decisions and reference evidence. Keep crops and local outputs out of git.
