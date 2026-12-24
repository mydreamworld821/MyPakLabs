import { initializeApp } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from "firebase/analytics";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User as FirebaseUser,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getMessaging, getToken, onMessage, Messaging } from "firebase/messaging";

const firebaseConfig = {
  apiKey: "AIzaSyBzbEiCWMb9HEwr384CssUNH86LLacEQF4",
  authDomain: "mypaklabs-4e035.firebaseapp.com",
  databaseURL: "https://mypaklabs-4e035-default-rtdb.firebaseio.com",
  projectId: "mypaklabs-4e035",
  storageBucket: "mypaklabs-4e035.firebasestorage.app",
  messagingSenderId: "998248899215",
  appId: "1:998248899215:web:3692baf8727d6eefa406fa",
  measurementId: "G-TTZ1LV03N6",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, "default");
const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

let analytics: Analytics | null = null;
if (typeof window !== "undefined") {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported) analytics = getAnalytics(app);
    })
    .catch(() => {
      analytics = null;
    });
}

export const signInWithFirebaseGoogle = () => signInWithPopup(auth, googleProvider);
export const signOutFirebase = () => signOut(auth);
export const onFirebaseAuthStateChanged = (cb: (user: FirebaseUser | null) => void) =>
  onAuthStateChanged(auth, cb);

// Initialize Firebase Cloud Messaging
let messaging: Messaging | null = null;

// Check if messaging is supported
export const isMessagingSupported = () => {
  return 'serviceWorker' in navigator && 'PushManager' in window;
};

export const getFirebaseMessaging = () => {
  if (!messaging && isMessagingSupported()) {
    try {
      messaging = getMessaging(app);
    } catch (error) {
      console.error("Failed to initialize Firebase Messaging:", error);
    }
  }
  return messaging;
};

/** Browsers refuse the notification prompt inside an embedded preview; it needs the app in its own tab. */
export const isEmbeddedPreview = () => {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
};

// Get FCM token for push notifications
export const getFCMToken = async (): Promise<string | null> => {
  const fcmMessaging = getFirebaseMessaging();
  if (!fcmMessaging || !("Notification" in window) || isEmbeddedPreview()) {
    console.log("Push notifications are not available here");
    return null;
  }

  try {
    const permission =
      Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission !== "granted") {
      console.log("Notification permission denied");
      return null;
    }

    const registration = await navigator.serviceWorker.ready;
    // The web push key from the messaging connection when it includes web push;
    // without one Firebase falls back to the project's default key.
    const vapidKey: string | undefined =
      import.meta.env["VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY"] ||
      import.meta.env["VITE_FIREBASE_VAPID_KEY"] ||
      undefined;

    return await getToken(fcmMessaging, {
      ...(vapidKey ? { vapidKey } : {}),
      serviceWorkerRegistration: registration,
    });
  } catch (error) {
    console.error("Error getting FCM token:", error);
    return null;
  }
};

// Listen for foreground messages
export const onForegroundMessage = (callback: (payload: any) => void) => {
  const fcmMessaging = getFirebaseMessaging();
  if (!fcmMessaging) return () => {};

  return onMessage(fcmMessaging, (payload) => {
    console.log("Foreground message received:", payload);
    callback(payload);
  });
};

export { app, analytics, auth, db, storage, googleProvider };
