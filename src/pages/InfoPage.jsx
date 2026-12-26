import { useState } from "react";
import { Link } from "react-router-dom";
import useDocumentTitle from "../hooks/useDocumentTitle.js";
import { useStoreSettings } from "../hooks/useStoreSettings.js";
import { sendContactMessage } from "../services/contactService.js";
import { notify } from "../utils/notify.js";

const PAGE_CONTENT = {
  faq: {
    title: "Frequently Asked Questions",
    subtitle: "Everything you need to know about ordering, gift wrapping, and delivery.",
    sections: [
      {
        heading: "How long does delivery take?",
        body: "Most orders are dispatched within 24–48 hours and delivered in 2–4 business days across India.",
      },
      {
        heading: "Can I add a personalized message?",
        body: "Yes. Select Artisan Gift Wrapping during checkout to include a ribboned box and handwritten note.",
      },
      {
        heading: "Do you handle corporate or bulk gifting?",
        body: "Yes, we fulfill custom bulk hampers with GST invoicing. Reach out via our Contact Concierge page.",
      },
    ],
  },
  returns: {
    title: "Return & Refund Policy",
    subtitle: "Hassle-free replacement support if your hamper arrives damaged in transit.",
    sections: [
      {
        heading: "Transit Damage Replacement",
        body: "If any item arrives damaged, share photos within 48 hours of delivery and we will arrange a replacement.",
      },
      {
        heading: "Order Cancellations",
        body: "Pending orders can be cancelled from your Order History before they are packed or dispatched.",
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    subtitle: "How Kavya Gifting protects your personal and order information.",
    sections: [
      {
        heading: "Data We Collect",
        body: "We collect only the name, phone, email, and delivery address needed to fulfill and support your orders.",
      },
      {
        heading: "Security",
        body: "Authentication and order records are secured using Firebase Authentication and role-based access rules.",
      },
    ],
  },
  terms: {
    title: "Terms of Service",
    subtitle: "Terms governing purchases made through the Kavya Gifting storefront.",
    sections: [
      {
        heading: "Orders & Pricing",
        body: "All prices are listed in INR. Promo codes and shipping thresholds are applied during checkout.",
      },
      {
        heading: "Product Availability",
        body: "Handcrafted hamper items are subject to stock availability. We will contact you if a substitute is needed.",
      },
    ],
  },
};

export default function InfoPage({ type = "faq" }) {
  const settings = useStoreSettings();
  const isContact = type === "contact";
  const content = PAGE_CONTENT[type] || PAGE_CONTENT.faq;

  useDocumentTitle(`${isContact ? "Contact Concierge" : content.title} - ${settings.storeName || "Kavya Gifting"}`);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleContactSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await sendContactMessage({ name, email, phone, message });
      setSent(true);
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
      notify.success("Your message has been sent to our concierge desk.");
    } catch (err) {
      notify.error(err.message || "Could not send message. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="section container" style={{ maxWidth: "780px", margin: "0 auto" }}>
      <div className="card" style={{ padding: "36px" }}>
        <h1 style={{ marginBottom: "8px", color: "var(--color-primary, #7a1f2b)" }}>
          {isContact ? "Contact Concierge" : content.title}
        </h1>
        <p className="muted" style={{ marginBottom: "24px" }}>
          {isContact
            ? `Reach us at ${settings.storeEmail} or ${settings.contactNumber}, or send a note below.`
            : content.subtitle}
        </p>

        {isContact ? (
          sent ? (
            <div style={{ padding: "18px", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "10px", color: "#166534" }}>
              Thank you for reaching out! Our team will respond shortly.
            </div>
          ) : (
            <form onSubmit={handleContactSubmit} className="auth-form">
              <div className="form-group">
                <label>Full Name *</label>
                <input type="text" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Email Address *</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Phone (Optional)</label>
                  <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </div>
              <div className="form-group">
                <label>Message *</label>
                <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "Sending..." : "Send Message"}
              </button>
            </form>
          )
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            {content.sections.map((sec) => (
              <div key={sec.heading}>
                <h3 style={{ marginBottom: "6px" }}>{sec.heading}</h3>
                <p className="muted" style={{ lineHeight: 1.6, margin: 0 }}>{sec.body}</p>
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop: "28px" }}>
          <Link to="/" className="btn btn-secondary btn-sm">← Back to Storefront</Link>
        </div>
      </div>
    </section>
  );
}
