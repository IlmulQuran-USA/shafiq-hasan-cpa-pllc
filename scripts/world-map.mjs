// Makes the admin's world map (Admin v3, docs/admin-v3-plan.md section 7):
//
//   node scripts/world-map.mjs
//
// Source: Natural Earth 1:50m countries (public domain, https://www.naturalearthdata.com/),
// as redistributed by the world-atlas package (ISC). The shapes are projected to Equal
// Earth, simplified in the map's own units (points rounded to half a unit, near-duplicate
// and straight-line points dropped, islets under MIN_AREA left out, but every country's
// largest part kept) and written to src/lib/admin/world-map.ts as compact relative paths,
// a server-only module: the Dashboard and the Visitors page
// (server components) import it and pass the paths to the map as props, so none of it is
// in a browser bundle. Admin-only: no public page imports it (tests/unit/admin/scope.test.ts).
//
// Dev dependencies only (world-atlas, topojson-client, d3-geo,
// i18n-iso-countries); nothing here runs when the site builds or serves a request.
// Antarctica is left out (no visitors are expected there, and it is a fifth of the map's
// height); a visit from there is still counted and listed by name.
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { geoArea, geoEqualEarth, geoPath, geoStream } from "d3-geo";
import { feature } from "topojson-client";

const require = createRequire(import.meta.url);
const countries = require("i18n-iso-countries");
/** Natural Earth scale: 110m (coarse) or 50m (finer); see docs/04-ARCHITECTURE.md. */
const SCALE = process.env.MAP_SCALE ?? "50m";
if (!["110m", "50m"].includes(SCALE)) throw new Error(`MAP_SCALE must be 110m or 50m, not ${SCALE}`);
const topology = require(`world-atlas/countries-${SCALE}.json`);

const WIDTH = 960;
/**
 * Detail, in the map's own units (960 wide): every point is rounded to 1/RES of a unit,
 * a point closer than MIN_STEP to the last one kept is dropped, a point on the straight
 * line between its neighbours (within TOLERANCE) is dropped, and a ring smaller than
 * MIN_AREA square units (an islet you could not see) is left out.
 */
const RES = 2;
const MIN_STEP = Number(process.env.MAP_MIN_STEP ?? 1);
const TOLERANCE = Number(process.env.MAP_TOLERANCE ?? 0.3);
const MIN_AREA = Number(process.env.MAP_MIN_AREA ?? 1.5);
const OUT = path.join(process.cwd(), "src", "lib", "admin", "world-map.ts");

const all = feature(topology, topology.objects.countries).features;
const land = all.filter((f) => f.properties.name !== "Antarctica");

const projection = geoEqualEarth().fitWidth(WIDTH, { type: "FeatureCollection", features: land });
const [[, top], [, bottom]] = geoPath(projection).bounds({ type: "FeatureCollection", features: land });
const PAD = 4;
const HEIGHT = Math.ceil(bottom - top) + 2 * PAD;
const shift = Math.floor(top) - PAD;

/** The projected rings of a feature (clipped at the antimeridian by d3), shifted up. */
function rings(f) {
  const out = [];
  let ring = null;
  const sink = {
    point(x, y) {
      ring?.push([x, y - shift]);
    },
    lineStart() {
      ring = [];
    },
    lineEnd() {
      if (ring?.length) out.push(ring);
      ring = null;
    },
    polygonStart() {},
    polygonEnd() {},
    sphere() {},
  };
  geoStream(f, projection.stream(sink));
  return out;
}

const area = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0)) / 2;

/** Distance of b from the line a–c. */
function off([ax, ay], [bx, by], [cx, cy]) {
  const dx = cx - ax, dy = cy - ay, len = Math.hypot(dx, dy);
  return len === 0 ? Math.hypot(bx - ax, by - ay) : Math.abs(dy * bx - dx * by + cx * ay - cy * ax) / len;
}

function simplifyRing(r, keep = false) {
  const round = (v) => Math.round(v * RES) / RES;
  let pts = [];
  for (const [x, y] of r) {
    const p = [round(x), round(y)];
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= MIN_STEP) pts.push(p);
  }
  // Drop points that lie on the line between their neighbours, until none is left to drop.
  for (let changed = true; changed && pts.length > 3; ) {
    changed = false;
    const kept = [];
    for (let i = 0; i < pts.length; i++) {
      const a = kept.length ? kept[kept.length - 1] : pts[(i - 1 + pts.length) % pts.length];
      const c = pts[(i + 1) % pts.length];
      if (pts.length - (i - kept.length) > 3 && off(a, pts[i], c) < TOLERANCE) changed = true;
      else kept.push(pts[i]);
    }
    pts = kept;
  }
  return pts.length >= 3 && (keep || area(pts) >= MIN_AREA) ? pts : null;
}

