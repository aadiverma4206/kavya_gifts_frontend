import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase/firebase.js";

const SETTINGS_COLLECTION = "owner_settings";
const GENERAL_DOC_ID = "general";

export const DEFAULT_STORE_SETTINGS = {
  storeName: "Kavya Gifting",
  storeEmail: "care@kavyagifting.com",
  contactNumber: "+91 98765 43210",
  address: "Boutique Studio, New Delhi, India",
  deliveryEstimate: "2 - 4 Business Days",
  announcementText: "Free delivery on all luxury hampers above ₹999 — Code: KAVYALUXE",
  freeShippingThreshold: 999,
};

const DEFAULT_SETTINGS = DEFAULT_STORE_SETTINGS;

export async function getOwnerSettings() {
  try {
    const docRef = doc(db, SETTINGS_COLLECTION, GENERAL_DOC_ID);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return { id: snap.id, ...DEFAULT_SETTINGS, ...snap.data() };
    }
  } catch (error) {
    console.warn("Could not fetch owner settings, using defaults:", error);
  }
  return { id: GENERAL_DOC_ID, ...DEFAULT_SETTINGS };
}

export async function updateOwnerSettings(settings) {
  const docRef = doc(db, SETTINGS_COLLECTION, GENERAL_DOC_ID);
  const payload = {
    storeName: settings.storeName || DEFAULT_SETTINGS.storeName,
    storeEmail: settings.storeEmail || DEFAULT_SETTINGS.storeEmail,
    contactNumber: settings.contactNumber || DEFAULT_SETTINGS.contactNumber,
    address: settings.address || DEFAULT_SETTINGS.address,
    deliveryEstimate: settings.deliveryEstimate || DEFAULT_SETTINGS.deliveryEstimate,
    announcementText: settings.announcementText || DEFAULT_SETTINGS.announcementText,
    freeShippingThreshold:
      settings.freeShippingThreshold !== undefined &&
      settings.freeShippingThreshold !== "" &&
      Number.isFinite(Number(settings.freeShippingThreshold))
        ? Math.max(0, Number(settings.freeShippingThreshold))
        : DEFAULT_SETTINGS.freeShippingThreshold,
    ownerEmail: settings.ownerEmail || DEFAULT_SETTINGS.ownerEmail,
    updatedAt: serverTimestamp(),
  };

  await setDoc(docRef, payload, { merge: true });
  return { id: GENERAL_DOC_ID, ...payload };
}
