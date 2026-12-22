"use client";
import { useEffect, useRef, useState } from "react";
import { search, type Place } from "./geo";
import type { SurveyStatus } from "./survey";
import type { Scene } from "./scene";
import {
  evidenceLabel,
  loadTrial,
  trialStops,
  trialIndex,
  trialLink,
  type Trial,
} from "./trial";
import { arrow, type Plate } from "./curb";
import {
  drawSign,
  plateDesign,
  plateHeight,
  plateUnits,
  plateWidth,
} from "./parkingSigns";
import { seasonalLink, seasons, seasonFrom, type Season } from "./seasons";
import s from "./map.module.css";

const icons = {
  summer:
    "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  spring: "M12 21v-6C4 16 3 10 3 8c6 0 9 3 9 7 0-8 4-11 10-11-.6 6-3.7 9-10 9",
  autumn: "M5 18C-1 5 14 8 20 3c1 12-4 19-15 15ZM3 21l11-10",
  winter:
    "M12 2v20 M3.34 7l17.32 10 M3.34 17 20.66 7 M9 4l3 3 3-3 M9 20l3-3 3 3 M4 11l4-1-1-4 M17 18l-1-4 4-1 M4 13l4 1-1 4 M17 6l-1 4 4 1",

  search: "M21 21l-5-5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0",
  layers: "m2 8 10-5 10 5-10 5z M2 12l10 5 10-5 M2 16l10 5 10-5",
  map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15",
  walk: "M15 4a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 1 1 3.2 0 M5 13l2-4 5-2 3 5 4 1 M12 7l-2 7 5 3 1 5 M10 14l-2 5-4 3",
  home: "M3 10l9-7 9 7 M5 9v12h14V9 M10 21v-7h4v7",
  plus: "M5 12h14 M12 5v14",
  minus: "M5 12h14",
  close: "M6 6l12 12M6 18 18 6",
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
  arrow: "M4 12h16 M14 6l6 6-6 6",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v6 M12 7v.5",
};
function Icon({ id }: { id: keyof typeof icons }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={icons[id]} />
    </svg>
  );
}
function Panel({ plate }: { plate: Plate }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) drawSign(ctx, plate);
  }, [plate]);
  const height =
    (plateHeight(plateDesign(plate.text)) / plateWidth) * plateUnits;
  return (
    <div className={s.plate}>
      <canvas ref={ref} width={plateUnits} height={height} aria-hidden />
      <div>
        <small>
          {plate.code} {arrow(plate.arrow)}
        </small>
        <div lang="fr">
          {plate.text
            .replace(/^\\P\s*/, "Stationnement interdit · ")
            .replace(/^\\A\s*/, "Arrêt interdit · ")}
        </div>
      </div>
    </div>
  );
}
function BikeKey() {
  return (
    <div className={s.bikeKey}>
      <i />
      Track or path
      <i />
      Painted
      <i />
      Shared
    </div>
  );
}
const descriptions: Record<string, string> = {
  protected: "On-street cycle track",
  painted: "Painted bike lane",
  offroad: "Off-road path",
  shared: "Shared street",
  velorue: "Vélorue",
};
const stops: Place[] = [
  { name: "Filmed block", x: 116, z: 634, scale: 52 },
  { name: "Parc Jarry", x: -563, z: 1039, scale: 650 },
  { name: "Parc Villeray", x: 28, z: -307, scale: 345 },
  { name: "Nicolas-Tillemont", x: 742, z: -1117, scale: 250 },
];
export default function Viewer() {
  const canvas = useRef<HTMLCanvasElement>(null),
    marker = useRef<HTMLDivElement>(null);
  const compass = useRef<SVGSVGElement>(null);
  const [tour, setTour] = useState<{
    trial?: Trial;
    places: Place[];
    index: number;
    city: boolean;
  }>();
  const [season, setSeason] = useState<Season>("summer");
  const [review, reviewing] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [flat, setFlat] = useState(false);
  const [survey, report] = useState<SurveyStatus>(null);
  const [scene, set] = useState<Scene>(),
    [panel, show] = useState(""),
    [query, write] = useState("");
  const [selection, pick] = useState<Place | null>(null),
    [walking, walk] = useState(false),
    [error, fail] = useState(false);
  const [bikes, ride] = useState(false),
    [parking, park] = useState(true),
    [markings, mark] = useState(true);
  const [retail, shops] = useState(true);
  const [confidence, paint] = useState(false),
    [green, trees] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams(location.search);
    setSeason(seasonFrom(params.get("season")));
    const city = params.get("model") !== "base";
    Promise.all([import("./scene"), loadTrial(controller.signal)])
      .then(async ([{ start }, trial]) => {
        const api = await start(
          canvas.current!,
          (p) => {
            show("");
            pick(p);
          },
          (x, z, a, flat) => {
            if (compass.current)
              compass.current.style.transform = "rotate(" + a + "rad)";
            setFlat(flat);
            if (marker.current)
              Object.assign(marker.current.style, {
                left: 50 + x / 40.96 + "%",
                top: 50 + z / 35.84 + "%",
                transform: "translate(-50%,-50%) rotate(" + -a + "rad)",
              });
          },
          controller.signal,
          report,
          trial?.observations,
          city,
        );
        if (!controller.signal.aborted) {
          const places = trialStops(api.rows, trial?.examples ?? api.drawings);
          const index = trialIndex(params, places.length);
          const visiting = !!trial || params.has("facades");
          if (places.length) {
            setTour({ trial, places, index, city });
            if (visiting) {
              if (!api.inspect(places[index]))
                throw Error("No comparison stop");
              reviewing(true);
            }
          }
          set(api);
          walk((visiting && !!places.length) || api.startedWalking);
          ride(api.bikeView);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          console.error(e);
          fail(true);
        }
      });
    return () => controller.abort();
  }, []);
  const toggle = (name: string) => {
    show(panel === name ? "" : name);
    pick(null);
    write("");
  };
  const compare = (city: boolean, step?: number, start?: number) => {
    if (!scene || !tour) return;
    const index =
      ((start ?? tour.index) + (step ?? 0) + tour.places.length) %
      tour.places.length;
    if (confidence) {
      scene.confidence(false);
      paint(false);
    }
    scene.municipal(city);
    if (step !== undefined) {
      scene.inspect(tour.places[index]);
      reviewing(true);
      walk(true);
      pick(null);
      show("");
    }
    setTour({ ...tour, index, city });
    history.replaceState(
      history.state,
      "",
      trialLink(
        tour.trial
          ? location.href
          : seasonalLink(
              location.origin + location.pathname + "?facades=1",
              season,
            ).href,
        index,
        city,
      ),
    );
  };
  const current = tour?.places[tour.index];
  const observed = tour?.trial?.observations.find(
    (row) => row.address === current?.name,
  )?.openings.length;
  const imageId = current && tour?.trial?.sources[current.name];
  const jump = (p: Place) => {
    reviewing(false);
    if (p.shop && !retail) {
      shops(true);
      scene?.toggleShops(true);
    }
    scene?.go(p);
    walk(false);
    show("");
    write("");
  };
  const wide = () => {
    scene?.overview();
    walk(false);
    show("");
  };
  const changeMode = () => {
    scene?.walk(selection);
    walk(!walking);
    show("");
    pick(null);
  };
  const shop = selection?.shop,
    tree = selection?.tree,
    route = selection?.route,
    roof = selection?.roof,
    face = selection?.face;
  const results = query.trim()
    ? search(scene?.rows ?? [], query)
    : [...stops, ...(scene?.samples ?? [])];
  return (
    <div
      className={s.map}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setPhoto(false);
          show("");
          pick(null);
        }
      }}
    >
      <canvas ref={canvas} aria-label="Villeray 3D map" />
      <div className={s.brand}>
        <svg width="39" height="36" viewBox="0 0 39 36" aria-hidden>
          <path
            fill="#b95330"
            d="M1 15 17 5v8L1 23zm20-5 10-6 7 4-17 11zM1 26l16-10v9L1 35zm20-4 17-11v9L21 31z"
          />
        </svg>
        <div>
          <h1>Montréal 3D</h1>
          <small>Villeray</small>
        </div>
      </div>
      <div className={s.tools}>
        <button
          aria-label="Search addresses"
          aria-expanded={panel === "search"}
          onClick={() => toggle("search")}
        >
          <Icon id="search" />
          <span>Search</span>
        </button>
        <label className={s.season} data-season={season} title="Change season">
          <Icon id={season} />
          <span>{season}</span>
          <Icon id="down" />
          <select
            aria-label="Season"
            disabled={!scene}
            value={season}
            onChange={(event) => {
              const next = seasonFrom(event.currentTarget.value);
              scene?.setSeason(next);
              setSeason(next);
              history.replaceState(
                history.state,
                "",
                seasonalLink(location.href, next),
              );
            }}
          >
            {seasons.map((key) => (
              <option key={key} value={key}>
                {key[0].toUpperCase() + key.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <button
          aria-label="Map layers"
          aria-expanded={panel === "layers"}
          onClick={() => toggle("layers")}
        >
          <Icon id="layers" />
        </button>
        <button
          aria-label="About the model"
          aria-expanded={panel === "about"}
          onClick={() => toggle("about")}
        >
          <Icon id="info" />
        </button>
      </div>
      {tour && current && review && !panel && !selection && (
        <div className={s.review} aria-label="Façade comparison">
          <button
            aria-label="Previous façade"
            onClick={() => compare(tour.city, -1)}
          >
            <Icon id="arrow" />
          </button>
          <button
            className={s.stop}
            title="Recenter on this façade"
            onClick={() => compare(tour.city, 0)}
          >
            <small>
              {tour.index + 1} / {tour.places.length} ·{" "}
              {!tour.trial && tour.city
                ? "City 360° · Draft"
                : evidenceLabel(
                    tour.city,
                    !!observed,
                    scene?.inferred(current) ?? 0,
                  )}
            </small>
            <b aria-live="polite">{current.name}</b>
          </button>
          <button
            aria-label="Next façade"
            onClick={() => compare(tour.city, 1)}
          >
            <Icon id="arrow" />
          </button>
        </div>
      )}
      {survey && !review && !panel && !selection && (
        <div className={s.survey} data-capture={survey.stage}>
          {survey.stage === "error" ? (
            <button onClick={() => scene?.source(survey.city)}>
              Detail unavailable · Retry
            </button>
          ) : (
            <>
              {survey.compare && (
                <button
                  aria-label={survey.compare.label}
                  onClick={() => {
                    scene?.faceRow(survey.compare!);
                    walk(true);
                  }}
                >
                  {survey.compare.label}
                  <Icon id="arrow" />
                </button>
              )}
              <button
                aria-pressed={!survey.city || !survey.compare}
                onClick={() => scene?.source(false)}
              >
                Frontage
              </button>
              {survey.compare && (
                <button
                  aria-pressed={survey.city}
                  onClick={() => scene?.source(true)}
                >
                  City 360°
                </button>
              )}
              {survey.stage === "loading" && (
                <span role="status">Loading detail…</span>
              )}
            </>
          )}
        </div>
      )}
      {panel && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label="Close"
            onClick={() => show("")}
          >
            <Icon id="close" />
          </button>
          {panel === "search" ? (
            <>
              <input
                aria-label="Business, street address or park"
                placeholder="Business, address or park"
                autoFocus
                value={query}
                onChange={(e) => write(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && results[0]) jump(results[0]);
                }}
              />
              {!query && tour && !tour.trial && (
                <button className={s.nearest} onClick={() => compare(true, 0)}>
                  Explore {tour.places.length} façades <Icon id="arrow" />
                </button>
              )}
              <small>{query ? "Matches" : "Places to explore"}</small>
              {results.map((p, i) => (
                <div key={i}>
                  {!query && i === stops.length && (
                    <small className={s.samples}>
                      Storefronts with photo references
                    </small>
                  )}
                  <button className={s.result} key={i} onClick={() => jump(p)}>
                    {!query.trim() && p.shop ? p.shop.name : p.name}
                    <Icon id="arrow" />
                  </button>
                </div>
              ))}
              {!results.length && (
                <p>Try just the street name or civic number.</p>
              )}
            </>
          ) : panel === "layers" ? (
            <>
              <h2>Map layers</h2>
              {tour && (
                <>
                  <button
                    className={s.nearest}
                    onClick={() => compare(tour.city, 0)}
                  >
                    {tour.trial
                      ? "Resume façade study"
                      : "Explore " + tour.places.length + " façades"}{" "}
                    <Icon id="arrow" />
                  </button>
                  <label>
                    <input
                      type="checkbox"
                      checked={tour.city}
                      onChange={() => compare(!tour.city)}
                    />
                    City 360° façades
                  </label>
                </>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={retail}
                  onChange={() => {
                    shops(!retail);
                    scene?.toggleShops(!retail);
                  }}
                />
                Storefront signs · {scene?.shopCount}
              </label>
              {retail && (
                <button
                  className={s.nearest}
                  onClick={() => {
                    scene?.nearestShop();
                    walk(false);
                  }}
                >
                  Nearest storefront <Icon id="arrow" />
                </button>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={bikes}
                  onChange={() => {
                    ride(!bikes);
                    scene?.toggleBikes(!bikes);
                  }}
                />
                Bike network · 26.8 km
              </label>
              {bikes && (
                <>
                  <BikeKey />
                  <p className={s.credits}>
                    Includes seasonal routes. Lane positions are approximate.
                  </p>
                </>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={parking}
                  onChange={() => {
                    park(!parking);
                    scene?.toggleSigns(!parking);
                  }}
                />
                Parking signs
              </label>
              {parking && (
                <button
                  className={s.nearest}
                  onClick={() => {
                    scene?.nearest();
                    walk(false);
                  }}
                >
                  Read nearest pole <Icon id="arrow" />
                </button>
              )}
              {!!scene?.crossingCount && (
                <label>
                  <input
                    type="checkbox"
                    checked={markings}
                    onChange={() => {
                      mark(!markings);
                      scene?.toggleMarkings(!markings);
                    }}
                  />
                  Crosswalks · 2018 aerial sample
                </label>
              )}
              <hr className={s.divider} />
              <label>
                <input
                  type="checkbox"
                  checked={green}
                  onChange={() => {
                    trees(!green);
                    scene?.canopy(!green);
                  }}
                />
                Trees, gardens and benches
              </label>
              {green && (
                <button
                  className={s.nearest}
                  onClick={() => {
                    reviewing(false);
                    scene?.nearestTree();
                    walk(false);
                  }}
                >
                  Identify nearest tree <Icon id="arrow" />
                </button>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={confidence}
                  onChange={() => {
                    paint(!confidence);
                    scene?.confidence(!confidence);
                    if (!confidence) reviewing(false);
                  }}
                />
                Roof height confidence
              </label>
              <div className={s.key}>
                <i />
                High
                <i />
                Medium
                <i />
                Low
              </div>
              <p>
                Low confidence often means several homes share one roof outline
                or too few height samples were available.
              </p>
            </>
          ) : (
            <>
              <h2>About this model</h2>
              {tour?.trial && (
                <p>
                  The four-street study estimates openings and wall colours from
                  Ville de Montréal panoramas on Mapillary. Switch models to
                  compare the same camera angle. Tap the address to return to
                  it. Foliage and parked cars can hide entrances. Mixed layouts
                  fill gaps with inferred openings. Colour only keeps the
                  standard layout.
                </p>
              )}
              <p>
                Our Villeray pilot covers 5.67 km², with 4,128 roof outlines and
                15,011 trees. Terrain, roof colours and heights come from public
                maps, aerial photographs and laser surveys.
              </p>
              <p>
                We drew façades on De Chateaubriand, Saint-Denis and
                Henri-Julien from city panoramas. Tap Search to tour the drafts.
                Some entrances and stairs are missing or misplaced. Tap the
                address to recenter the view.
              </p>
              <p>
                Roofs can span several homes. Outside surveyed and reconstructed
                streets, windows, balconies, doors and wall colours are
                illustrative. Tree crowns are approximate. Tap a nearby public
                tree to see its inventory record. We estimated heights and crown
                widths using trunk diameters and the 2015 canopy survey where
                available. Aerial imagery guides the placement of grass and
                garden beds. Individual garden plants are illustrative. Parc
                Jarry paths and pond follow the 2017–2022 base map. Most
                furniture records date to 2013. Shapes and orientations are
                estimates.
              </p>
              <p>
                Drag to pan. Scroll, pinch or double-tap to zoom. Slide two
                fingers up to tilt or down for a bird’s-eye view. Twist to
                rotate. With a mouse, right-drag or Shift-drag to tilt and
                rotate. Tap the compass to face north. Select a building for
                details. In Walk, drag to look around and hold the arrows or use
                WASD to move.
              </p>
              <p>
                Choose Filmed block in Search to see a street reconstructed from
                iPhone footage. Tap Even side to compare Frontage with City 360°
                from the same angle. Both models include estimates.
              </p>
              <p>
                City 360° uses Ville de Montréal panoramas on Mapillary, adapted
                under{" "}
                <a href="https://creativecommons.org/licenses/by-sa/4.0/">
                  CC BY-SA 4.0
                </a>
                . See the <a href="/district-sources.txt">image credits</a>.
              </p>
              <a href="/walk.html">Take a guided street walk ↗</a>
              <p className={s.credits}>
                Adapted from Ville de Montréal, CMM and © Gouvernement du
                Québec, 2018 imagery.{" "}
                <a
                  href="/district-sources.txt"
                  target="_blank"
                  rel="noreferrer"
                >
                  Sources &amp; licences
                </a>
              </p>
            </>
          )}
        </div>
      )}
      {tree && selection && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label="Dismiss tree"
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>
            Public tree{tree.year ? " · Surveyed " + tree.year : ""}
          </small>
          <h2>{tree.name}</h2>
          <em>{tree.latin}</em>
          <p>
            Recorded trunk diameter <strong>{tree.diameter} cm</strong>
            {tree.planted ? " · Planted " + tree.planted : ""}
          </p>
          <div className={s.figures}>
            <div>
              <strong>{tree.height.toFixed(1)} m</strong>Est. height
            </div>
            <div>
              <strong>{(tree.radius * 2).toFixed(1)} m</strong>Est. crown width
            </div>
          </div>
          <p className={s.credits}>
            From the{" "}
            <a
              href="https://donnees.montreal.ca/fr/dataset/arbres"
              target="_blank"
              rel="noreferrer"
            >
              city inventory
            </a>
            .{" "}
            {tree.canopy
              ? "Estimates include the 2015 canopy survey."
              : "Size estimated from the tree type and trunk diameter."}
          </p>
          <div className={s.actions}>
            <button
              onClick={() => {
                jump(selection);
                pick(null);
              }}
            >
              Focus
            </button>
            <button onClick={() => pick(null)}>Back to map</button>
          </div>
        </div>
      )}
      {route && selection && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label="Dismiss route"
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>Bike network · {Math.round(route.length)} m</small>
          <h2>{route.name}</h2>
          <strong>{route.kinds.map((k) => descriptions[k]).join(" / ")}</strong>
          <p>
            {route.season === "seasonal"
              ? "Seasonal route"
              : "Four-season network"}
            {route.separator && " · " + route.separator}
          </p>
          <p className={s.credits}>
            Approximate alignment. The city maps many routes along the street
            centre. This layer does not show live conditions.
          </p>
          <div className={s.actions}>
            <button
              onClick={() => {
                jump(selection);
                pick(null);
              }}
            >
              Focus
            </button>
            <button onClick={() => pick(null)}>Back to map</button>
          </div>
        </div>
      )}
      {selection?.pole && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label="Dismiss signs"
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>City inventory · Pole {selection.pole.id}</small>
          <h2>Parking signs</h2>
          {selection.pole.signs.map((plate) => (
            <Panel key={plate.id} plate={plate} />
          ))}
          <details className={s.inventory}>
            <summary>Original municipal records</summary>
            {selection.pole.signs.map((plate) => (
              <div key={plate.id}>
                <small>
                  Panel {plate.id} · Arrow {plate.arrow}
                </small>
                <div lang="fr">{plate.text}</div>
              </div>
            ))}
            <a
              href="https://donnees.montreal.ca/fr/dataset/stationnement-sur-rue-signalisation-courant"
              target="_blank"
              rel="noreferrer"
            >
              Montréal · {scene?.date} UTC ↗
            </a>
          </details>
          <p className={s.credits}>
            Municipal records drawn on the city&apos;s catalogue plates. Position
            is approximate.{" "}
            {selection.pole.signs.some((p) => p.text.includes("S3R")) &&
              "The records leave out the resident permit sector. "}
            Check the posted signs before parking.
          </p>
          <div className={s.actions}>
            <button
              onClick={() => {
                jump(selection);
                pick(null);
              }}
            >
              Focus
            </button>
            <button onClick={() => pick(null)}>Back to map</button>
          </div>
        </div>
      )}
      {selection && shop && (
        <div className={`${s.card} ${s.storefront}`}>
          <button
            className={s.close}
            aria-label="Dismiss storefront"
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>
            {shop.photoDate ? "Photo reference" : "Estimated design"}
          </small>
          <h2>{shop.name}</h2>
          <strong>{shop.address}</strong>
          <details key={shop.key}>
            <summary>How we modelled this sign</summary>
            <p>
              {shop.photoDate
                ? "Sign shape and colours estimated from a photograph."
                : "Name from the 2025 commercial survey. Colours, lettering and placement are illustrative."}{" "}
              {shop.food && "Name also matched the food register."}
            </p>
            <p className={s.credits}>
              {shop.photoDate && (
                <>
                  {shop.reference ? (
                    <a target="_blank" rel="noreferrer" href={shop.reference}>
                      Reference · {shop.photoDate} ↗
                    </a>
                  ) : (
                    <>Private photograph</>
                  )}
                  <br />
                </>
              )}
              <a
                target="_blank"
                rel="noreferrer"
                href="https://donnees.montreal.ca/fr/dataset/locaux-commerciaux"
              >
                Montréal survey ↗
              </a>{" "}
              · Occupancy may have changed.
            </p>
          </details>
          <div className={s.actions}>
            <button
              onClick={() => {
                jump(selection);
                pick(null);
              }}
            >
              Focus
            </button>
            <button onClick={() => pick(null)}>Back to map</button>
          </div>
        </div>
      )}
      {roof && selection && !shop && (
        <div className={s.card}>
          <button
            className={s.close}
            aria-label="Dismiss building"
            onClick={() => pick(null)}
          >
            <Icon id="close" />
          </button>
          <small>
            {face?.use || roof.use} ·{" "}
            {face?.year || roof.year || "year unknown"}
          </small>
          <h2>{selection.name}</h2>
          <div className={s.figures}>
            <div>
              <strong>{(roof.pitch?.ridge ?? roof.h).toFixed(1)} m</strong>Roof
              height
            </div>
            {face && (
              <div>
                <strong>
                  {face.setback ? face.setback.toFixed(1) + " m" : "Overlap"}
                </strong>
                Roof to sidewalk
              </div>
            )}
          </div>
          <p>
            {roof.confidence[0].toUpperCase() + roof.confidence.slice(1)} height
            confidence.{" "}
            {roof.addresses.length > 1 ? "Shared roof outline. " : ""}
            {face?.projected ? "Estimated parcel match. " : ""}
            {scene?.captured(roof.id)
              ? "Frontage detail available up close. Some features are estimates."
              : scene?.drawings.includes(selection.name)
                ? "Draft from city panoramas. Some entrances and stairs may be missing."
                : "Façade details are inferred."}
          </p>
          {tour && !tour.trial && scene?.drawings.includes(selection.name) && (
            <button
              className={s.nearest}
              onClick={() =>
                compare(
                  true,
                  0,
                  tour.places.findIndex((p) => p.name === selection.name),
                )
              }
            >
              Compare façade <Icon id="arrow" />
            </button>
          )}
          <div className={s.actions}>
            <button
              onClick={() => {
                jump(selection);
                pick(null);
              }}
            >
              Focus
            </button>
            <button
              onClick={() => {
                if (walking) {
                  reviewing(false);
                  scene?.go(selection);
                  scene?.walk(selection);
                  pick(null);
                } else changeMode();
              }}
            >
              <Icon id="walk" />
              Street view
            </button>
          </div>
        </div>
      )}
      {tour && review && photo && imageId && !panel && !selection && (
        <div className={s.reference}>
          <img
            key={imageId}
            src={"/district/views/" + (tour.index + 1) + ".webp"}
            alt={"Municipal view of " + current?.name}
          />
          <a
            target="_blank"
            rel="noreferrer"
            href={
              "https://www.mapillary.com/app/?pKey=" + imageId + "&focus=photo"
            }
          >
            Montréal · Mapillary ↗
          </a>
        </div>
      )}
      <div className={s.locator}>
        <button
          aria-label="Jump on neighbourhood map"
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            jump({
              name: "Map",
              x: 4096 * ((e.clientX - box.left) / box.width - 0.5),
              z: 3584 * ((e.clientY - box.top) / box.height - 0.5),
              scale: 205,
            });
          }}
        >
          <div ref={marker} />
        </button>
        <small>Villeray</small>
        <b>↑ N</b>
      </div>
      <div className={s.nav}>
        {tour && review ? (
          <>
            <button aria-pressed={!tour.city} onClick={() => compare(false)}>
              Base model
            </button>
            <button aria-pressed={tour.city} onClick={() => compare(true)}>
              City 360°
            </button>
            {imageId && (
              <button
                aria-pressed={photo}
                onClick={() => {
                  show("");
                  pick(null);
                  setPhoto(!photo);
                }}
              >
                Photo
              </button>
            )}
            <button
              aria-label="Exit façade study"
              onClick={() => {
                reviewing(false);
                if (!tour.trial) {
                  scene?.municipal(true);
                  setTour({ ...tour, city: true });
                  history.replaceState(
                    history.state,
                    "",
                    seasonalLink(location.origin + location.pathname, season),
                  );
                }
              }}
            >
              <Icon id="close" />
            </button>
          </>
        ) : (
          <>
            <button onClick={wide} aria-label="Whole neighbourhood">
              <Icon id="map" />
              Overview
            </button>
            {tour && (
              <button onClick={() => compare(tour.city, 0)}>
                <Icon id="home" />
                Façades
              </button>
            )}
            <button onClick={changeMode} className={s.primary}>
              <Icon id={walking ? "up" : "walk"} />
              {walking ? "Fly" : "Walk"}
            </button>
          </>
        )}
      </div>
      <div className={s.zoom}>
        {!walking && (
          <>
            <button
              aria-label="Reset north"
              title="Reset north"
              onClick={() => scene?.resetNorth()}
            >
              <svg
                ref={compass}
                width="26"
                height="30"
                viewBox="0 0 26 30"
                aria-hidden
              >
                <path fill="#bc4628" d="M13 1L20 18 13 15 6 18Z" />
                <path fill="#65827a" d="M13 29L6 18 13 15 20 18Z" />
              </svg>
            </button>
            <button
              aria-label={flat ? "Tilt to 3D" : "View from above"}
              className={s.tilt}
              onClick={() => scene?.toggleTilt()}
            >
              {flat ? "3D" : "2D"}
            </button>
          </>
        )}
        {(walking ? [1, -1] : [0.5, 2]).map((d, i) =>
          walking ? (
            <button
              key={"w" + i}
              aria-label={i ? "Back" : "Forward"}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                scene?.move(d);
              }}
              onLostPointerCapture={() => scene?.move(0)}
              onPointerCancel={() => scene?.move(0)}
            >
              <Icon id={i ? "down" : "up"} />
            </button>
          ) : (
            <button
              key={i}
              aria-label={i ? "Zoom out" : "Zoom in"}
              onClick={() => scene?.zoom(d)}
            >
              <Icon id={i ? "minus" : "plus"} />
            </button>
          ),
        )}
      </div>
      {bikes && !selection && !panel && (
        <div className={s.legend}>
          <small>Bike network · approximate</small>
          <BikeKey />
        </div>
      )}
      {confidence && !bikes && (
        <div className={s.legend}>
          <small>Roof confidence</small>
          <div className={s.key}>
            <i />
            High
            <i />
            Medium
            <i />
            Low
          </div>
        </div>
      )}
      {!scene && (
        <div className={s.loading} role="status">
          {error ? (
            <>
              3D view unavailable.
              <button onClick={() => location.reload()}>Retry</button>
            </>
          ) : (
            "Building Villeray…"
          )}
        </div>
      )}
    </div>
  );
}
