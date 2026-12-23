import sharp from "sharp";

for (const size of [180, 192, 512]) {
  const side = Math.round(size * 0.64);
  const logo = await sharp("public/mark.svg", { density: 1200 })
    .resize(side)
    .png()
    .toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: "#000" } })
    .composite([{ input: logo }])
    .png()
    .toFile(`public/icon-${size}.png`);
}
