# How much Frontage footage do we need?

Start with one walk from the opposite sidewalk for façade layouts. Keep the full recording until the alignment and quality checks finish. Select two well-separated frames per façade for a first fit, then use the remaining frames from the same pass where the fit looks weak.

## Even side of Drolet

We replayed the existing rectified Frontage tiles. The score is the mean per-section intersection over union of visible door and window masks combined. A door can be mistaken for a window without changing the score. We used 180 distinct check photos across 29 sections. A photo can cover more than one section. The balanced column weights the near and far check groups equally within each of the 26 sections with both groups available.

| Fitting input | Distinct phone frames | Pooled checks | Balanced checks |
| --- | ---: | ---: | ---: |
| Municipal only | 0 | 16.2% | 14.2% |
| Nearby pass | 114 | 21.9% | 22.0% |
| Across, first view per section | 29 | 28.1% | 25.9% |
| Across, up to two views | 54 | 30.7% | 27.7% |
| Across, up to three views | 78 | 31.2% | 28.1% |
| Across, up to four views | 97 | 31.5% | 28.5% |
| Both passes | 211 | 31.8% | 29.1% |

The across pass beat the municipal baseline on all 29 sections. Both passes beat the across pass by over five percentage points on one section. Nearby footage helped on the near checks alone, where both scored 18.7% and across scored 15.9%. A single stretch of up to 60 m chosen by counting unsupported municipal openings covered seven sections. Using the far fit there and keeping the city layout elsewhere scored 19.0% overall.

The [tile selector](../row/facade_tiles.py) starts with the first coverage candidate and adds views separated along the street. All variants share alignment from the existing survey and the same segmentation system. This tests how many frames to process after alignment. We still need to test alignment from a single new walk. These results say little about stair depth, ironwork or materials.

Run `row/opposite_review.py` with the [even-side environment](../row/run_opposite.sh), the absolute paths to `runs/opposite`, `runs/semfit/tiles` and a private output folder. The per-section scores go to `runs/opposite/capture-budget.json`. Keep the exported crops local.

## First independent phone check

We reserved 7352–7366 avenue De Chateaubriand, three adjacent façades spanning 24 m. None appears in the study's manual mark files. Their municipal observations are already part of the four-street experiment. The independent evidence will come from the phone.

| Address | Doors | Windows | Balconies |
| --- | ---: | ---: | ---: |
| 7352–7356 | 2 | 6 | 1 |
| 7358–7362 | 1 | 9 | 2 |
| 7364–7366 | 2 | 7 | 2 |

The private baseline is `runs/assemblies/chateaubriand-across.json`, SHA-256 `5319257fdc33515eba226e613c1f4bb25c56488bd0e70b31406aed468c434ef2`. Leave this file fixed. For the first field trial, choose **Free walk without map** and **Across** in Frontage. Walk on the odd sidewalk once, keeping the even façades in frame from a few metres before 7352 until a few metres past 7366. No return leg is planned.

Split by source frame before fitting. Check the saved predictions against reserved views first. Record door counts and positions by floor, paired heights, stair direction and obscured areas separately. Then compare a two-frame fit with the full across pass on the same reserved views. Flag any alignment failure before interpreting a change in overlap.
