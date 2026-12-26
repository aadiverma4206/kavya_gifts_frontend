import { useEffect, useState, useMemo } from "react";
import OwnerLayout from "../../components/owner/OwnerLayout";
import useDocumentTitle from "../../hooks/useDocumentTitle";
import { getAllOrdersForOwner, updateOrderStatus } from "../../services/orderService";
import { doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../../firebase/firebase";
import { formatCurrency, formatDate } from "../../utils/formatters";
import { notify } from "../../utils/notify";
import "./OrderManagement.css";

const ORDER_WORKFLOW_STEPS = ["placed", "confirmed", "packed", "shipped", "delivered"];

const ORDER_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "placed", label: "Placed" },
  { value: "confirmed", label: "Confirmed" },
  { value: "packed", label: "Packed" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const PAYMENT_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "paid", label: "Paid" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
  { value: "cancelled", label: "Cancelled" },
];

function computeOrderCounts(orders = []) {
  const res = { all: orders.length, placed: 0, confirmed: 0, packed: 0, shipped: 0, delivered: 0, cancelled: 0 };
  orders.forEach((o) => {
    const st = (o.orderStatus || "placed").toLowerCase();
    if (st === "pending" || st === "placed") res.placed++;
    else if (res[st] !== undefined) res[st]++;
  });
  return res;
}

function matchesOrderSearch(ord, searchTerm) {
  if (!searchTerm || !searchTerm.trim()) return true;
  const term = searchTerm.toLowerCase().trim();
  const oid = (ord.orderId || "").toLowerCase();
  const cname = (ord.customerSnapshot?.name || ord.customer?.name || "").toLowerCase();
  const cphone = (ord.customerSnapshot?.mobile || ord.customer?.phone || "").toLowerCase();
  const cid = (ord.customerId || "").toLowerCase();

  return oid.includes(term) || cname.includes(term) || cphone.includes(term) || cid.includes(term);
}

function filterOrdersList(orders = [], statusFilter = "all", searchTerm = "") {
  return orders.filter((ord) => {
    if (statusFilter !== "all") {
      const ordSt = (ord.orderStatus || "placed").toLowerCase();
      if (statusFilter === "placed") {
        if (ordSt !== "pending" && ordSt !== "placed") return false;
      } else if (ordSt !== statusFilter) {
        return false;
      }
    }
    return matchesOrderSearch(ord, searchTerm);
  });
}

function extractCustomerDetails(order) {
  if (!order) return { name: "Customer", mobile: "", address: "Not specified" };
  const name = order.customerSnapshot?.name || order.customer?.name || "Customer";
  const mobile = order.customerSnapshot?.mobile || order.customer?.phone || "";
  const address = order.deliveryAddress || order.customerSnapshot?.address || order.customer?.address || "Address not provided";
  return { name, mobile, address };
}

function formatOrderItemsSummary(items = [], maxDisplay = 3) {
  if (!items || !items.length) return "No items recorded";
  const displayed = items.slice(0, maxDisplay).map(
    (i) => `${i.product_name || i.productName || "Product"} (×${i.quantity || 1})`
  );
  if (items.length > maxDisplay) {
    displayed.push(`+${items.length - maxDisplay} more`);
  }
  return displayed.join(", ");
}