/** A ring as a compact SVG path: the first point absolute, the rest relative. */
const num = (v) => {
  const t = (Math.round(v * RES) / RES).toString();
  return t.startsWith("0.") ? t.slice(1) : t.startsWith("-0.") ? "-" + t.slice(2) : t;
};
function pathOf(rs) {
  return rs
    .map((pts) => {
      let d = `M${num(pts[0][0])} ${num(pts[0][1])}l`;
      for (let i = 1; i < pts.length; i++) {
        const dx = num(pts[i][0] - pts[i - 1][0]);
        const dy = num(pts[i][1] - pts[i - 1][1]);
        d += `${i > 1 && !dx.startsWith("-") ? " " : ""}${dx}${dy.startsWith("-") ? "" : " "}${dy}`;
      }
      return d + "z";
    })
    .join("");
}

/** The largest part of a country (by area on the globe): where its tooltip sits. */
function mainPart(f) {
  if (f.geometry.type !== "MultiPolygon") return f;
  const parts = f.geometry.coordinates.map((c) => ({ type: "Feature", geometry: { type: "Polygon", coordinates: c } }));
  return parts.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a));
}

/**
 * A country too small to draw at this size (Vatican City, Saint Helena, …): a diamond MARK
 * units across at its centre, so its visitors can still be shaded and reached by keyboard.
 */
const MARK = 3;
const diamond = ([x, y]) => [
  [x, y - MARK / 2],
  [x + MARK / 2, y],
  [x, y + MARK / 2],
  [x - MARK / 2, y],
];

// One entry per country code: Natural Earth splits a few countries into several features
// (Australia and Ashmore and Cartier Islands are both 036), and a code must name one
// shape (React keys, one keyboard stop per country). Rings with no area are left out.
const byCode = new Map();
const unnamed = [];
for (const f of land) {
  const code = f.id ? countries.numericToAlpha2(f.id) ?? null : null;
  // Every ring big enough to see, and always the country's largest (a small country such
  // as Singapore or Malta stays on the map, so its visitors can be shown).
  const rs = rings(f);
  const biggest = rs.reduce((b, r) => (area(r) > area(b) ? r : b), rs[0] ?? []);
  const kept = rs
    .map((r) => simplifyRing(r, r === biggest))
    .filter((r) => r && area(r) > 0);
  const [cx, cy] = geoPath(projection).centroid(mainPart(f));
  const at = [cx, cy - shift];
  const size = geoArea(f);
  if (!code) {
    if (kept.length) unnamed.push({ c: null, rings: kept, at, size });
    continue;
  }
  const seen = byCode.get(code);
  if (!seen) byCode.set(code, { c: code, rings: kept, at, size });
  else {
    seen.rings.push(...kept);
    // The tooltip sits on the larger of the features.
    if (size > seen.size) Object.assign(seen, { at, size });
  }
}
const shapes = [...byCode.values(), ...unnamed].map((s) => {
  const rs = s.rings.length ? s.rings : [diamond(s.at.map((v) => Math.round(v * RES) / RES))];
  return { c: s.c, d: pathOf(rs), x: Math.round(s.at[0]), y: Math.round(s.at[1]), marked: !s.rings.length };
});
const marked = shapes.filter((s) => s.marked).map((s) => s.c);
// Codes first in order, then the shapes Natural Earth gives no ISO code (drawn, never shaded).
shapes.sort((a, b) => (a.c ?? "~").localeCompare(b.c ?? "~"));

const rows = shapes.map((s) => `  [${JSON.stringify(s.c)}, ${JSON.stringify(s.d)}, ${s.x}, ${s.y}],`).join("\n");
const source = `import "server-only";

/*
 * The admin's world map. Generated by scripts/world-map.mjs: do not edit by hand.
 * Natural Earth 1:${SCALE} countries (public domain), via world-atlas 2.0.2 (ISC), simplified
 * and projected to Equal Earth, ${WIDTH} × ${HEIGHT}, Antarctica left out. Admin-only:
 * imported by server components, passed to the map as props, never in a browser bundle.
 * Each shape: [ISO 3166-1 alpha-2 code or null, SVG path, tooltip x, tooltip y].
 * One shape per code. A country too small to draw at this size is a small diamond at its centre.
 */
export const MAP_WIDTH = ${WIDTH};
export const MAP_HEIGHT = ${HEIGHT};

export type MapShape = readonly [code: string | null, d: string, x: number, y: number];

export const MAP_SHAPES: readonly MapShape[] = [
${rows}
];
`;
fs.writeFileSync(OUT, source);
const markup = shapes.map((s) => `<path d="${s.d}" class="adm-map-c"></path>`).join("");
console.log(`drawn as a ${MARK}-unit diamond (too small to draw): ${marked.join(", ") || "none"}`);
console.log(
  `${shapes.length} shapes (${shapes.filter((s) => !s.c).length} without a code), ${WIDTH}×${HEIGHT}; ` +
    `module ${(source.length / 1024).toFixed(1)} KB, ${(gzipSync(source).length / 1024).toFixed(1)} KB gzip; ` +
    `map markup about ${(gzipSync(markup).length / 1024).toFixed(1)} KB gzip`,
);
