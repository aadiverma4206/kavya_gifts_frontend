import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase/firebase.js";
import { getNextBusinessId } from "./sequenceService.js";
import { logUserActivity } from "./activityService.js";

const ORDERS_COLLECTION = "orders";

function mapOrderDoc(docSnap) {
  const data = docSnap.data();
  const orderId = data.orderId || docSnap.id;
  const totalAmount = typeof data.totalAmount === "number" ? data.totalAmount : Number(data.total) || 0;
  const subtotal = typeof data.subtotal === "number" ? data.subtotal : 0;
  const giftWrappingTotal =
    typeof data.giftWrappingTotal === "number"
      ? data.giftWrappingTotal
      : typeof data.giftWrapFee === "number"
      ? data.giftWrapFee
      : 0;

  const customerSnapshot = data.customerSnapshot || {
    name: data.customer?.name || "",
    email: data.customer?.email || "",
    mobile: data.customer?.phone || data.customer?.mobile || "",
    address: data.customer?.address || data.deliveryAddress || "",
  };

  return {
    id: docSnap.id,
    orderId,
    customerId: data.customerId || null,
    customerSnapshot,
    items: data.items || [],
    subtotal,
    giftWrappingTotal,
    totalAmount,
    paymentId: data.paymentId || null,
    paymentStatus: data.paymentStatus || "pending",
    orderStatus: data.orderStatus || "placed",
    deliveryAddress: data.deliveryAddress || customerSnapshot.address || "",
    giftWrap: data.giftWrap || null,
    paymentMethod: data.paymentMethod || "Online",
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null,

    total: totalAmount,
    giftWrapFee: giftWrappingTotal,
    customer: customerSnapshot,
    userId: data.userId || null,
  };
}