const DEFAULT_ALLOWED_TRANSITIONS = {
  placed: ["confirmed", "cancelled"],
  pending: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

export default function OrderManagement() {
  useDocumentTitle("Orders Console - Owner Portal");
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  const ALLOWED_TRANSITIONS = DEFAULT_ALLOWED_TRANSITIONS;

  const WORKFLOW_STEPS = ORDER_WORKFLOW_STEPS;

  function loadOrders() {
    setLoading(true);
    getAllOrdersForOwner()
      .then((data) => setOrders(data || []))
      .catch((err) => {
        console.error("Error loading orders:", err);
        notify.error("Failed to load customer orders.");
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadOrders();
  }, []);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape" && selectedOrder) {
        setSelectedOrder(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedOrder]);

  async function handleStatusChange(docId, displayOrderId, currentStatus, nextStatus) {
    const curr = (currentStatus || "placed").toLowerCase();
    const next = nextStatus.toLowerCase();

    if (curr === next) return;

    if (curr === "delivered" || curr === "cancelled") {
      alert(`Cannot modify order ${displayOrderId} because it is already marked as "${curr}".`);
      return;
    }

    const allowed = ALLOWED_TRANSITIONS[curr] || WORKFLOW_STEPS;
    if (!allowed.includes(next)) {
      const confirmOverride = window.confirm(
        `Normal workflow from "${curr}" expects: ${allowed.join(" or ")}.\n\nDo you want to force status transition to "${next}"?`
      );
      if (!confirmOverride) return;
    }

    try {
      await updateOrderStatus(docId, { orderStatus: next });
      setOrders((prev) =>
        prev.map((o) => ((o.id || o.orderId) === docId ? { ...o, orderStatus: next } : o))
      );
      notify.success(`Order ${displayOrderId} moved to "${next}".`);
      if (selectedOrder && (selectedOrder.id || selectedOrder.orderId) === docId) {
        setSelectedOrder((prev) => ({ ...prev, orderStatus: next }));
      }
    } catch (err) {
      notify.error("Failed to update status: " + err.message);
    }
  }

  async function handlePaymentStatusChange(docId, displayOrderId, nextPaymentStatus) {
    try {
      await updateOrderStatus(docId, { paymentStatus: nextPaymentStatus });
      const targetOrder = orders.find((o) => (o.id || o.orderId) === docId);
      if (targetOrder?.paymentId) {
        await updateDoc(doc(db, "payments", targetOrder.paymentId), {
          paymentStatus: nextPaymentStatus,
          status: nextPaymentStatus,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      setOrders((prev) =>
        prev.map((o) => ((o.id || o.orderId) === docId ? { ...o, paymentStatus: nextPaymentStatus } : o))
      );
      notify.success(`Order ${displayOrderId} payment status marked as "${nextPaymentStatus}".`);
      if (selectedOrder && (selectedOrder.id || selectedOrder.orderId) === docId) {
        setSelectedOrder((prev) => ({ ...prev, paymentStatus: nextPaymentStatus }));
      }
    } catch (err) {
      notify.error("Failed to update payment status.");
    }
  }

  const counts = useMemo(() => computeOrderCounts(orders), [orders]);

  const filteredOrders = useMemo(
    () => filterOrdersList(orders, statusFilter, searchTerm),
    [orders, statusFilter, searchTerm]
  );

  return (
    <OwnerLayout
      title="Cart & Order Fulfillment Console"
      subtitle="Track customer bookings, artisan gift wrap messages, packaging, and dispatch milestones"
      actionButton={
        <button onClick={loadOrders} className="btn btn-secondary btn-sm">
          🔄 Refresh Orders
        </button>
      }
    >
      <div className="order-mgmt-container">

        <div className="order-status-tabs">
          <button
            type="button"
            className={`order-tab-btn ${statusFilter === "all" ? "active" : ""}`}
            onClick={() => setStatusFilter("all")}
          >
            All Bookings ({counts.all})
          </button>
          <button
            type="button"
            className={`order-tab-btn ${statusFilter === "placed" ? "active" : ""}`}
            onClick={() => setStatusFilter("placed")}
          >
            ⏳ Placed / New ({counts.placed})
          </button>
          <button
            type="button"
            className={`order-tab-btn ${statusFilter === "confirmed" ? "active" : ""}`}
            onClick={() => setStatusFilter("confirmed")}
          >
            ✓ Confirmed ({counts.confirmed})
          </button>
          <button
            type="button"
            className={`order-tab-btn ${statusFilter === "packed" ? "active" : ""}`}
            onClick={() => setStatusFilter("packed")}
          >
            📦 Packed ({counts.packed})
          </button>
          <button
            type="button"
            className={`order-tab-btn ${statusFilter === "shipped" ? "active" : ""}`}
            onClick={() => setStatusFilter("shipped")}
          >
            🚚 In Transit ({counts.shipped})
          </button>
          <button
            type="button"
            className={`order-tab-btn ${statusFilter === "delivered" ? "active" : ""}`}
            onClick={() => setStatusFilter("delivered")}
          >
            🎉 Delivered ({counts.delivered})
          </button>
          <button
            type="button"
            className={`order-tab-btn ${statusFilter === "cancelled" ? "active" : ""}`}
            onClick={() => setStatusFilter("cancelled")}
          >
            ✕ Cancelled ({counts.cancelled})
          </button>
        </div>

        <div className="order-filter-toolbar">
          <div className="order-search-box">
            <input
              type="text"
              placeholder="🔍 Search orders by ORD-#, recipient name, or 10-digit mobile..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <span className="muted" style={{ fontSize: "13px" }}>
            Showing {filteredOrders.length} filtered results
          </span>
        </div>

        {loading ? (
          <div className="card owner-table-card" style={{ padding: "40px", textAlign: "center" }}>
            <p className="muted">Loading order records...</p>
          </div>
        ) : (
          <div className="card owner-table-card">
            {filteredOrders.length === 0 ? (
              <p className="muted" style={{ padding: "40px 0", textAlign: "center" }}>
                No orders match your filter criteria.
              </p>
            ) : (
              <div className="owner-table-wrapper">
                <table className="owner-table" aria-label="Customer orders table">
                  <thead>
                    <tr>
                      <th>Order ID & Date</th>
                      <th>Customer & Contact</th>
                      <th>Hamper Summary</th>
                      <th>Artisan Wrap</th>
                      <th>Total</th>
                      <th>Fulfillment</th>
                      <th>Payment</th>
                      <th style={{ textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((ord) => {
                      const currSt = ord.orderStatus || "placed";
                      const { name: customerName, mobile: customerPhone } = extractCustomerDetails(ord);
                      return (
                        <tr key={ord.id || ord.orderId}>
                          <td>
                            <span className="order-id-badge">{ord.orderId}</span>
                            <span className="muted" style={{ display: "block", fontSize: "11px", marginTop: "2px" }}>
                              {formatDate(ord.createdAt || ord.orderDate)}
                            </span>
                          </td>
                          <td>
                            <div className="customer-meta-cell">
                              <span className="customer-name">{customerName}</span>
                              {customerPhone && (
                                <a
                                  href={`tel:${customerPhone}`}
                                  className="customer-contact-link"
                                  title="Call customer"
                                >
                                  📞 {customerPhone}
                                </a>
                              )}
                            </div>
                          </td>
                          <td>
                            <span style={{ fontWeight: 600 }}>{ord.items?.length || 0} items</span>
                            <span className="muted" style={{ display: "block", fontSize: "12px", maxWidth: "220px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {formatOrderItemsSummary(ord.items)}
                            </span>
                          </td>
                          <td>
                            {ord.giftWrap?.enabled || ord.giftWrappingSelected ? (
                              <div>
                                <span className="wrap-cell-badge">
                                  🎁 {ord.giftWrap?.optionName || "Artisan Wrap"}
                                </span>
                                {(ord.giftWrap?.message || ord.giftWrapMessage) && (
                                  <p className="wrap-preview-quote">
                                    "{(ord.giftWrap?.message || ord.giftWrapMessage)}"
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="muted" style={{ fontSize: "12.5px" }}>Standard</span>
                            )}
                          </td>
                          <td>
                            <strong style={{ fontSize: "14.5px", color: "var(--color-primary, #7a1f2b)" }}>
                              {formatCurrency(ord.totalAmount || ord.total || 0)}
                            </strong>
                          </td>
                          <td>
                            <select
                              value={currSt}
                              onChange={(e) => handleStatusChange(ord.id || ord.orderId, ord.orderId || ord.id, currSt, e.target.value)}
                              disabled={currSt === "delivered" || currSt === "cancelled"}
                              className="status-dropdown-select"
                              style={{
                                color: currSt === "delivered" ? "#166534" : currSt === "cancelled" ? "#991b1b" : "#b45309",
                              }}
                            >
                              {ORDER_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <select
                              value={ord.paymentStatus || "pending"}
                              onChange={(e) => handlePaymentStatusChange(ord.id || ord.orderId, ord.orderId || ord.id, e.target.value)}
                              className="status-dropdown-select"
                              style={{
                                color: ord.paymentStatus === "paid" || ord.paymentStatus === "completed" ? "#166534" : "#4b5563",
                              }}
                            >
                              {PAYMENT_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(ord)}
                              className="btn btn-secondary btn-sm"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {selectedOrder && (
          <div className="modal-backdrop" onClick={() => setSelectedOrder(null)}>
            <div className="modal-card order-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="order-modal-title" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h3 id="order-modal-title" style={{ margin: 0, color: "var(--color-primary, #7a1f2b)" }}>
                    Order {selectedOrder.orderId}
                  </h3>
                  <span className="muted" style={{ fontSize: "12px" }}>
                    Booked on {formatDate(selectedOrder.createdAt || selectedOrder.orderDate)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  style={{ background: "none", border: "none", fontSize: "20px", cursor: "pointer", color: "#6b7280" }}
                >
                  ✕
                </button>
              </div>

              {selectedOrder.orderStatus !== "cancelled" && (
                <div className="order-stepper-tracker">
                  {WORKFLOW_STEPS.map((step, idx) => {
                    const normalizedStatus = (selectedOrder.orderStatus || "placed") === "pending" ? "placed" : (selectedOrder.orderStatus || "placed");
                    const currIdx = WORKFLOW_STEPS.indexOf(normalizedStatus);
                    const isCompleted = currIdx > idx;
                    const isCurrent = currIdx === idx;
                    return (
                      <div
                        key={step}
                        className={`step-node ${isCompleted ? "completed" : ""} ${isCurrent ? "current" : ""}`}
                      >
                        <div className="step-circle">{isCompleted ? "✓" : idx + 1}</div>
                        <span className="step-label">{step}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {(() => {
                const customer = extractCustomerDetails(selectedOrder);
                return (
                  <div style={{ background: "#fdfaf6", padding: "14px 16px", borderRadius: "10px", border: "1px solid #f3ebe1", marginTop: "12px" }}>
                    <h4 style={{ margin: "0 0 8px", fontSize: "14px" }}>Customer & Delivery Destination</h4>
                    <div style={{ fontSize: "13.5px", lineHeight: "1.6" }}>
                      <div>Name: <strong>{customer.name}</strong></div>
                      {customer.mobile && <div>Mobile: <strong>{customer.mobile}</strong></div>}
                      <div>Address: {customer.address}</div>
                    </div>
                  </div>
                );
              })()}

              {(selectedOrder.giftWrap?.enabled || selectedOrder.giftWrappingSelected || selectedOrder.giftWrappingTotal > 0) && (
                <div style={{ background: "#fff8eb", padding: "14px 16px", borderRadius: "10px", border: "1px dashed #d9a441", marginTop: "12px" }}>
                  <h4 style={{ margin: "0 0 6px", fontSize: "14px", color: "#92400e" }}>
                    🎁 Artisan Gift Wrap Instructions
                  </h4>
                  <div style={{ fontSize: "13px" }}>
                    <div>Theme: <strong>{selectedOrder.giftWrap?.optionName || "Artisan Gift Wrap"}</strong></div>
                    {selectedOrder.giftWrap?.recipientName && (
                      <div>Recipient: <strong>{selectedOrder.giftWrap.recipientName}</strong></div>
                    )}
                    {(selectedOrder.giftWrap?.message || selectedOrder.giftWrapMessage) && (
                      <div style={{ marginTop: "6px", fontStyle: "italic", color: "#78350f", background: "#fef3c7", padding: "8px 12px", borderRadius: "6px" }}>
                        "{selectedOrder.giftWrap?.message || selectedOrder.giftWrapMessage}"
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="order-items-receipt">
                <h4 style={{ margin: "0 0 10px", fontSize: "14px" }}>Packed Hamper Breakdown</h4>
                {selectedOrder.items?.map((it, idx) => (
                  <div key={idx} className="receipt-item-row">
                    <span>{it.product_name || it.productName} × {it.quantity}</span>
                    <strong>{formatCurrency((it.price || 0) * (it.quantity || 1))}</strong>
                  </div>
                ))}
                <div className="receipt-item-row" style={{ marginTop: "6px", paddingTop: "8px", borderTop: "1px solid #e5e7eb" }}>
                  <span>Products Subtotal:</span>
                  <span>{formatCurrency(selectedOrder.subtotal || 0)}</span>
                </div>
                {(selectedOrder.giftWrappingTotal || 0) > 0 && (
                  <div className="receipt-item-row">
                    <span>Artisan Gift Wrapping:</span>
                    <span>{formatCurrency(selectedOrder.giftWrappingTotal || 0)}</span>
                  </div>
                )}
                <div className="receipt-item-row" style={{ fontSize: "16px", fontWeight: "700", color: "var(--color-primary, #7a1f2b)" }}>
                  <span>Total Amount:</span>
                  <span>{formatCurrency(selectedOrder.totalAmount || selectedOrder.total || 0)}</span>
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="btn btn-secondary"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn btn-secondary"
                >
                  🖨️ Print Packing Slip
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </OwnerLayout>
  );
}
