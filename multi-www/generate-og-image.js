#!/usr/bin/env node
/**
 * Génère l'image d'aperçu des liens partagés (WhatsApp, Facebook, X…) : public/og-image.png
 * 1200×630 : logo blanc recadré sur la couleur de la marque + accroche.
 * Usage : node generate-og-image.js
 */
import sharp from "sharp";
import path from "path";

const W = 1200;
const H = 630;
const BACKGROUND = "#C26840";   // theme-color du site
const logoPath = path.resolve("src/assets/brand/benji-blanc-logo.png");
const outPath = path.resolve("public/og-image.png");

const logo = await sharp(logoPath).trim().resize({ height: 300, fit: "inside" }).png().toBuffer();
const { width: lw, height: lh } = await sharp(logo).metadata();

const tagline = Buffer.from(`
<svg width="${W}" height="80" xmlns="http://www.w3.org/2000/svg">
  <text x="50%" y="50" text-anchor="middle" font-family="Georgia, 'DejaVu Serif', serif"
        font-size="34" fill="#FFFFFF">La marketplace des boutiques indépendantes au Congo</text>
</svg>`);

await sharp({ create: { width: W, height: H, channels: 3, background: BACKGROUND } })
  .composite([
    { input: logo, left: Math.round((W - lw) / 2), top: Math.round(H / 2 - lh / 2 - 50) },
    { input: tagline, left: 0, top: Math.round(H / 2 + lh / 2 - 20) },
  ])
  .png({ compressionLevel: 9 })
  .toFile(outPath);

console.log(`✅ ${outPath} (${W}×${H}, logo ${lw}×${lh})`);
