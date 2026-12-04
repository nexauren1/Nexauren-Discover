import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup,
  signOut, sendEmailVerification, sendPasswordResetEmail, updateProfile,
  getIdTokenResult, reload
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getFirestore, collection, query, where, orderBy, limit, getDocs,
  startAfter, doc, getDoc, setDoc, deleteDoc, updateDoc, serverTimestamp,
  runTransaction, writeBatch
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

export const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.messagingSenderId && firebaseConfig.appId);
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export {
  onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, signOut, sendEmailVerification,
  sendPasswordResetEmail, updateProfile, getIdTokenResult, reload,
  collection, query, where, orderBy, limit, getDocs, startAfter,
  doc, getDoc, setDoc, deleteDoc, updateDoc, serverTimestamp,
  runTransaction, writeBatch
};
