// Stand-in photos for the image-path test (Phase 7): abstract pictures of a real
// photo's size and weight, written to public/images/photos/ under the file names the
// content already uses, so the build treats them as the firm's photos. They show no
// person and no place (a flat colour under grain), are made on the fly in CI, and are
// never committed or deployed: the `photos` job of .github/workflows/ci.yml makes
// them in its own checkout. Locally: run, build, test, then `--remove`.
//
//   node scripts/stand-in-photos.mjs           write the stand-ins
//   node scripts/stand-in-photos.mjs --remove  delete them again
//
// Sizes follow the photo requirements for the firm (docs/handoff/07-Photo-Requirements.md):
// JPG, the slot's shape, under 300 KB.
import { existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const DIR = path.join(process.cwd(), "public/images/photos");

/** Home hero and two more Home photos, About (Shafiq Hasan's slot and the office), one service page. */
export const STAND_INS = [
  { file: "hero-cpa-client-meeting-dallas.jpg", width: 1600, height: 1200, hue: [70, 110, 150] },
  { file: "shafiq-hasan-client-meeting.jpg", width: 1600, height: 1200, hue: [150, 120, 90] },
  { file: "contact-client-support.jpg", width: 1200, height: 800, hue: [90, 130, 110] },
  { file: "shafiq-hasan-cpa.jpg", width: 1200, height: 1500, hue: [140, 130, 120] },
  { file: "accounting-team-working-environment.jpg", width: 1600, height: 1200, hue: [110, 120, 140] },
  { file: "tax-preparation-services.jpg", width: 1600, height: 1200, hue: [160, 110, 70] },
];

if (process.argv.includes("--remove")) {
  for (const { file } of STAND_INS) rmSync(path.join(DIR, file), { force: true });
  console.log(`Removed ${STAND_INS.length} stand-in photos from public/images/photos/.`);
  process.exit(0);
}

for (const { file } of STAND_INS) {
  if (existsSync(path.join(DIR, file))) {
    console.error(`public/images/photos/${file} exists: it may be a real photo. Nothing written.`);
    process.exit(1);
  }
}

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
for (const { file, width, height, hue } of STAND_INS) {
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
  await sharp(base)
    .composite(layers.map((input) => ({ input, blend: "overlay" })))
    .jpeg({ quality: 66, mozjpeg: true })
    .toFile(path.join(DIR, file));
  const kb = Math.round(statSync(path.join(DIR, file)).size / 1024);
  console.log(`public/images/photos/${file}  ${width}×${height}  ${kb} KB`);
}
