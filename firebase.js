// ============================================================
// firebase.js — Firebase Setup for Fun with Suga
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";

import {
  getDatabase,
  ref,
  set,
  get,
  push,
  update,
  remove,
  onValue,
  onChildAdded,
  off,
  serverTimestamp,
  onDisconnect
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

// ============================================================
// FIREBASE CONFIG
// ============================================================

const firebaseConfig = {
  apiKey: "AIzaSyDG7AQrnBL1XPQdGCK0w-w7bNt9EJDOEf4",
  authDomain: "funwithsuga.firebaseapp.com",

  // IMPORTANT: Realtime Database URL
  databaseURL: "https://funwithsuga-default-rtdb.firebaseio.com/",

  projectId: "funwithsuga",

  // Fixed storage bucket
  storageBucket: "funwithsuga.appspot.com",

  messagingSenderId: "579952538333",
  appId: "1:579952538333:web:7d6717e53f718689d8a134",
  measurementId: "G-NYJXVJ68H2"
};

// ============================================================
// INITIALIZE FIREBASE
// ============================================================

const app = initializeApp(firebaseConfig);

// Connect to Realtime Database
const db = getDatabase(app);

// ============================================================
// TEST CONNECTION
// ============================================================

console.log("🔥 Firebase Connected Successfully");

// ============================================================
// EXPORTS
// ============================================================

export {
  db,
  ref,
  set,
  get,
  push,
  update,
  remove,
  onValue,
  onChildAdded,
  off,
  serverTimestamp,
  onDisconnect
};