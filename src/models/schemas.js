export function createUserModel({
  customerId = "",
  uid = "",
  role = "customer",
  fullName = "",
  mobile = "",
  email = "",
  address = "",
  profileImage = "",
  status = "active",
  isBlocked = false,
  createdAt = null,
  updatedAt = null,
  lastLoginAt = null,
}) {
  return {
    customerId,
    uid,
    role,
    fullName,
    mobile,
    email,
    address,
    profileImage,
    status,
    isBlocked,
    createdAt,
    updatedAt,
    lastLoginAt,
  };
}

export function createProductModel({
  productId = "",
  productName = "",
  slug = "",
  categoryId = "",
  categoryName = "",
  description = "",
  shortDescription = "",
  price = 0,
  stockQuantity = 0,
  images = [],
  thumbnail = "",
  giftWrappingAvailable = true,
  giftWrappingPrice = 150,
  status = "active",
  featured = false,
  createdAt = null,
  updatedAt = null,
}) {
  return {
    productId,
    productName,
    slug,
    categoryId,
    categoryName,
    description,
    shortDescription,
    price: Number(price),
    stockQuantity: Number(stockQuantity),
    images: Array.isArray(images) ? images : [],
    thumbnail,
    giftWrappingAvailable: Boolean(giftWrappingAvailable),
    giftWrappingPrice: Number(giftWrappingPrice),
    status,
    featured: Boolean(featured),
    createdAt,
    updatedAt,
  };
}

export function createCategoryModel({
  categoryId = "",
  categoryName = "",
  slug = "",
  description = "",
  image = "",
  status = "active",
  sortOrder = 0,
  createdAt = null,
  updatedAt = null,
}) {
  return {
    categoryId,
    categoryName,
    slug,
    description,
    image,
    status,
    sortOrder: Number(sortOrder),
    createdAt,
    updatedAt,
  };
}

export function createCartModel({
  cartId = "",
  customerId = "",
  items = [],
  subtotal = 0,
  giftWrappingTotal = 0,
  total = 0,
  updatedAt = null,
}) {
  return {
    cartId,
    customerId,
    items: Array.isArray(items) ? items : [],
    subtotal: Number(subtotal),
    giftWrappingTotal: Number(giftWrappingTotal),
    total: Number(total),
    updatedAt,
  };
}

export function createOrderModel({
  orderId = "",
  customerId = "",
  userId = "",
  customerSnapshot = { fullName: "", email: "", mobile: "" },
  items = [],
  subtotal = 0,
  giftWrappingTotal = 0,
  totalAmount = 0,
  paymentId = "",
  paymentStatus = "pending",
  orderStatus = "placed",
  deliveryAddress = {},
  createdAt = null,
  updatedAt = null,
}) {
  return {
    orderId,
    customerId,
    userId,
    customerSnapshot,
    items: Array.isArray(items) ? items : [],
    subtotal: Number(subtotal),
    giftWrappingTotal: Number(giftWrappingTotal),
    totalAmount: Number(totalAmount),
    paymentId,
    paymentStatus,
    orderStatus,
    deliveryAddress,
    createdAt,
    updatedAt,
  };
}

export function createPaymentModel({
  paymentId = "",
  orderId = "",
  customerId = "",
  amount = 0,
  currency = "INR",
  provider = "razorpay",
  providerPaymentId = "",
  paymentStatus = "pending",
  paymentMethod = "UPI",
  createdAt = null,
  verifiedAt = null,
}) {
  return {
    paymentId,
    orderId,
    customerId,
    amount: Number(amount),
    currency,
    provider,
    providerPaymentId,
    paymentStatus,
    paymentMethod,
    createdAt,
    verifiedAt,
  };
}

export function createReviewModel({
  reviewId = "",
  productId = "",
  customerId = "",
  customerName = "",
  rating = 5,
  title = "",
  comment = "",
  status = "approved",
  createdAt = null,
  updatedAt = null,
}) {
  return {
    reviewId,
    productId,
    customerId,
    customerName,
    rating: Number(rating),
    title,
    comment,
    status,
    createdAt,
    updatedAt,
  };
}

export function createActivityModel({
  activityId = "",
  customerId = "",
  action = "",
  description = "",
  createdAt = null,
}) {
  return {
    activityId,
    customerId,
    action,
    description,
    createdAt,
  };
}

export function createOwnerSettingsModel({
  storeName = "Kavya Gifting",
  storeEmail = "care@kavyagifting.com",
  contactNumber = "+91 98765 43210",
  address = "Kavya Gifting Studio, Bengaluru, Karnataka, India",
  updatedAt = null,
}) {
  return {
    storeName,
    storeEmail,
    contactNumber,
    address,
    updatedAt,
  };
}

export function createNewsletterSubscriberModel({
  email = "",
  status = "active",
  createdAt = null,
}) {
  return {
    email,
    status,
    createdAt,
  };
}

export function createContactMessageModel({
  name = "",
  email = "",
  mobile = "",
  subject = "",
  message = "",
  status = "unread",
  createdAt = null,
}) {
  return {
    name,
    email,
    mobile,
    subject,
    message,
    status,
    createdAt,
  };
}
