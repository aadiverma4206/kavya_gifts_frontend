import { doc, getDoc, updateDoc, setDoc, serverTimestamp, runTransaction } from "firebase/firestore";
import { db } from "../src/firebase/firebase.js";
import { clearCloudCart } from "../src/services/cartService.js";
import { logUserActivity } from "../src/services/activityService.js";
import * as crypto from "crypto";

const ORDERS_COLLECTION = "orders";
const PAYMENTS_COLLECTION = "payments";

function getPaymentSecret() {
  const secret = process.env.PAYMENT_GATEWAY_SECRET;
  if (secret && secret.trim().length > 0) {
    return secret;
  }
  if (process.env.NODE_ENV !== "production") {
    return "dev_only_kavya_payment_secret_change_in_prod";
  }
  throw new Error("PAYMENT_GATEWAY_SECRET environment variable is required in production.");
}

export function generateServerPaymentSignature(data) {
  return crypto.createHmac("sha256", getPaymentSecret()).update(data).digest("hex");
}

export function verifyServerPaymentSignature(data, signature) {
  if (!signature || !data) return false;
  const expected = generateServerPaymentSignature(data);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature, "hex"));
  } catch {
    return expected === signature;
  }
}

export async function secureVerifyPayment({
  orderId,
  paymentId,
  amount,
  customerId,
  provider = "UPI",
  providerPaymentId,
  paymentMethod = "Online",
  signature = null,
}) {
  if (!orderId || !paymentId) {
    throw new Error("Missing required orderId or paymentId for verification.");
  }

  const orderRef = doc(db, ORDERS_COLLECTION, orderId);
  const paymentRef = doc(db, PAYMENTS_COLLECTION, paymentId);

  const result = await runTransaction(db, async (transaction) => {
    const orderSnap = await transaction.get(orderRef);
    if (!orderSnap.exists()) {
      throw new Error(`Order ${orderId} does not exist in store records.`);
    }

    const orderData = orderSnap.data();

    if (orderData.paymentStatus === "paid" && orderData.orderStatus === "confirmed") {
      return {
        verified: true,
        isIdempotent: true,
        orderId,
        paymentId: orderData.paymentId || paymentId,
        paymentStatus: "paid",
        orderStatus: "confirmed",
        message: "Order has already been verified and paid.",
      };
    }

    const expectedAmount = Number(orderData.totalAmount);
    const providedAmount = Number(amount);
    if (
      !Number.isFinite(expectedAmount) ||
      !Number.isFinite(providedAmount) ||
      Math.abs(expectedAmount - providedAmount) > 0.01
    ) {
      throw new Error(
        `Security Error: Payment amount (₹${providedAmount}) does not match order total (₹${expectedAmount}).`
      );
    }

    if (!signature) {
      throw new Error("Security Error: Missing cryptographic payment signature.");
    }
    const payloadString = `${orderId}|${amount}|${paymentId}`;
    const isValidSig = verifyServerPaymentSignature(payloadString, signature);
    if (!isValidSig) {
      throw new Error("Security Error: Invalid cryptographic payment signature detected.");
    }

    const paymentSnap = await transaction.get(paymentRef);
    const existingPayment = paymentSnap.exists() ? paymentSnap.data() : {};

    const now = new Date();
    transaction.set(
      paymentRef,
      {
        paymentId,
        orderId,
        customerId: customerId || orderData.customerId || null,
        amount: expectedAmount,
        provider: provider || existingPayment.provider || "UPI",
        providerPaymentId: providerPaymentId || existingPayment.providerPaymentId || `TXN_${Date.now()}`,
        paymentMethod: paymentMethod || existingPayment.paymentMethod || "Online",
        paymentStatus: "paid",
        createdAt: existingPayment.createdAt || now,
        verifiedAt: now,
        updatedAt: now,
      },
      { merge: true }
    );

    transaction.update(orderRef, {
      paymentStatus: "paid",
      orderStatus: "confirmed",
      paymentId,
      updatedAt: now,
    });

    return {
      verified: true,
      isIdempotent: false,
      orderId,
      paymentId,
      paymentStatus: "paid",
      orderStatus: "confirmed",
    };
  });

  if (result.verified) {
    const custId = customerId || (await getDoc(orderRef)).data()?.customerId;
    if (custId) {
      await clearCloudCart(custId).catch(() => {});
      await logUserActivity({
        customerId: custId,
        action: "PAYMENT_VERIFIED",
        description: `Payment ${paymentId} verified for order ${orderId} (₹${amount})`,
      }).catch(() => {});
    }
  }

  return result;
}

export async function secureRecordPaymentFailure({ orderId, paymentId, reason = "Transaction declined by issuing bank" }) {
  if (!orderId || !paymentId) return;

  const orderRef = doc(db, ORDERS_COLLECTION, orderId);
  const paymentRef = doc(db, PAYMENTS_COLLECTION, paymentId);
  const now = new Date();

  await setDoc(paymentRef, {
    paymentId,
    orderId,
    paymentStatus: "failed",
    failureReason: reason,
    updatedAt: now,
  }, { merge: true }).catch(() => {});

  await updateDoc(orderRef, {
    paymentStatus: "failed",
    updatedAt: now,
  }).catch(() => {});

  return { paymentStatus: "failed", reason };
}

export async function secureRecordPaymentCancellation({ orderId, paymentId }) {
  if (!orderId || !paymentId) return;

  const orderRef = doc(db, ORDERS_COLLECTION, orderId);
  const paymentRef = doc(db, PAYMENTS_COLLECTION, paymentId);
  const now = new Date();

  await setDoc(paymentRef, {
    paymentId,
    orderId,
    paymentStatus: "cancelled",
    updatedAt: now,
  }, { merge: true }).catch(() => {});

  await updateDoc(orderRef, {
    paymentStatus: "cancelled",
    updatedAt: now,
  }).catch(() => {});

  return { paymentStatus: "cancelled" };
}
