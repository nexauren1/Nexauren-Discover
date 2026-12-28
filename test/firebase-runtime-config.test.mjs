import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";

const firebaseEnv = {
  DIRECTORY_V1: "true",
  FIREBASE_API_KEY: "AIzaSyTestPublicClientKey",
  FIREBASE_AUTH_DOMAIN: "studio-5739835328-3b0c7.firebaseapp.com",
  FIREBASE_PROJECT_ID: "studio-5739835328-3b0c7",
  FIREBASE_STORAGE_BUCKET: "studio-5739835328-3b0c7.firebasestorage.app",
  FIREBASE_MESSAGING_SENDER_ID: "905571797091",
  FIREBASE_WEB_APP_ID: "1:905571797091:web:ae41bfedcea8bd0363d056",
  FIREBASE_WEB_PUSH_CERTIFICATE_KEY: "test-vapid-key",
  ASSETS: {
    async fetch() {
      return new Response(
        'importScripts("firebase-app-compat.js");\nconst firebaseConfig = __FIREBASE_CONFIG__;\nif (firebaseConfig.appId) firebase.initializeApp(firebaseConfig);',
        { status: 200, headers: { "content-type": "application/javascript" } }
      );
    }
  }
};

test("serves Firebase module from Worker runtime variables", async () => {
  const response = await worker.fetch(
    new Request("https://test.nexaurenstory.com/js/firebase-config.js"),
    firebaseEnv
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");

  const source = await response.text();
  const prefix = "export const firebaseConfig = Object.freeze(";
  const start = source.indexOf(prefix);
  assert.notEqual(start, -1, "Firebase module should export a frozen config object");
  const jsonStart = start + prefix.length;
  const end = source.indexOf(");", jsonStart);
  assert.notEqual(end, -1, "Firebase config object should be closed");
  const config = JSON.parse(source.slice(jsonStart, end));
  assert.equal(config.projectId, firebaseEnv.FIREBASE_PROJECT_ID);
  assert.equal(config.appId, firebaseEnv.FIREBASE_WEB_APP_ID);
  assert.equal(config.messagingVapidKey, firebaseEnv.FIREBASE_WEB_PUSH_CERTIFICATE_KEY);
});

test("injects the same Firebase runtime config into the messaging service worker", async () => {
  const response = await worker.fetch(
    new Request("https://test.nexaurenstory.com/firebase-messaging-sw.js"),
    firebaseEnv
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("service-worker-allowed"), "/");
  assert.equal(response.headers.get("cache-control"), "no-store");

  const source = await response.text();
  assert.ok(source.includes('"projectId":"studio-5739835328-3b0c7"'));
  assert.ok(source.includes('"appId":"1:905571797091:web:ae41bfedcea8bd0363d056"'));
  assert.ok(!source.includes("__FIREBASE_CONFIG__"));
});
