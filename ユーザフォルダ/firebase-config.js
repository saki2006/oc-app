// firebase-config.js

// Firebase SDK のインポート
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// Web アプリの Firebase 設定
const firebaseConfig = {
  apiKey: "AIzaSyDrb53iHupNRVVche5N_XLhsnS8dEqHjhU",
  authDomain: "oc-app-2026.firebaseapp.com",
  projectId: "oc-app-2026",
  storageBucket: "oc-app-2026.firebasestorage.app",
  messagingSenderId: "1054172287970",
  appId: "1:1054172287970:web:f92662a0e416c3c2135fbb"
};

// Firebase の初期化
const app = initializeApp(firebaseConfig);

// 他のJSファイル（auth.jsやhome.js）で使うために export
export const auth = getAuth(app);
export const db = getFirestore(app);