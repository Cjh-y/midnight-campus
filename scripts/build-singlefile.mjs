/**
 * Inlines the Vite production bundle (JS + CSS) into a single, fully offline
 * HTML file. No game asset is loaded from the network.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");
const htmlPath = path.join(dist, "index.html");
if (!fs.existsSync(htmlPath)) {
  console.error("dist/index.html not found. Run `npm run build` first.");
  process.exit(1);
}

const html = fs.readFileSync(htmlPath, "utf8");
const assets = fs.readdirSync(path.join(dist, "assets"));
const jsFile = assets.find((file) => file.endsWith(".js"));
const cssFile = assets.find((file) => file.endsWith(".css"));
if (!jsFile || !cssFile) {
  console.error("Production JS/CSS assets not found.");
  process.exit(1);
}

const js = fs.readFileSync(path.join(dist, "assets", jsFile), "utf8");
const css = fs.readFileSync(path.join(dist, "assets", cssFile), "utf8");
if (/<\/script/i.test(js) || /<\/style/i.test(css)) {
  console.error("Unsafe closing tag inside an inlined asset.");
  process.exit(1);
}
const scriptTag = new RegExp(`<script type="module" crossorigin src="\\.\\/assets\\/${jsFile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"><\\/script>`);
const linkTag = new RegExp(`<link rel="stylesheet" crossorigin href="\\.\\/assets\\/${cssFile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}">`);
if (!scriptTag.test(html) || !linkTag.test(html)) {
  console.error("Could not locate Vite asset tags in dist/index.html.");
  process.exit(1);
}

const output = html
  .replace(linkTag, `<style>\n${css}\n</style>`)
  .replace(scriptTag, `<script type="module">\n${js}\n</script>`);
const outPath = path.join(root, "midnight-campus.html");
fs.writeFileSync(outPath, output);
console.log(`Single-file build: ${path.relative(root, outPath)} (${(output.length / 1024).toFixed(0)} KB)`);
