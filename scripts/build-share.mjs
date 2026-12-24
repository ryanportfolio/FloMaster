// Draws public/share.png (1200 x 630), the picture shown when a page is shared: the logo over the
// site's own house engraving. Run after `npm run build` when either drawing changes.
import sharp from "sharp";

const NAVY = "#12253f", SKY = "#7db4d8";
const house = await sharp("dist/plate/house.svg", { density: 110 }).resize({ width: 760 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height } = house.info;
// The engraving's lines (its alpha) in the card's sky blue.
const lines = await sharp(house.data, { raw: house.info }).extractChannel(3).raw().toBuffer();
const rgba = Buffer.alloc(width * height * 4);
for (let i = 0; i < width * height; i++) rgba.set([0x7d, 0xb4, 0xd8, lines[i] * 0.75], i * 4);
const art = await sharp(rgba, { raw: { width, height, channels: 4 } }).extract({ left: 0, top: 0, width, height: Math.min(height, 470) }).png().toBuffer();
const logo = await sharp("src/assets/logo-static.svg", { density: 300 }).resize({ width: 760 }).toBuffer();
const bar = await sharp({ create: { width: 1200, height: 8, channels: 3, background: SKY } }).png().toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 3, background: NAVY } })
  .composite([{ input: art, left: (1200 - width) / 2, top: 160 }, { input: logo, left: 220, top: 46 }, { input: bar, left: 0, top: 622 }])
  .png({ palette: true }).toFile("public/share.png");
