// Draws the brand sources that @capacitor/assets needs in assets/ (icon and splash), from the same
// mark as public/icons: a white pulse line on the brand green (#0d7068); splash on #f4f7f6.
//   node scripts/generate-native-assets.mjs && npx capacitor-assets generate --android --ios \
//     --iconBackgroundColor '#0d7068' --splashBackgroundColor '#f4f7f6'
// `sharp` comes with @capacitor/assets.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

const BRAND = '#0d7068';
const SPLASH_BACKGROUND = '#f4f7f6';
const OUT = 'assets';

/** The pulse in a 512 x 512 box, as in public/icons/icon-512x512.png. */
const PULSE =
  '<path d="M65 256H155L207 118L305 392L357 256H447" fill="none" stroke="#fff" ' +
  'stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>';

/** SVG of `size` px with the pulse scaled by `scale` around the center, over `background`. */
function svg(size, { background, scale, rounded = 0 }) {
  const shape = background
    ? `<rect width="512" height="512" rx="${rounded}" fill="${background}"/>`
    : '';
  const offset = (512 - 512 * scale) / 2;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">` +
      `${shape}<g transform="translate(${offset} ${offset}) scale(${scale})">${PULSE}</g></svg>`,
  );
}

async function png(file, buffer) {
  await sharp(buffer).png().toFile(`${OUT}/${file}`);
  console.log(`${OUT}/${file}`);
}

mkdirSync(OUT, { recursive: true });

// iOS icon (and Android legacy): full bleed square, the system rounds it.
await png('icon-only.png', svg(1024, { background: BRAND, scale: 0.9 }));
// Android adaptive icon: the mark stays inside the central 66 % (safe zone), background apart.
await png('icon-foreground.png', svg(1024, { scale: 0.62 }));
await sharp({ create: { width: 1024, height: 1024, channels: 3, background: BRAND } })
  .png()
  .toFile(`${OUT}/icon-background.png`);
console.log(`${OUT}/icon-background.png`);

// Splash: the app icon (rounded square) centered on the app background.
const splashSize = 2732;
const logoSize = 720;
const logo = await sharp(svg(logoSize, { background: BRAND, scale: 0.9, rounded: 112 }))
  .png()
  .toBuffer();
const splash = await sharp({
  create: {
    width: splashSize,
    height: splashSize,
    channels: 3,
    background: SPLASH_BACKGROUND,
  },
})
  .composite([{ input: logo, gravity: 'center' }])
  .png()
  .toBuffer();
await png('splash.png', splash);
await png('splash-dark.png', splash);
