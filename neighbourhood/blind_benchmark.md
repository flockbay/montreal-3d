# Blind reconstruction benchmark

## Test registration, 21 December 2026

Use **all 24 mapped frontages on avenue Casgrain, civic numbers 7300–7499**. This is the same number range as the development sample on De Chateaubriand. Keep missing drawings and obscured views in the denominator. Keep the photos and working files private.

I excluded every street with even one candidate panorama already in the block, Drolet or architectural photo caches. Among the remaining streets, Casgrain had the most mapped frontages with at least three municipal camera candidates across Villeray (332). A search through revision `47b12c1` found Casgrain only in the iOS address list. The district coverage audit already mapped the street. I found no targeted drawing or photo review. Selection favours streets with good coverage.

The six most frontal cameras per frontage gave 62 distinct Mapillary IDs. The ranking uses the absolute sine of the angle to the longest wall's normal, then image ID. The local file `runs/blind/sources/registration.json` records each ID, the initial cache inventory and hashes of the source files. Its SHA-256 before the first download was `083c66a0de8ef57a00927cbcbf6b9b3cedd2636f9e1f0e8b0c03f04b4080c2e5`. A successful download alone says nothing about visibility.

Freeze the method before projecting the test images. Keep each reserved camera out of every fit. Check the test drawings against the reserved photos. A new camera can share a capture date and angle with a working view. A change informed by Casgrain needs another street for independent evaluation.

## Development comparison

Compare raw and selected plans against the 53 reviewed plans from De Chateaubriand. Count windows, doors and garages separately. Normalize each plan to its own wall bounds, then match openings of the same role one to one at an intersection over union of at least 0.40, following [the earlier study](kit_trial.py). Count a double door once. Compare upper deck counts and exterior flights separately. Historical agreement is a diagnostic. Both drawings can be wrong.

The comparison script joins by full civic range and roof ID. It reads the reviewed plans from `runs/chateau/provenance.json` only after inference and selection. The comparison uses the plan before export. Where a connected assembly replaces individual plans, its final geometry can differ. Wall normalization removes absolute scale and position errors. A window at the wrong end of a wall can give the right count while contributing one missed and one extra window to the spatial comparison.

In the private `runs/blind/first` run, the selector chose an alternative at 22 of 53 addresses. All 53 had plans. The selected drawings added 31 windows for three more spatial matches. Two fewer addresses had the right window count. The drawings omitted all eight garages and all 33 exterior flights in the reference. They also omitted all 84 decks marked `plain`, `scroll` or `access`, including elevated stair landings. The flight count records presence, without checking the steps or where they lead.

| Opening | Reference | Raw count | Selected count | Raw matches | Selected matches | Addresses with exact counts, raw / selected |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Window | 318 | 365 | 396 | 32 | 35 | 6 / 4 |
| Door | 160 | 59 | 59 | 9 | 10 | 5 / 5 |
| Garage | 8 | 0 | 0 | 0 | 0 | 45 / 45 |

These figures identify the first saved run by the SHA-256 prefixes `bc2560661fe0` for the proposals, `1cc56941b425` for the selected drawings and `28b3ef708e8e` for the reviewed records. Later runs should report their own figures. In `benchmark.json`, `under` and `over` sum the count differences per address. `missed` and `extra` count spatial mismatches. F1 is twice the number of matches divided by the combined opening count.

## Replay

From the repository root on the mini, use the saved district data and the original camera caches. The registration command reads metadata and filenames. It refuses to overwrite a changed selection. The seal checks photo hashes and records working and reserved IDs without decoding images.

```sh
umask 077
export PYTHONPATH="$PWD:$PWD/runs/city-only/lib:$PWD/runs/entries/pysun:$PWD/runs/layers/packages"
python=runs/align-dec19/env/bin/python
"$python" -m unittest neighbourhood.blind_benchmark_test
"$python" -m neighbourhood.blind_benchmark --register
"$python" -m neighbourhood.blind_benchmark --seal
"$python" -m neighbourhood.blind_benchmark runs/blind/first
```

The [municipal downloader](../row/DroletImages.java) retrieved the 62 Ville de Montréal originals into `runs/blind/sources/images` (92,398,383 JPEG bytes). The split in `runs/blind/sources/split.json` has SHA-256 `86a73741f62965f0da1b26d95e4ea385a9e65ffb557eec9c860cf693899d7d03`. It assigns 42 working cameras and 15 reserved ones. Five were unused. Each address has two to six working views. The reserved view shares a UTC capture date with a working view at 23 of 24 addresses. No registered image ID appears in the 371 previously cached IDs.

Pass `--registration runs/blind/sources/registration.json --images runs/blind/sources/images` to [the input builder](blind_inputs.py) for the test after freezing the method. The historical comparison accepts development folders only.

## Private results

The [experiment log](../LEARNINGS.md#automatic-reconstruction) records the release decision. On the mini, `runs/blind/train` and `runs/blind/test` hold the original municipal projections, proposals, selections and scores. The adjacent `train-planes` and `test-planes` directories contain the follow-up. Each stage writes `preview/district/facades.bin` and `angles/receipt.json` under its own folder. Keep these folders separate from public assets. The HTML file embeds photo derivatives. Keep it private.

To verify the stored run, use the experiment's revision for tracked code and the stored checksums for private inputs. Run the gallery and audit from the current checkout. The audit verifies identities of the two archived Casgrain drawing files. Those hashes are for evaluating this particular experiment only.

```sh
set -e
umask 077
export PYTHONPATH="$PWD:$PWD/runs/city-only/lib:$PWD/runs/entries/pysun:$PWD/runs/layers/packages:$PWD/runs/lidar/lib"
export NODE_PATH="$(npm root -g)"
export CHROMIUM="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell"
python=runs/align-dec19/env/bin/python
while read -r hash file; do
  if git cat-file -e "fee3908:$file" 2>/dev/null; then
    actual=$(git show "fee3908:$file" | shasum -a 256 | cut -d ' ' -f1)
  else
    actual=$(shasum -a 256 "$file" | cut -d ' ' -f1)
  fi
  test "$actual" = "$hash"
done < runs/blind/freeze.sha256
"$python" -m neighbourhood.blind_audit
"$python" -m neighbourhood.blind_gallery ~/Downloads/Montreal3D-Transfer.html --planes
```

For a development replay, keep the archived folders intact. Use the [input builder](blind_inputs.md) for a fresh projection or reuse the private inputs below. The latter keeps paths to the original camera crops. Use an empty directory for each experiment.

```sh
trial=$(mktemp -d "$PWD/runs/blind/replay.XXXXXX")
mkdir "$trial/train"
cp runs/blind/train/{input,sources}.json "$trial/train/"
"$python" -m neighbourhood.blind_planes "$trial/train" "$trial/train-planes"
for folder in "$trial/train" "$trial/train-planes"; do
  "$python" -m neighbourhood.blind_review "$folder" infer
  "$python" -m neighbourhood.blind_review "$folder" fit
  "$python" -m neighbourhood.blind_review "$folder" evaluate --reference runs/blind/reference.bin
done
"$python" -m neighbourhood.blind_benchmark "$trial/train"
```

For a separate street use a fresh registration, seal the camera IDs and freeze the development method before projection. Omit `--reference` and the historical benchmark. An independent photo audit needs a separate record of which counts were visible.
