import {
  collection,
  doc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase/firebase.js";

const NEWSLETTER_COLLECTION = "newsletter_subscribers";

export async function subscribeNewsletter(email) {
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Please provide a valid email address.");
  }

  const docId = cleanEmail.replace(/[^a-zA-Z0-9_-]/g, "_");
  const docRef = doc(db, NEWSLETTER_COLLECTION, docId);

  await setDoc(
    docRef,
    {
      email: cleanEmail,
      status: "active",
      subscribedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return { success: true, email: cleanEmail };
}
