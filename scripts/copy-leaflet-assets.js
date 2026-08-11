#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const src = path.join(root, 'node_modules', 'leaflet', 'dist');
const dst = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'leaflet');

if (!fs.existsSync(src)) {
  console.warn('copy-leaflet-assets: node_modules/leaflet not found, skipping');
  process.exit(0);
}

fs.mkdirSync(dst, {recursive: true});
for (const file of ['leaflet.min.js', 'leaflet.min.css']) {
  fs.copyFileSync(path.join(src, file), path.join(dst, file));
  console.log(`copy-leaflet-assets: ${file} → android/app/src/main/assets/leaflet/`);
}
