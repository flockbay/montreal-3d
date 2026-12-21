# Blind reconstruction benchmark

## Test registration, 21 December 2026

Use **all 24 mapped frontages on avenue Casgrain, civic numbers 7300–7499**. This is the same number range as the development sample on De Chateaubriand. Keep missing drawings and obscured views in the denominator. Keep the photos and working files private.

I excluded every street with even one candidate panorama already in the block, Drolet or architectural photo caches. Among the remaining streets, Casgrain had the most mapped frontages with at least three municipal camera candidates across Villeray (332). A search through revision `47b12c1` found Casgrain only in the iOS address list. The district coverage audit already mapped the street. I found no targeted drawing or photo review. Selection favours streets with good coverage.

The six most frontal cameras per frontage gave 62 distinct Mapillary IDs. The ranking uses the absolute sine of the angle to the longest wall's normal, then image ID. The local file `runs/blind/sources/registration.json` records each ID, the initial cache inventory and hashes of the source files. Its SHA-256 before the first download was `083c66a0de8ef57a00927cbcbf6b9b3cedd2636f9e1f0e8b0c03f04b4080c2e5`. A successful download alone says nothing about visibility.

Freeze the method before projecting the test images. Keep each reserved camera out of every fit. Check the test drawings against the reserved photos. A new camera can share a capture date and angle with a working view. A change informed by Casgrain needs another street for independent evaluation.

## Development comparison

Compare raw and selected plans against the 53 reviewed plans from De Chateaubriand. Count windows, doors and garages separately. Normalize each plan to its own wall bounds, then match openings of the same role one to one at an intersection over union of at least 0.40, following [the earlier study](kit_trial.py). Count a double door once. Compare upper deck counts and exterior flights separately. Historical agreement is a diagnostic. Both drawings can be wrong.
