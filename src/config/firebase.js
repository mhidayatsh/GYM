// Firebase Client Configuration
// Supports both live Firebase projects and built-in Local Mock Mode for testing without setup

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyMockDemoKeyForGymTesting12345",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "fitpulse-gym-saas.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "fitpulse-gym-saas",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "fitpulse-gym-saas.appspot.com",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "1029384756",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:1029384756:web:abcdef123456"
};

export const isLiveFirebaseConfigured = () => {
  return Boolean(
    import.meta.env.VITE_FIREBASE_API_KEY && 
    import.meta.env.VITE_FIREBASE_PROJECT_ID
  );
};
