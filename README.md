# Montréal 3D

A 3D map of Montréal that you can walk and drive through in a browser: [montreal3d.com](https://montreal3d.com/). Roofs, streets, trees and terrain come from the city's open data. Fronts of homes are drawn from street photographs on Mapillary, read by Claude. Where no photo shows a home, it borrows the front of a similar one.

The map is built one neighbourhood at a time. Villeray came first, then La Petite-Patrie. **[CONTRIBUTING.md](CONTRIBUTING.md) says how to build another one**, from an empty folder to a pull request.

## The two halves

| Folder | What it does |
| --- | --- |
| `neighbourhood/` | Python. Downloads the open data, works out the map and reads the photos. One command, `build_area`, runs its forty-odd steps |
| `street/` | The viewer: a static Next.js page with three.js. Its [README](street/README.md) explains the files, the rules where two neighbourhoods meet, and the checks |

`street/app/villeray/areas.json` lists the neighbourhoods and `neighbourhood/claims.json` says who works on which. `runs/` and `data/` hold downloads and results and stay out of git.

## Start

```sh
AREA=outremont ./setup.sh
```

It installs the packages and ends with a list of what this machine still lacks. To look at the viewer afterwards, run `AREA=outremont npm run build` in `street/` and serve `street/out`.

## Before you change how buildings are drawn

- [AGENTS.md](AGENTS.md): the rules. The first one is to repair the method, never one address.
- [LEARNINGS.md](LEARNINGS.md): every experiment, with what failed. Search it before trying something. Older entries mention scripts and folders of the first pilot that are not in this repository.
- [ROADMAP.md](ROADMAP.md) and [BACKLOG.md](BACKLOG.md): what comes next.

## Credits

Ville de Montréal, Gouvernement du Québec, STM, OpenStreetMap contributors and the photographers of Mapillary. The full lists are in [`licenses.txt`](street/public/licenses.txt) and in the `district-sources.txt` of each neighbourhood. The project itself has no licence yet, so ask before you reuse the code.
