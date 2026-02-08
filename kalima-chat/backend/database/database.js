// ============================================
// FIREBASE CONFIGURATION
// ============================================

const firebaseConfig = {
  apiKey: "AIzaSyDxZGqsKdvjbrg2lG8e74QbC0rH4rfNZEQ",
  authDomain: "kalima-db.firebaseapp.com",
  projectId: "kalima-db",
  storageBucket: "kalima-db.firebasestorage.app",
  messagingSenderId: "223734651697",
  appId: "1:223734651697:web:3729db59880f3fcc986e10",
  measurementId: "G-3F2PRF6MTB"
};
// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();
