import fs from "node:fs";
import path from "node:path";

const srcCss = path.resolve("node_modules/katex/dist/katex.min.css");
const srcFonts = path.resolve("node_modules/katex/dist/fonts");
const destDir = path.resolve("public/katex");

fs.mkdirSync(path.join(destDir, "fonts"), { recursive: true });
fs.copyFileSync(srcCss, path.join(destDir, "katex.min.css"));
for (const name of fs.readdirSync(srcFonts)) {
  if (name.endsWith(".woff2")) {
    fs.copyFileSync(path.join(srcFonts, name), path.join(destDir, "fonts", name));
  }
}
console.log("Copied KaTeX CSS and woff2 fonts to public/katex/");
