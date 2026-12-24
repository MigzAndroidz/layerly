import sharp from "sharp";

for (const size of [32, 180, 192, 512]) {
  // Match the reference's 184-unit bottle on a 320-unit tile. Even the
  // bottom corners fit within the maskable safe radius (40% of the tile).
  // Enlarge only the favicon so the cuts survive browser downsampling.
  const height = size === 32 ? 24 : Math.round(size * 184 / 320);
  const logo = await sharp("public/mark.svg", { density: 288 })
    .resize({ height })
    .png()
    .toBuffer();
  // Full bleed: the launcher supplies the outer shape.
  const tile = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <linearGradient id="tile" x2=".6" y2="1">
        <stop stop-color="#333"/>
        <stop offset=".6" stop-color="#212121"/>
        <stop offset="1" stop-color="#191919"/>
      </linearGradient>
      <rect width="100%" height="100%" fill="url(#tile)"/>
    </svg>`);
  await sharp(tile)
    .composite([{ input: logo }])
    .removeAlpha()
    .png()
    .toFile(`public/icon-${size}.png`);
}
