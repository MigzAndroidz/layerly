import sharp from "sharp";

for (const size of [32, 180, 192, 512]) {
  // Keep the favicon's layers on whole pixels even at 16px. Larger
  // icons leave the corners clear of the PWA maskable safe zone.
  const side = size === 32 ? 24 : Math.round(size * 0.64);
  const logo = await sharp("public/mark.svg", { density: 1200 })
    .resize(side)
    .png()
    .toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: "#000" } })
    .composite([{ input: logo }])
    .png()
    .toFile(`public/icon-${size}.png`);
}
