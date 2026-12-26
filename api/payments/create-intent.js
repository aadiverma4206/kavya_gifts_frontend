import { generateServerPaymentSignature } from "../../server/securePaymentService.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ success: false, error: "Method not allowed" });
  }
  try {
    const { orderId, amount, paymentId } = req.body || {};
    if (!orderId || !amount || !paymentId) {
      return res.status(400).json({ success: false, error: "orderId, amount, and paymentId are required." });
    }
    const signature = generateServerPaymentSignature(`${orderId}|${amount}|${paymentId}`);
    return res.status(200).json({ success: true, signature });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
}
