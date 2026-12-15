// Stand-in photos for the image-path test (Phase 7): abstract pictures of a real
// photo's size and weight, written to public/images/photos/ under the file names the
// content uses, for the slots whose picture is not here yet, so the build treats them
// as photos. They show no person and no place (a flat colour under grain), are made on
// the fly in CI, and are never committed or deployed: the `photos` job of
// .github/workflows/ci.yml makes them in its own checkout. Locally: run, build, test,
// then `--remove`.
//
//   node scripts/stand-in-photos.mjs           write a stand-in for each empty slot
//   node scripts/stand-in-photos.mjs --remove  delete the stand-ins again
//
// A file that is already there is a real picture (the generated pictures of 2026-12-13
// are committed): it is never overwritten. The script lists what it wrote in
// node_modules/.cache/stand-in-photos.json, and `--remove` deletes only those files, so
// it never deletes a real picture either. Today only Shafiq Hasan's photo (REAL-01) is
// still empty.
//
// Sizes follow the photo requirements for the firm (docs/handoff/07-Photo-Requirements.md):
// JPG or WebP (from the file name), the slot's shape, under 300 KB.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const DIR = path.join(process.cwd(), "public/images/photos");

/** Home hero and two more Home photos, About (Shafiq Hasan's slot and the office), one service page. */
export const STAND_INS = [
  { file: "hero-cpa-client-meeting-dallas.webp", width: 1600, height: 1200, hue: [70, 110, 150] },
  { file: "client-meeting-financial-plan.webp", width: 1600, height: 1200, hue: [150, 120, 90] },
  { file: "contact-client-support.webp", width: 1200, height: 800, hue: [90, 130, 110] },
  { file: "shafiq-hasan-cpa.jpg", width: 1200, height: 1500, hue: [140, 130, 120] },
  { file: "accounting-desk-documents.webp", width: 1600, height: 1200, hue: [110, 120, 140] },
  { file: "tax-preparation-services.webp", width: 1600, height: 1200, hue: [160, 110, 70] },
];

/** The files this script wrote (outside public/, so it is never built or deployed). */
const WRITTEN = path.join(process.cwd(), "node_modules/.cache/stand-in-photos.json");
const written = () => (existsSync(WRITTEN) ? JSON.parse(readFileSync(WRITTEN, "utf8")) : []);

if (process.argv.includes("--remove")) {
  const files = written().filter((file) => STAND_INS.some((s) => s.file === file));
  for (const file of files) rmSync(path.join(DIR, file), { force: true });
  rmSync(WRITTEN, { force: true });
  console.log(`Removed ${files.length} stand-in photo(s) from public/images/photos/.`);
  process.exit(0);
}

const empty = STAND_INS.filter(({ file }) => {
  if (!existsSync(path.join(DIR, file))) return true;
  console.log(`public/images/photos/${file}  real picture, kept`);
  return false;
});

/** Grain at one scale, stretched to the full size: large blotches down to fine texture. */
async function grain(width, height, divisor, sigma) {
  const w = Math.max(8, Math.round(width / divisor));
  const h = Math.max(8, Math.round(height / divisor));
  return sharp({ create: { width: w, height: h, channels: 3, noise: { type: "gaussian", mean: 128, sigma } } })
    .resize(width, height, { kernel: "cubic" })
    .png()
    .toBuffer();
}

mkdirSync(DIR, { recursive: true });
mkdirSync(path.dirname(WRITTEN), { recursive: true });
for (const { file, width, height, hue } of empty) {
  // A mid-tone colour under grain at four scales. Like a photo, it keeps detail at every
  // size, so the optimizer's AVIF and WebP files weigh what a photo's would (at 640px
  // wide about 50 KB AVIF, 80 KB WebP: on the heavy side of real photos).
  const [r, g, b] = hue;
  const base = await sharp({ create: { width, height, channels: 3, background: { r, g, b } } })
    .png()
    .toBuffer();
  const layers = await Promise.all([
    grain(width, height, 64, 90),
    grain(width, height, 16, 70),
    grain(width, height, 4, 40),
    grain(width, height, 1, 10),
  ]);
  const picture = sharp(base).composite(layers.map((input) => ({ input, blend: "overlay" })));
  const encoded = file.endsWith(".webp") ? picture.webp({ quality: 66 }) : picture.jpeg({ quality: 66, mozjpeg: true });
  await encoded.toFile(path.join(DIR, file));
  writeFileSync(WRITTEN, JSON.stringify([...new Set([...written(), file])]) + "\n");
  const kb = Math.round(statSync(path.join(DIR, file)).size / 1024);
  console.log(`public/images/photos/${file}  ${width}×${height}  ${kb} KB`);
}
