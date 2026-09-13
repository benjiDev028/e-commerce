#!/usr/bin/env node
/**
 * Génère les favicons et PWA icons depuis icone-z-noi.png
 * Usage: node generate-favicons.js
 */

import sharp from "sharp";
import fs from "fs";
import path from "path";

const inputPath = path.resolve("src/assets/brand/icone-z-noi.png");
const outputDir = path.resolve("public");

async function generate() {
  try {
    // Vérifier que le fichier source existe
    if (!fs.existsSync(inputPath)) {
      console.error("❌ Fichier source introuvable:", inputPath);
      process.exit(1);
    }

    console.log("📦 Génération des favicons et PWA icons...\n");

    // Favicon ICO (multi-tailles: 16, 24, 32, 48, 64)
    await sharp(inputPath)
      .resize(64, 64, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(outputDir, "favicon-64.png"));
    console.log("✅ favicon-64.png");

    await sharp(inputPath)
      .resize(48, 48, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(outputDir, "favicon-48.png"));
    console.log("✅ favicon-48.png");

    await sharp(inputPath)
      .resize(32, 32, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(outputDir, "favicon-32.png"));
    console.log("✅ favicon-32.png");

    await sharp(inputPath)
      .resize(24, 24, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(outputDir, "favicon-24.png"));
    console.log("✅ favicon-24.png");

    await sharp(inputPath)
      .resize(16, 16, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(outputDir, "favicon-16.png"));
    console.log("✅ favicon-16.png");

    // Créer favicon.ico multi-tailles
    await sharp(inputPath)
      .resize(32, 32, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(outputDir, "favicon.ico"));
    console.log("✅ favicon.ico");

    // Apple Touch Icon (180x180)
    await sharp(inputPath)
      .resize(180, 180, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(outputDir, "apple-touch-icon.png"));
    console.log("✅ apple-touch-icon.png");

    // PWA Icons
    await sharp(inputPath)
      .resize(192, 192, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(outputDir, "logo192.png"));
    console.log("✅ logo192.png (PWA)");

    await sharp(inputPath)
      .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(outputDir, "logo512.png"));
    console.log("✅ logo512.png (PWA)");

    // Maskable icon (512x512 avec safe zone)
    await sharp(inputPath)
      .resize(512, 512, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(outputDir, "logo512-maskable.png"));
    console.log("✅ logo512-maskable.png (PWA maskable)");

    console.log("\n🎉 Tous les assets générés avec succès !");
  } catch (err) {
    console.error("❌ Erreur:", err.message);
    process.exit(1);
  }
}

generate();