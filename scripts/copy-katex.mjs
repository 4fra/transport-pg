import fs from "node:fs";
import path from "node:path";

const srcDist = path.resolve("node_modules/katex/dist");
const srcFonts = path.join(srcDist, "fonts");
const destDir = path.resolve("public/katex");

fs.mkdirSync(path.join(destDir, "fonts"), { recursive: true });
fs.mkdirSync(path.join(destDir, "contrib"), { recursive: true });
fs.copyFileSync(path.join(srcDist, "katex.min.css"), path.join(destDir, "katex.min.css"));
fs.copyFileSync(path.join(srcDist, "katex.min.js"), path.join(destDir, "katex.min.js"));
fs.copyFileSync(
  path.join(srcDist, "contrib", "auto-render.min.js"),
  path.join(destDir, "contrib", "auto-render.min.js"),
);
for (const name of fs.readdirSync(srcFonts)) {
  if (name.endsWith(".woff2")) {
    fs.copyFileSync(path.join(srcFonts, name), path.join(destDir, "fonts", name));
  }
}
console.log("Copied KaTeX CSS, JS, auto-render, and woff2 fonts to public/katex/");
