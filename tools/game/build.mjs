// Bundles src/main.js (+ three, three addons, rapier incl. its wasm) into ../../static/game.js.
//   npm run build         minified (what gets committed)
//   npm run build -- --dev   unminified + readable errors (use while developing)
//   npm run watch         rebuild on save (dev build)
import { build, context } from "esbuild";
const watch = process.argv.includes("--watch"), dev = watch || process.argv.includes("--dev");
const opts = {
  entryPoints: ["src/main.js"], outfile: "../../static/game.js", bundle: true, format: "esm", target: "es2020",
  minify: !dev, sourcemap: false, legalComments: "none", logLevel: "info", loader: { ".css": "text", ".glsl": "text" },
};
if (watch) { const c = await context(opts); await c.watch(); console.log("watching src/ ..."); }
else { const t = Date.now(); await build(opts); console.log("built in", Date.now() - t, "ms", dev ? "(dev)" : "(min)"); }
