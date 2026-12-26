# Build a neighbourhood

This is the whole path for one neighbourhood, written for you and for the Claude Code that helps you. The commands use Outremont. Replace `outremont` for another place.

You end with a pull request. Xavier checks the edges, joins it to the map and publishes it.

## 1. What you need

| | |
| --- | --- |
| Computer | A Mac with Apple silicon and 16 GB of memory. Ubuntu on x86 is prepared for (see section 8) and not tried yet. Windows is not |
| Disk | At least 20 GB free for the build and one batch at a time. City files and the build take about 3 GB, packages 1.5 GB, a batch of 260 homes 2.5 GB. All photos of a neighbourhood come to 15 to 40 GB, and those of a finished batch can go |
| Programs | `brew install uv node git gh`, and [Claude Code](https://claude.com/claude-code) |
| Claude | Your own subscription. Run `claude auth login` once |
| GitHub | `gh auth login`, with the account that Xavier invited |
| Mapillary | A free account. On [the developer page](https://www.mapillary.com/dashboard/developers) register an application (any name, any website, only "read") and copy its *client token* |
| From Xavier | One archive, `outremont-handover.zip`. It holds the area's cut of the 2018 orthophoto (the original sheet is a 1.9 GB file that takes 5 GB of memory to read), the drawings of the parking signs, two days of street works, worked examples for the reader and the built files of the areas next door |

```sh
gh repo clone <repo> montreal3d && cd montreal3d
echo 'MAPILLARY_KEY=<your client token>' > .env
AREA=outremont ./setup.sh ~/Downloads/outremont-handover.zip
```

`.env` is ignored by git. Keep it that way. Setup ends with a check that you can repeat at any time:

```sh
AREA=outremont .venv/bin/python -m neighbourhood.ready
```

It lists what is there and what is missing by stage. You can build once the `build` stage is complete. Do not build before the Mapillary key is there: the build keeps an empty list of traffic signs without it. (If that happened, delete `runs/areas/outremont/work/street/features.json` and build again.)

## 2. Claim it

One neighbourhood, one person. `neighbourhood/claims.json` holds the claims:

```json
"outremont": { "by": "your GitHub name", "since": "2026-12-26" }
```

If it is free, add yours in a small pull request before you start. The area also needs an entry in `street/app/villeray/areas.json`. When it lacks one, `.venv/bin/python -m neighbourhood.quarters "<name>"` prints it. Never change the `origin` of an area that exists.

Work on a branch named after the area: `git switch -c outremont`.

## 3. Build it from open data

```sh
AREA=outremont .venv/bin/python -m neighbourhood.build_area --list    # the steps
AREA=outremont .venv/bin/python -m neighbourhood.build_area           # all of them
```

The first run downloads about 1 GB from donnees.montreal.ca, the STM, OpenStreetMap and others. It asks the city for one file every ten seconds, so give it 20 minutes and leave that pace alone. After that a full build takes about 11 minutes on a Mac mini. A step runs again only when its code or its input changed. Every step writes a log in `runs/areas/outremont/work/log/`.

Look at it:

```sh
(cd street && AREA=outremont npm run build && python3 -m http.server 3170 --bind 127.0.0.1 --directory out)
```

and open `http://127.0.0.1:3170/?area=outremont`. Without `AREA` the build prepares Villeray. Every home stands at its real place and height, with a borrowed front.

## 4. Hold it to the rules

```sh
cd street
AREA=outremont node --test rules.test.mjs
node border.mjs
node --test border.test.mjs
```

`rules.test.mjs` holds the map to its rules: cars face along the traffic, nobody waits on the road, nothing stands inside anything. A new neighbourhood breaks some of them the first time. Sort the failures before you touch anything:

1. **The rule counts on the size or the features of Villeray.** Make the rule follow the size of the area, or ask for the feature only where the city has it. Do not lower a number until it passes.
2. **The city's data differs here.** Make the step that reads it cope, for every area.
3. **The map is wrong.** Repair the step or the viewer rule that placed the thing. Write a failing test first.

Then run the tests of an area that already worked, `AREA=petite-patrie`, because the same code draws it.

The Python tests run one file at a time: `.venv/bin/python -m unittest neighbourhood.seam_test`. Those of the pilot street read private downloads and end with `No such file` in a fresh clone. For a file that you change, compare the result before and after.

## 5. Photos and reading

Homes are read in batches of about 400, whole streets together.

```sh
export AREA=outremont
.venv/bin/python -m neighbourhood.batch list           # all photos near homes, and the batches b01, b02...
.venv/bin/python -m neighbourhood.batch photos b01     # download them and straighten each front
.venv/bin/python -m neighbourhood.batch read b01       # Claude reads every home
.venv/bin/python -m neighbourhood.batch check b01      # which readings hold, and sheets to look at
.venv/bin/python -m neighbourhood.batch report b01     # REPORT.md
```

Do one batch to the end of section 6 before you start the second. Every command goes on where it stopped.

**What it uses.** The first batch of La Petite-Patrie, 260 homes with `claude-sonnet-5-6`, took 1,253 requests, 17.2 million tokens in (8 million of them from the cache) and 3 million out. For 1,000 homes that makes about 66 million in and 11.5 million out, $262 at list price. On the largest plan (Max 20x) it was about 9% of a week per 1,000 homes. A smaller plan has several times less room, so expect to spread the batches over weeks. The report of a batch shows the share of your week at its first and last request. When the plan is empty the command stops and says so. Run it again when the plan has room. Leave the model as it is, so that all neighbourhoods are read alike.

**What to look at.** `check` prints the reasons that hold homes back and writes sheets of 40 homes with the reading drawn on the photo. Open every sheet. A fault that shows in more than 3% of a batch is a fault of the method: find its class, write a test, repair the shared code. A home that is held back keeps its borrowed front, and that is fine.

## 6. Drawing and judging

```sh
.venv/bin/python -m neighbourhood.batch draw            # every checked batch goes on the map
.venv/bin/python -m neighbourhood.batch pictures b01    # each drawn home, photographed on the map
.venv/bin/python -m neighbourhood.batch judge b01       # Claude compares photo and drawing, twice
.venv/bin/python -m neighbourhood.batch draw            # again, without the refused homes
```

Judging adds about a sixth to the tokens. It writes sheets with photo and drawing side by side, the refused ones first. Look at them yourself too. Then run section 4 again.

## 7. Send it

What travels where:

| | Where | Size |
| --- | --- | --- |
| Code, tests, `areas.json`, `claims.json`, an entry in LEARNINGS.md | git | small |
| `street/public/areas/outremont/` without `district/`: ground pictures, surroundings, trees, signs, place, credits | git | 4 to 7 MB |
| `district/` of the area and all readings | a file on a GitHub release of this private repository | 15 to 30 MB |
| Photos, downloads, `runs/` | nowhere, they stay with you | |

Commit the small public files once, at the end. Every version stays in the history for good.

```sh
AREA=outremont .venv/bin/python -m neighbourhood.handover results outremont-results.zip
gh release create outremont-1 outremont-results.zip --prerelease --title "Outremont, first delivery" --notes "For pull request #..."
gh pr create
```

The pull request says: homes in the area, homes drawn from photos, what the rules still report and why, what you changed in shared code, tokens used. Add six pictures of the map. Pictures belong in the pull request, never in git.

**The edges.** Everything belongs to the area that holds its middle, which `neighbourhood/seam.py` decides, so two neighbours never draw the same tree. Your build reads 150 m of the areas next door and leaves that part out at the end. Do not rebuild or send the neighbours. After the merge Xavier unpacks your results, builds the areas beside yours again and runs `border.mjs` on both sides.

## Never

- **Repair one address.** No list of exceptions, no coordinates typed in by hand. If a building is wrong, its class is wrong.
- **Put photos in git**, in a pull request or in a public place: not the Mapillary photos, not the straightened fronts, and no photo that you or anyone took privately. Drawings made from them are fine, with the credit that the build writes.
- **Put a key or a password in git**, in a prompt or in a log.
- **Publish the site or push to `main`.** Xavier does both.
- **Ask donnees.montreal.ca faster** than one file every ten seconds.
- Skip or delete a test because it fails.

## When something is missing

| Message | What to do |
| --- | --- |
| `... is missing` or `needs ..., which no step makes` | Run the check of section 1. Most often the archive is not unpacked |
| `No Mapillary key` | `.env` in the root of the repository, one line, `MAPILLARY_KEY=...` |
| `The Claude plan has nothing left for now` | Wait, then repeat the same command |
| `The disk is nearly full` | Delete `photos/` of a batch that is drawn and judged |
| The computer crawls | One heavy step at a time. Close the browser that shows the map |
