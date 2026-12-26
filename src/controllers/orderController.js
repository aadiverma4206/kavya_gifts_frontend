import {
  createOrder,
  getOrderById,
  getOrdersByCustomer,
  findPendingOrderForCustomer,
  updateOrderDetails,
} from "../services/orderService.js";

export async function initializeCheckoutOrder({
  customer,
  items,
  subtotal,
  giftWrap,
  giftWrapFee = 0,
  shippingFee = 0,
  discountAmount = 0,
  couponCode = "",
  grandTotal,
  userId = null,
  customerId = null,
  existingOrderId = null,
}) {
  if (!items || items.length === 0) {
    throw new Error("Cannot create order with an empty cart.");
  }
  if (!customer?.name || !customer?.address || !customer?.phone) {
    throw new Error("Complete delivery details (name, address, phone) are required.");
  }

  if (existingOrderId) {
    const existing = await getOrderById(existingOrderId);
    if (existing && existing.orderStatus === "pending" && existing.paymentStatus === "pending") {

      await updateOrderDetails(existingOrderId, {
        customerSnapshot: {
          name: customer.name,
          email: customer.email || "",
          mobile: customer.phone || customer.mobile || "",
          address: customer.address,
          deliveryDate: customer.deliveryDate || "",
          notes: customer.notes || "",
        },
        deliveryAddress: customer.address,
        deliveryDate: customer.deliveryDate || "",
        notes: customer.notes || "",
        items,
        giftWrap,
        subtotal,
        giftWrappingTotal: giftWrapFee,
        shippingFee: Number(shippingFee) || 0,
        discountAmount: Number(discountAmount) || 0,
        discount: Number(discountAmount) || 0,
        couponCode: couponCode || "",
        totalAmount: grandTotal,
      });

      return {
        ...existing,
        deliveryAddress: customer.address,
        deliveryDate: customer.deliveryDate || "",
        notes: customer.notes || "",
        items,
        giftWrap,
        subtotal,
        giftWrappingTotal: giftWrapFee,
        shippingFee: Number(shippingFee) || 0,
        discountAmount: Number(discountAmount) || 0,
        discount: Number(discountAmount) || 0,
        couponCode: couponCode || "",
        totalAmount: grandTotal,
        isReused: true,
      };
    }
  }

  if (customerId || userId) {
    const activePending = await findPendingOrderForCustomer(customerId || userId);
    if (activePending) {

      await updateOrderDetails(activePending.orderId, {
        customerSnapshot: {
          name: customer.name,
          email: customer.email || "",
          mobile: customer.phone || customer.mobile || "",
          address: customer.address,
          deliveryDate: customer.deliveryDate || "",
          notes: customer.notes || "",
        },
        deliveryAddress: customer.address,
        deliveryDate: customer.deliveryDate || "",
        notes: customer.notes || "",
        items,
        giftWrap,
        subtotal,
        giftWrappingTotal: giftWrapFee,
        shippingFee: Number(shippingFee) || 0,
        discountAmount: Number(discountAmount) || 0,
        discount: Number(discountAmount) || 0,
        couponCode: couponCode || "",
        totalAmount: grandTotal,
      });

      return {
        ...activePending,
        customerSnapshot: {
          name: customer.name,
          email: customer.email || "",
          mobile: customer.phone || customer.mobile || "",
          address: customer.address,
          deliveryDate: customer.deliveryDate || "",
          notes: customer.notes || "",
        },
        deliveryAddress: customer.address,
        deliveryDate: customer.deliveryDate || "",
        notes: customer.notes || "",
        items,
        giftWrap,
        subtotal,
        giftWrappingTotal: giftWrapFee,
        shippingFee: Number(shippingFee) || 0,
        discountAmount: Number(discountAmount) || 0,
        discount: Number(discountAmount) || 0,
        couponCode: couponCode || "",
        totalAmount: grandTotal,
        isReused: true,
      };
    }
  }

  const newOrder = await createOrder({
    customer: {
      name: customer.name,
      email: customer.email || "",
      mobile: customer.phone || customer.mobile || "",
      address: customer.address,
    },
    deliveryDate: customer.deliveryDate || "",
    notes: customer.notes || "",
    items,
    subtotal,
    giftWrap,
    giftWrappingTotal: giftWrapFee,
    shippingFee: Number(shippingFee) || 0,
    discountAmount: Number(discountAmount) || 0,
    couponCode: couponCode || "",
    totalAmount: grandTotal,
    userId,
    customerId,
    paymentStatus: "pending",
    orderStatus: "pending",
    paymentMethod: "Online",
  });

  return {
    ...newOrder,
    isReused: false,
  };
}

export async function getOrderConfirmationDetails(orderId) {
  if (!orderId) throw new Error("Order ID is required.");
  const order = await getOrderById(orderId);
  if (!order) throw new Error(`Order ${orderId} not found.`);
  return order;
}

export async function loadCustomerOrderHistory(customerIdOrUid) {
  if (!customerIdOrUid) return [];
  return await getOrdersByCustomer(customerIdOrUid);
}
