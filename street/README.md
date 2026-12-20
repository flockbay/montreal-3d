# Rue Drolet

[Public walk](https://rue-drolet.vercel.app) on the Peich Vercel team. A static Next.js export streams both rows from the same origin. A shared URL preserves the position in metres and which side the viewer faces. The site requests no indexing. Anyone can download the public geometry and its material textures.

## Rebuild on the mini

From this directory, the source folder is the private Gardens build with the Entrances and even-side exports installed. The packer takes the street mesh and odd façades from Entrances, the phone model from the even-side experiment and the sun directions from the daylight study. It removes proxy buildings from the road and places the even-side buildings along the street grade.

```sh
npm ci
npm test
src="$HOME/Library/Application Support/Drolet Gardens/site"
node pack.mjs "$src" public/blocks
npm run build
```

The packer writes a hashed manifest in app/route-data.json. The generated blocks stay on the mini. Use an empty blocks directory when repacking to keep stale exports out of the release. Each file is a gzip stream containing a meshopt GLB. Serve it as binary without a Content-Encoding header. The browser decompresses it before handing it to Three.js.

## Publish

The production project is peich/rue-drolet. Deploy only the contents of out/ and vercel.json together from an isolated staging directory linked to that project. The local link is in runs/public-walk/release under the repository root. Keep the capture folders, original photographs, review pages, private URLs and environment files outside the deployment. Compare the live blocks against the manifest and check the walk on desktop and mobile after deployment.

## Villeray district

The [district viewer](https://rue-drolet.vercel.app/villeray.html#overview) uses five generated public assets in public/district. See [district build instructions](../neighbourhood/OVERNIGHT.md) for geodata preparation, tests and staging. A fresh export needs the original blocks, the district assets and the public catalogue. The last complete staging area on the mini is runs/district/mobile/publish. Keep all three when deploying. The original runs/public-walk/release only contains the Drolet walk and catalogue. The district source credits are in public/district-sources.txt.


The search accepts business names, for example [Huis Clos](https://rue-drolet.vercel.app/villeray.html?q=huis+clos). A link with `?shop=<key>` selects an exact survey record. Each storefront card distinguishes estimated designs from signs drawn with a photographic reference. The city survey describes past occupancy. The viewer does not confirm that a business is still open.

## District performance check

Serve the static export locally on a free port. From street, run the benchmark with Playwright and a matching Chromium. The mini has a global Playwright installation. CHROMIUM selects the installed headless shell. Omit METAL on other platforms and compare runs on the same renderer.

```sh
export NODE_PATH="$(npm root -g)"
export CHROMIUM="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell"
results="../runs/district/mobile/$(date +%s)"
mkdir -p "$results"
METAL=1 MAX_RETAINED_MIB=100 node district-benchmark.cjs http://127.0.0.1:3169 "$results" 48 >"$results/metrics.jsonl"
```

Each 390 × 844 viewport starts in a fresh browser context. The script saves the initial view and measures alternating zoom steps after six warmup frames. The first draw can be a shadow pass. Memory covers the V8 heap and backing stores after forced garbage collection. GPU memory, Safari behaviour and performance on physical phones require separate measurement. The optional 100 MiB cap catches retained building arrays on this setup.
