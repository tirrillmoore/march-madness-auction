import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCDrNE0rjm00U9Sfdj2SlKAckwMkoVVJ28",
  authDomain: "march-madness-auction-6009f.firebaseapp.com",
  projectId: "march-madness-auction-6009f",
  storageBucket: "march-madness-auction-6009f.firebasestorage.app",
  messagingSenderId: "640668130893",
  appId: "1:640668130893:web:eb88ac28a6cee0e2540604",
  measurementId: "G-RL8ZVFYFYL"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);