const firebaseConfig = {
  apiKey: "AIzaSyCFNep2FLmCMrrtHBz_vy5NydCcool501E",
  authDomain: "real-estate-managment-sy-27174.firebaseapp.com",
  projectId: "real-estate-managment-sy-27174",
  storageBucket: "real-estate-managment-sy-27174.firebasestorage.app",
  messagingSenderId: "437120086065",
  appId: "1:437120086065:web:8b52879eacbb56b5256510",
  measurementId: "G-M4BLRMM6SP"
};

// Initialize Firebase
if (typeof firebase !== "undefined") {
  firebase.initializeApp(firebaseConfig);
  var auth = firebase.auth();
  var db = firebase.firestore();
}