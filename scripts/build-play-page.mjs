#!/usr/bin/env node
/**
 * build-play-page.mjs — generate the durable /play/ page from the built game page.
 *
 * WHY (Dec 18, 2026, FIX ALL item (f)): bobsgame.com's root is a landing page
 * (site/index.html) and the game lives at /play/. The game page must be
 * REGENERATED from the fresh build on every deploy — the previous hand-made
 * static copy in the webroot silently rotted when a deploy rotated the hashed
 * bundle names, leaving /play/ on a black screen (404'd JS) for two days.
 *
 * The transform is deliberately tiny: the built game index.html, plus the
 * "← bobsgame.com home · Music" link the Dec 15, 2026 homepage ruling put on
 * the play page. Everything else (including the miniplayer, whose iframe
 * title is set dynamically in the source page) is the build's own output.
 *
 * Usage: node scripts/build-play-page.mjs [dist/renderer/index.html] [output]
 * Default output: dist/play-page/index.html
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const srcPath = process.argv[2] ?? "dist/renderer/index.html";
const outPath = process.argv[3] ?? "dist/play-page/index.html";

const HOME_LINK = `    <div id="home-link" style="position:fixed;top:8px;left:8px;z-index:9997;font-family:sans-serif;font-size:13px;background:rgba(0,0,0,.65);padding:5px 10px;border-radius:4px;">
      <a href="/" style="color:#ffd700;text-decoration:none;">&#8592; bobsgame.com home</a>
      <span style="color:#888;">&middot;</span>
      <a href="/music/" style="color:#ffd700;text-decoration:none;">Music</a>
    </div>
`;

let html = readFileSync(srcPath, "utf8");
if (!html.includes('<div id="loading">')) {
  console.error(`[build-play-page] ${srcPath} has no <div id="loading"> anchor — build output shape changed?`);
  process.exit(1);
}
if (html.includes('id="home-link"')) {
  console.error("[build-play-page] source already contains #home-link — refusing to double-inject");
  process.exit(1);
}
html = html.replace('<div id="loading">', HOME_LINK + '    <div id="loading">');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, html);
console.log(`[build-play-page] wrote ${outPath} from ${srcPath}`);