export async function createOrder({
  customer,
  customerSnapshot: inputCustomerSnapshot,
  deliveryAddress = "",
  deliveryDate = "",
  notes = "",
  items,
  subtotal,
  giftWrap = null,
  giftWrappingTotal = 0,
  giftWrapFee = 0,
  shippingFee = 0,
  discountAmount = 0,
  couponCode = "",
  total,
  totalAmount,
  userId = null,
  customerId = null,
  paymentId = null,
  paymentStatus = "pending",
  orderStatus = "pending",
  paymentMethod = "Online",
}) {
  const cust = customer || inputCustomerSnapshot;
  if (!cust || !items || !Array.isArray(items) || items.length === 0) {
    throw new Error("Invalid order data: customer and items are required.");
  }

  const orderId = await getNextBusinessId("ORD");

  const finalGiftWrapTotal = Number(giftWrappingTotal || giftWrapFee) || 0;
  const finalSubtotal = Number(subtotal) || 0;
  const finalTotalAmount = Number(totalAmount || total) || (finalSubtotal + finalGiftWrapTotal);

  const customerSnapshot = {
    name: cust.name || "",
    email: cust.email || "",
    mobile: cust.mobile || cust.phone || "",
    address: cust.address || deliveryAddress || "",
  };

  const sanitizedItems = items.map((item) => {
    const price = Number(item.price) || 0;
    const quantity = Number(item.quantity) || 1;
    const giftWrappingSelected = Boolean(item.giftWrappingSelected);
    const giftWrappingPrice = Number(item.giftWrappingPrice) || 0;
    const itemSubtotal = price * quantity;
    const itemTotal = itemSubtotal + (giftWrappingSelected ? giftWrappingPrice * quantity : 0);
    const img = item.image || item.image_url || item.thumbnail || "";

    return {
      productId: item.productId || item.product_id || item.id,
      productName: item.productName || item.product_name || "Gift Hamper",
      price,
      quantity,
      image: img,
      giftWrappingSelected,
      giftWrappingPrice,
      itemSubtotal,
      total: itemTotal,

      thumbnail: img,
      image_url: img,
      product_id: item.productId || item.product_id || item.id,
      product_name: item.productName || item.product_name || "Gift Hamper",
      subtotal: itemSubtotal,
    };
  });

  const orderData = {
    orderId,
    customerId: customerId || null,
    userId: userId || null,
    customerSnapshot,
    items: sanitizedItems,
    subtotal: finalSubtotal,
    giftWrappingTotal: finalGiftWrapTotal,
    shippingFee: Number(shippingFee) || 0,
    discountAmount: Number(discountAmount) || 0,
    discount: Number(discountAmount) || 0,
    couponCode: couponCode || "",
    totalAmount: finalTotalAmount,
    paymentId: paymentId || null,
    paymentStatus: paymentStatus || "pending",
    orderStatus: orderStatus || "pending",
    deliveryAddress: customerSnapshot.address,
    deliveryDate: deliveryDate || "",
    notes: notes || "",
    giftWrap: giftWrap
      ? {
          enabled: Boolean(giftWrap.enabled),
          optionId: giftWrap.optionId || "none",
          optionName: giftWrap.optionName || "Gift Wrap",
          message: giftWrap.message || "",
          recipientName: giftWrap.recipientName || "",
          fee: finalGiftWrapTotal,
        }
      : null,
    paymentMethod,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const docRef = doc(db, ORDERS_COLLECTION, orderId);
  await setDoc(docRef, orderData);

  if (customerId) {
    await logUserActivity({
      customerId,
      action: "ORDER_CREATED",
      description: `Order ${orderId} created for ₹${finalTotalAmount} (Status: pending)`,
    });
  }

  return {
    id: orderId,
    ...orderData,
    total: finalTotalAmount,
    giftWrapFee: finalGiftWrapTotal,
    customer: customerSnapshot,
  };
}

export async function getOrdersByCustomer(customerIdOrUid) {
  if (!customerIdOrUid) return [];
  try {
    const qCust = query(
      collection(db, ORDERS_COLLECTION),
      where("customerId", "==", customerIdOrUid)
    );
    const qUser = query(
      collection(db, ORDERS_COLLECTION),
      where("userId", "==", customerIdOrUid)
    );

    const [snapCust, snapUser] = await Promise.all([getDocs(qCust), getDocs(qUser)]);
    const mergedMap = new Map();
    [...snapCust.docs, ...snapUser.docs].forEach((d) => {
      if (!mergedMap.has(d.id)) {
        mergedMap.set(d.id, mapOrderDoc(d));
      }
    });

    return Array.from(mergedMap.values()).sort((a, b) => {
      const aTime = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const bTime = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return bTime - aTime;
    });
  } catch (error) {
    console.error("Error fetching customer orders:", error);
    return [];
  }
}

export async function getOrderById(orderId) {
  if (!orderId) return null;
  const docRef = doc(db, ORDERS_COLLECTION, orderId);
  const snap = await getDoc(docRef);
  if (snap.exists()) {
    return mapOrderDoc(snap);
  }
  return null;
}

export async function getAllOrdersForOwner() {
  const snapshot = await getDocs(collection(db, ORDERS_COLLECTION));
  const orders = snapshot.docs
    .filter((d) => d.id !== "_schema" && !d.data()?._isSchema)
    .map(mapOrderDoc);
  return orders.sort((a, b) => {
    const aTime = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
    const bTime = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
    return bTime - aTime;
  });
}

export async function findPendingOrderForCustomer(customerIdOrUid) {
  if (!customerIdOrUid) return null;
  try {
    const qCust = query(
      collection(db, ORDERS_COLLECTION),
      where("customerId", "==", customerIdOrUid),
      where("orderStatus", "==", "pending")
    );
    const qUser = query(
      collection(db, ORDERS_COLLECTION),
      where("userId", "==", customerIdOrUid),
      where("orderStatus", "==", "pending")
    );
    const [snapCust, snapUser] = await Promise.all([getDocs(qCust), getDocs(qUser)]);
    const mergedMap = new Map();
    [...snapCust.docs, ...snapUser.docs].forEach((d) => {
      if (!mergedMap.has(d.id)) mergedMap.set(d.id, mapOrderDoc(d));
    });

    const thirtyMinsAgo = Date.now() - 30 * 60 * 1000;
    const recentOrders = Array.from(mergedMap.values())
      .filter((ord) => {
        const ts = ord.createdAt;
        const ms = ts?.toMillis ? ts.toMillis() : typeof ts?.seconds === "number" ? ts.seconds * 1000 : new Date(ts || 0).getTime();
        return Number.isFinite(ms) && ms >= thirtyMinsAgo;
      })
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const bTime = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return bTime - aTime;
      });

    return recentOrders[0] || null;
  } catch (error) {
    console.warn("Could not check pending order:", error);
    return null;
  }
}

export async function updateOrderDetails(orderId, updates) {
  const docRef = doc(db, ORDERS_COLLECTION, orderId);
  const patch = {
    ...updates,
    updatedAt: serverTimestamp(),
  };
  await updateDoc(docRef, patch);
  return { orderId, ...patch };
}

export async function updateOrderStatus(orderId, { orderStatus, paymentStatus, paymentId }) {
  const docRef = doc(db, ORDERS_COLLECTION, orderId);
  const updates = { updatedAt: serverTimestamp() };
  if (orderStatus) updates.orderStatus = orderStatus;
  if (paymentStatus) updates.paymentStatus = paymentStatus;
  if (paymentId) updates.paymentId = paymentId;

  await updateDoc(docRef, updates);
  return { orderId, ...updates };
}
