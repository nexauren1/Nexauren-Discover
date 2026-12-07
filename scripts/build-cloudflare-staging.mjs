import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const dataSource = path.join(root, "web", "data", "discover");
const dataTarget = path.join(root, "site", "data", "discover");

await mkdir(dataTarget, { recursive: true });
const dataFiles = (await readdir(dataSource)).filter(name => name.endsWith(".json"));
if (dataFiles.length === 0) {
  throw new Error("No Discover JSON data files were found in web/data/discover.");
}
for (const name of dataFiles) {
  await copyFile(path.join(dataSource, name), path.join(dataTarget, name));
}
console.log("Prepared " + dataFiles.length + " Discover data files for the staging site.");

const projectId = process.env.FIREBASE_PROJECT_ID || "studio-5739835328-3b0c7";
if (projectId !== "studio-5739835328-3b0c7") {
  throw new Error("FIREBASE_PROJECT_ID does not match the existing Nexauren Discover project.");
}
const firebaseConfig = {
  apiKey: process.env.FIREBASE_API_KEY || "",
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || "studio-5739835328-3b0c7.firebaseapp.com",
  projectId,
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "studio-5739835328-3b0c7.firebasestorage.app",
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || "905571797091",
  appId: process.env.FIREBASE_WEB_APP_ID || "",
  messagingVapidKey: process.env.FIREBASE_WEB_PUSH_CERTIFICATE_KEY || ""
};

const configPath = path.join(root, "site", "js", "firebase-config.js");
await writeFile(
  configPath,
  "// Generated for the staging build from public Firebase Web configuration.\n" +
    "export const firebaseConfig = " + JSON.stringify(firebaseConfig, null, 2) + ";\n",
  "utf8"
);

const workerPath = path.join(root, "site", "firebase-messaging-sw.js");
let serviceWorker = await readFile(workerPath, "utf8");
const marker = "__FIREBASE_CONFIG__";
if (!serviceWorker.includes(marker)) {
  throw new Error("Firebase messaging service-worker config marker was not found.");
}
serviceWorker = serviceWorker.replace(marker, JSON.stringify(firebaseConfig));
await writeFile(workerPath, serviceWorker, "utf8");

if (!firebaseConfig.apiKey || !firebaseConfig.appId) {
  console.warn("Firebase Web API key or app ID is missing in Cloudflare build variables. Public Discover can load, but sign-in and push notifications will remain disabled until configured.");
} else {
  console.log("Firebase Web configuration injected for the staging build.");
}
