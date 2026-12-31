import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getMessaging, register, onRegistered, onMessage, isSupported
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging.js";
import {
  getAuth, setPersistence, browserLocalPersistence, indexedDBLocalPersistence,
  onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, signOut, sendEmailVerification,
  sendPasswordResetEmail, updateProfile, reload
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

export const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.messagingSenderId && firebaseConfig.appId);
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const messagingVapidKey = String(firebaseConfig.messagingVapidKey || "");

export {
  setPersistence, browserLocalPersistence, indexedDBLocalPersistence,
  onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, signOut, sendEmailVerification,
  sendPasswordResetEmail, updateProfile, reload,
  getMessaging, register, onRegistered, onMessage, isSupported
};
