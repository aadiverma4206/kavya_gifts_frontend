import {
  recordPayment,
  createPaymentIntent,
  verifyPaymentOnServer,
  reportPaymentFailure,
  reportPaymentCancellation,
} from "../services/paymentService.js";
import { getOrderById, updateOrderStatus } from "../services/orderService.js";

export async function initiatePayment({
  orderId,
  amount,
  provider = "UPI",
  paymentMethod = "Online",
  customerId = null,
  userId = null,
}) {
  if (!orderId || !amount) {
    throw new Error("Order ID and amount are required to initiate payment.");
  }

  const paymentRecord = await recordPayment({
    orderId,
    amount,
    provider,
    paymentMethod,
    customerId,
    userId,
    paymentStatus: "pending",
  });

  const signature = await createPaymentIntent({
    orderId,
    amount,
    paymentId: paymentRecord.paymentId,
  });

  return {
    paymentId: paymentRecord.paymentId,
    orderId,
    amount,
    provider,
    paymentMethod,
    signature,
    paymentStatus: "pending",
  };
}

export async function verifyPaymentTransaction({
  orderId,
  paymentId,
  amount,
  customerId,
  provider,
  providerPaymentId,
  paymentMethod,
  signature,
}) {
  try {
    const result = await verifyPaymentOnServer({
      orderId,
      paymentId,
      amount,
      customerId,
      provider,
      providerPaymentId,
      paymentMethod,
      signature,
    });

    return {
      success: true,
      verified: true,
      isIdempotent: Boolean(result.isIdempotent),
      orderId: result.orderId || orderId,
      paymentId: result.paymentId || paymentId,
      paymentStatus: "paid",
      orderStatus: "confirmed",
    };
  } catch (error) {

    const isNetworkError =
      error.name === "TypeError" ||
      error.message?.includes("fetch") ||
      error.message?.includes("Failed to fetch") ||
      error.message?.includes("NetworkError");

    return {
      success: false,
      isNetworkError,
      error: error.message || "Payment verification failed.",
      orderId,
      paymentId,
    };
  }
}

export async function handlePaymentFailure({ orderId, paymentId, reason }) {
  let serverRecorded = true;
  try {
    await reportPaymentFailure({
      orderId,
      paymentId,
      reason: reason || "Payment declined by provider",
    });
  } catch (err) {
    serverRecorded = false;
    console.warn("Failed to report payment failure to server:", err);
  }

  return {
    serverRecorded,
    paymentStatus: "failed",
    orderStatus: "failed",
    reason: reason || "Payment was declined.",
  };
}

export async function handlePaymentCancellation({ orderId, paymentId }) {
  let serverRecorded = true;
  try {
    await reportPaymentCancellation({ orderId, paymentId });
  } catch (err) {
    serverRecorded = false;
    console.warn("Failed to report payment cancellation to server:", err);
  }

  return {
    serverRecorded,
    paymentStatus: "cancelled",
    orderStatus: "cancelled",
  };
}

export async function retryPaymentForOrder({
  orderId,
  provider = "UPI",
  paymentMethod = "Online",
  customerId = null,
  userId = null,
}) {
  const order = await getOrderById(orderId);
  if (!order) {
    throw new Error(`Cannot retry payment: Order ${orderId} does not exist.`);
  }

  if (order.paymentStatus === "paid" && order.orderStatus === "confirmed") {
    throw new Error(`Order ${orderId} is already paid and confirmed.`);
  }

  await updateOrderStatus(orderId, {
    orderStatus: "pending",
    paymentStatus: "pending",
  });

  return await initiatePayment({
    orderId,
    amount: order.totalAmount || order.total,
    provider,
    paymentMethod,
    customerId: customerId || order.customerId,
    userId: userId || order.userId,
  });
}
