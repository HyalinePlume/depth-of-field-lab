// Regenerate the static MathML after editing a data-tex attribute in index.html.
// Only this optional authoring step needs KaTeX. The page has no runtime dependency.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const katex = require(process.argv[2] ? path.resolve(process.argv[2]) : "katex");
const file = path.join(__dirname, "..", "index.html");
const html = fs.readFileSync(file, "utf8");
const output = html.replace(/<span data-tex="([^"]+)">[\s\S]*?<\/span>/g, (_, tex) => {
  if (!tex.startsWith("\\displaystyle ")) throw new Error("Missing \\displaystyle in " + tex);
  const result = katex.renderToString(tex, { displayMode:true, output:"mathml", throwOnError:true });
  const math = result.slice(result.indexOf("<math"), result.indexOf("</math>") + 7);
  if (!math.includes("<mstyle")) throw new Error("Unexpected math output for " + tex);
  return `<span data-tex="${tex}">${math}</span>`;
});
if (output !== html) fs.writeFileSync(file, output);
