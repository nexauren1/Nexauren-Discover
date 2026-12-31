let clientPromise = null;

async function firebaseClient() {
  if (clientPromise) return clientPromise;
  clientPromise = (async () => {
    const response = await fetch("/api/firebase-config", {
      headers: { accept: "application/json" },
      cache: "no-store"
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.configured) {
      const error = new Error(payload?.error?.message || "Firebase authentication is not configured on this staging Worker yet.");
      error.code = payload?.error?.code || "firebase_client_config_missing";
      throw error;
    }

    const [appSdk, authSdk] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js")
    ]);
    const appName = "nexauren-discover-v2";
    const app = appSdk.getApps().find(item => item.name === appName) ||
      appSdk.initializeApp({
        apiKey: payload.apiKey,
        authDomain: payload.authDomain,
        projectId: payload.projectId,
        appId: payload.appId
      }, appName);
    const auth = authSdk.getAuth(app);
    await authSdk.setPersistence(auth, authSdk.browserLocalPersistence);
    await new Promise(resolve => {
      const unsubscribe = authSdk.onAuthStateChanged(auth, () => {
        unsubscribe();
        resolve();
      });
    });
    return { auth, authSdk };
  })().catch(error => {
    clientPromise = null;
    throw error;
  });
  return clientPromise;
}

async function establishServerSession(user) {
  if (!user) throw new Error("A signed-in Firebase user is required.");
  if (!user.emailVerified) {
    try { await user.getIdToken(true); } catch {}
    throw new Error("Verify your email address before entering Owner Studio. Check your inbox for the Firebase verification message.");
  }
  const token = await user.getIdToken(true);
  const response = await fetch("/api/session", {
    headers: { authorization: "Bearer " + token, accept: "application/json" },
    cache: "no-store"
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) {
    throw new Error(payload?.error?.message || "Discover could not verify this account session.");
  }
  return payload.user;
}

export async function checkFirebaseAvailability() {
  await firebaseClient();
  return true;
}

export async function signInWithGoogle() {
  const { auth, authSdk } = await firebaseClient();
  const provider = new authSdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const result = await authSdk.signInWithPopup(auth, provider);
  const user = await establishServerSession(result.user);
  return user;
}

export async function signInWithEmail(email, password) {
  const { auth, authSdk } = await firebaseClient();
  const result = await authSdk.signInWithEmailAndPassword(auth, email, password);
  await result.user.reload();
  if (!result.user.emailVerified) {
    await authSdk.sendEmailVerification(result.user);
    return { verification_required: true };
  }
  return { user: await establishServerSession(result.user) };
}

export async function registerWithEmail(name, email, password) {
  const { auth, authSdk } = await firebaseClient();
  const result = await authSdk.createUserWithEmailAndPassword(auth, email, password);
  const displayName = String(name || "").trim().slice(0, 80);
  if (displayName) await authSdk.updateProfile(result.user, { displayName });
  await authSdk.sendEmailVerification(result.user);
  return { verification_required: true };
}

export async function sendPasswordReset(email) {
  const { auth, authSdk } = await firebaseClient();
  await authSdk.sendPasswordResetEmail(auth, email);
  return true;
}

export async function signOutDiscover() {
  const { auth, authSdk } = await firebaseClient();
  await authSdk.signOut(auth);
  return true;
}

export async function getDiscoverToken() {
  const { auth } = await firebaseClient();
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in to your Firebase account first.");
  if (!user.emailVerified) throw new Error("Verify your email address before continuing.");
  return user.getIdToken(true);
}
