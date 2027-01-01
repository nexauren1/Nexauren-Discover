let clientPromise = null;

function codedError(code) {
  return Object.assign(new Error(code), { code });
}

function waitForInitialAuthState(auth, authSdk, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let unsubscribe = () => {};
    let unsubscribeAfterAttach = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (unsubscribeAfterAttach) unsubscribe();
      else unsubscribeAfterAttach = true;
      callback(value);
    };
    const timer = setTimeout(() => finish(reject, codedError("auth/initialization-timeout")), timeoutMs);
    unsubscribe = authSdk.onAuthStateChanged(
      auth,
      user => finish(resolve, user),
      () => finish(reject, codedError("auth/network-request-failed"))
    );
    if (settled) unsubscribe();
  });
}

async function establishServerSession(user) {
  if (!user) throw codedError("session/user-missing");
  if (!user.emailVerified) {
    try { await user.getIdToken(true); } catch {}
    throw codedError("session/email-unverified");
  }
  const token = await user.getIdToken(true);
  const response = await fetch("/api/session", {
    headers: { authorization: "Bearer " + token, accept: "application/json" },
    cache: "no-store"
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) {
    const code = String(payload?.error?.code || "session/verification-failed");
    throw codedError(code);
  }
  return payload.user;
}

async function firebaseClient() {
  if (clientPromise) return clientPromise;
  clientPromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let response;
    try {
      response = await fetch("/api/firebase-config", {
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: controller.signal
      });
    } catch {
      throw codedError("auth/network-request-failed");
    } finally {
      clearTimeout(timer);
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.configured) {
      throw codedError("auth/config-unavailable");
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
    try {
      await authSdk.setPersistence(auth, authSdk.browserLocalPersistence);
    } catch {
      try {
        await authSdk.setPersistence(auth, authSdk.browserSessionPersistence);
      } catch {
        throw codedError("auth/web-storage-unsupported");
      }
    }

    // Start observing Firebase before resolving a redirect. Mobile browsers can
    // restore currentUser even when getRedirectResult returns an empty result.
    const authStatePromise = waitForInitialAuthState(auth, authSdk, 15000);
    const redirectResult = await authSdk.getRedirectResult(auth);
    const authStateUser = await authStatePromise;
    const resumedUser = redirectResult?.user || authStateUser || auth.currentUser || null;
    let redirectSession = null;
    if (resumedUser) {
      try { await resumedUser.reload(); } catch {}
      const activeUser = auth.currentUser || resumedUser;
      if (activeUser.emailVerified) {
        redirectSession = await establishServerSession(activeUser);
      }
    }
    return { auth, authSdk, redirectSession };
  })().catch(error => {
    clientPromise = null;
    if (error?.name === "AbortError") throw codedError("auth/network-request-failed");
    throw error;
  });
  return clientPromise;
}

export async function checkFirebaseAvailability() {
  const client = await firebaseClient();
  return {
    ready: true,
    authenticated: Boolean(client.auth.currentUser?.emailVerified),
    redirectCompleted: Boolean(client.redirectSession)
  };
}

function useGoogleRedirect() {
  const agent = String(globalThis.navigator?.userAgent || "");
  // Mobile browsers use the full-page redirect so the account selector and
  // Firebase callback run in the top-level site instead of a fragile popup.
  // This also covers embedded browsers that commonly block OAuth popups.
  return /\bandroid\b|\biphone\b|\bipad\b|\bipod\b|\bmobile\b|;\s*wv\)|\bwebview\b|\bfban\b|\bfbav\b|instagram|line\//i.test(agent);
}

export async function signInWithGoogle() {
  const { auth, authSdk } = await firebaseClient();
  const provider = new authSdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  if (useGoogleRedirect()) {
    await authSdk.signInWithRedirect(auth, provider);
    return { redirecting: true };
  }

  try {
    const result = await authSdk.signInWithPopup(auth, provider);
    return { user: await establishServerSession(result.user) };
  } catch (error) {
    if (["auth/popup-blocked", "auth/web-storage-unsupported", "auth/operation-not-supported-in-this-environment", "auth/cancelled-popup-request"].includes(error?.code)) {
      await authSdk.signInWithRedirect(auth, provider);
      return { redirecting: true };
    }
    throw error;
  }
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
  if (!user) throw codedError("session/sign-in-required");
  if (!user.emailVerified) throw codedError("session/email-unverified");
  return user.getIdToken(true);
}
