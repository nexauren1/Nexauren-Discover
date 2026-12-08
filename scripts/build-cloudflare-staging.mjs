import { copyFile, mkdir, readdir, readFile, unlink } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const dataSource = path.join(root, "web", "data", "discover");
const dataTarget = path.join(root, "site", "data", "discover");

await mkdir(dataTarget, { recursive: true });
const dataFiles = (await readdir(dataSource)).filter(name => name.endsWith(".json"));
if (dataFiles.length === 0) {
  throw new Error("No Discover JSON data files were found in web/data/discover.");
}

// Keep staging data in sync with its source and remove deleted/stale JSON files.
for (const existing of await readdir(dataTarget)) {
  if (existing.endsWith(".json") && !dataFiles.includes(existing)) {
    await unlink(path.join(dataTarget, existing));
  }
}
for (const name of dataFiles) {
  await copyFile(path.join(dataSource, name), path.join(dataTarget, name));
}
console.log("Prepared " + dataFiles.length + " Discover JSON data files for the staging site.");

const configPath = path.join(root, "site", "js", "firebase-config.js");
const configTemplate = await readFile(configPath, "utf8");
if (!configTemplate.includes("export const firebaseConfig")) {
  throw new Error("Firebase configuration module template is missing.");
}

const workerPath = path.join(root, "site", "firebase-messaging-sw.js");
const serviceWorkerTemplate = await readFile(workerPath, "utf8");
if (!serviceWorkerTemplate.includes("__FIREBASE_CONFIG__")) {
  throw new Error("Firebase messaging service-worker runtime marker was not found.");
}

// Firebase Web configuration is read from the Worker runtime variables in
// wrangler environment. Do not duplicate those values as Cloudflare Build
// variables: the Worker intercepts both config asset URLs at request time.
console.log("Firebase configuration will be injected by the deployed Worker from runtime variables.");
