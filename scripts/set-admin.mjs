import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const projectId = process.env.FIREBASE_PROJECT_ID || "nexauren-story-e8327";
const uid = (process.env.DISCOVER_ADMIN_UID || "").trim();
const confirmedUid = (process.env.DISCOVER_ADMIN_CONFIRM_UID || "").trim();
const action = process.env.DISCOVER_ADMIN_ACTION || "grant";

if (!uid || uid !== confirmedUid) {
  console.error(
    "Por segurança, define DISCOVER_ADMIN_UID e DISCOVER_ADMIN_CONFIRM_UID com o mesmo Firebase UID exato."
  );
  process.exit(1);
}

if (!["grant", "revoke"].includes(action)) {
  console.error("DISCOVER_ADMIN_ACTION deve ser grant ou revoke.");
  process.exit(1);
}

const app = initializeApp({
  credential: applicationDefault(),
  projectId
});
const auth = getAuth(app);
const user = await auth.getUser(uid);
const claims = { ...(user.customClaims || {}) };

if (action === "grant") {
  claims.admin = true;
} else {
  delete claims.admin;
}

await auth.setCustomUserClaims(uid, claims);
await app.delete();

console.log(
  action === "grant"
    ? `Custom claim admin concedida ao UID ${uid} no projeto ${projectId}. O utilizador deve voltar a iniciar sessão ou atualizar o token.`
    : `Custom claim admin removida do UID ${uid} no projeto ${projectId}. O utilizador deve renovar o token.`
);
