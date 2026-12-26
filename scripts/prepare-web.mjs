import { cp, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const webRoot = path.join(projectRoot, "www");
const files = ["index.html", "styles.css", "app.js", "manifest.webmanifest", "sw.js"];

await mkdir(webRoot, { recursive: true });

for (const file of files) {
  await cp(path.join(projectRoot, file), path.join(webRoot, file));
}

await cp(path.join(projectRoot, "assets"), path.join(webRoot, "assets"), { recursive: true });
console.log("Prepared Azraq web assets in www/");
