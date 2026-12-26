import { copyFile, mkdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(projectRoot, "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const destination = path.join(projectRoot, "artifacts", "azraq-debug.apk");

await stat(source);
await mkdir(path.dirname(destination), { recursive: true });
await copyFile(source, destination);
console.log(`Debug APK saved to ${path.relative(projectRoot, destination)}`);
