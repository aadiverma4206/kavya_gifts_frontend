import { createContext, useContext, useEffect, useState, useRef } from "react";
import { useAuth } from "./AuthContext.jsx";
import {
  calculateCartSummary,
  addOrMergeCartItem,
  updateCartItemQuantity,
  toggleCartItemGiftWrap,
  removeCartItem,
} from "../controllers/cartController.js";
import {
  getCloudCart,
  saveCloudCart,
  clearCloudCart,
  mergeGuestCartWithCloudCart,
} from "../services/cartService.js";

const CART_STORAGE_KEY = "kavya_cart";

export const GIFT_WRAP_OPTIONS = [
  { id: "standard", name: "Standard Packaging", price: 0, description: "Minimalistic elegant kraft box with craft tag" },
  { id: "artisan", name: "Artisan Gift Wrapping", price: 120, description: "Bespoke textured wrapping with satin ribbon & handwritten note" },
  { id: "velvet", name: "Royal Velvet Ribbon & Box", price: 150, description: "Deep maroon velvet box adorned with festive golden lace" },
];

const CartContext = createContext(null);

function loadLocalCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const { currentUser, userProfile } = useAuth();
  const [items, setItems] = useState(loadLocalCart);
  const [isInitialized, setIsInitialized] = useState(false);
  const [customGiftWrap, setCustomGiftWrap] = useState(() => {
    try {
      const raw = localStorage.getItem("kavya_gift_wrap");
      return raw ? JSON.parse(raw) : { enabled: false, optionId: "none", optionName: "", price: 0, recipientName: "", message: "" };
    } catch {
      return { enabled: false, optionId: "none", optionName: "", price: 0, recipientName: "", message: "" };
    }
  });
  const [appliedPromo, setAppliedPromo] = useState(() => {
    try {
      const raw = sessionStorage.getItem("kavya_applied_promo");
      return raw ? JSON.parse(raw) : { code: "", discountRate: 0 };
    } catch {
      return { code: "", discountRate: 0 };
    }
  });
  const previousCustomerIdRef = useRef(null);

  const activeCustomerId = userProfile
    ? (userProfile.customerId || (currentUser?.uid ? `CUS-${currentUser.uid}` : null))
    : null;

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (err) {
      console.warn("Unable to save cart to localStorage:", err);
    }
  }, [items]);

  useEffect(() => {
    const prevCustId = previousCustomerIdRef.current;
    previousCustomerIdRef.current = activeCustomerId;

    async function handleAuthChange() {
      if (activeCustomerId) {

        const localItems = loadLocalCart();

        if (localItems.length > 0) {

          try {
            const mergedCart = await mergeGuestCartWithCloudCart(activeCustomerId, localItems);
            if (mergedCart && Array.isArray(mergedCart.items)) {
              setItems(mergedCart.items);
            }
          } catch (err) {
            console.warn("Error migrating guest cart to cloud:", err);
          }
        } else {

          try {
            const cloudCart = await getCloudCart(activeCustomerId);
            if (cloudCart && Array.isArray(cloudCart.items)) {
              setItems(cloudCart.items);
            }
          } catch (err) {
            console.warn("Error fetching customer cloud cart:", err);
          }
        }
      } else if (prevCustId && !activeCustomerId) {

        setItems([]);
        try {
          localStorage.removeItem(CART_STORAGE_KEY);
        } catch {}
      }
      setIsInitialized(true);
    }

    handleAuthChange();
  }, [activeCustomerId]);

  function syncToCloud(updatedItems) {
    if (activeCustomerId) {
      const summary = calculateCartSummary(updatedItems);
      saveCloudCart(activeCustomerId, {
        items: updatedItems,
        productSubtotal: summary.productSubtotal,
        giftWrappingTotal: summary.giftWrappingTotal,
        grandTotal: summary.grandTotal,
        totalItems: summary.totalItems,
      }).catch((e) => console.warn("Cloud cart auto-save warning:", e));
    }
  }

  function updateGiftWrap(nextWrap) {
    setCustomGiftWrap((prev) => {
      const merged = typeof nextWrap === "function" ? nextWrap(prev) : { ...prev, ...nextWrap };
      try {
        localStorage.setItem("kavya_gift_wrap", JSON.stringify(merged));
      } catch {}
      return merged;
    });
  }

  function updateAppliedPromo(code, discountRate) {
    const next = { code: code || "", discountRate: Number(discountRate) || 0 };
    setAppliedPromo(next);
    try {
      if (next.code) {
        sessionStorage.setItem("kavya_applied_promo", JSON.stringify(next));
      } else {
        sessionStorage.removeItem("kavya_applied_promo");
      }
    } catch {}
  }

  function addToCart(product, quantity = 1, giftWrappingSelected = false) {
    const wrapSelected = typeof giftWrappingSelected === "object" && giftWrappingSelected !== null
      ? Boolean(giftWrappingSelected.enabled)
      : Boolean(giftWrappingSelected);

    let result;
    setItems((prevItems) => {
      result = addOrMergeCartItem(prevItems, product, quantity, wrapSelected);
      syncToCloud(result.items);
      return result.items;
    });
    return result;
  }

  function updateQuantity(productId, arg2, arg3) {
    setItems((prevItems) => {
      let wrapSelected;
      let nextQty;

      if (arg3 !== undefined) {
        wrapSelected = Boolean(arg2);
        nextQty = arg3;
      } else {
        nextQty = arg2;
        const match = prevItems.find((it) => (it.productId || it.product_id) === productId);
        wrapSelected = match ? Boolean(match.giftWrappingSelected) : false;
      }

      const updated = updateCartItemQuantity(prevItems, productId, wrapSelected, nextQty);
      syncToCloud(updated);
      return updated;
    });
  }

  function toggleGiftWrapping(productId, currentGiftWrapSelected, nextGiftWrapSelected, productCatalogInfo = null) {
    setItems((prevItems) => {
      const updated = toggleCartItemGiftWrap(
        prevItems,
        productId,
        currentGiftWrapSelected,
        nextGiftWrapSelected,
        productCatalogInfo
      );
      syncToCloud(updated);
      return updated;
    });
  }

  function removeFromCart(productId, giftWrappingSelected) {
    setItems((prevItems) => {
      const updated = giftWrappingSelected !== undefined
        ? removeCartItem(prevItems, productId, giftWrappingSelected)
        : prevItems.filter((it) => (it.productId || it.product_id) !== productId);
      syncToCloud(updated);
      return updated;
    });
  }

  function clearCart(explicitCustomerId = null) {
    setItems([]);
    updateGiftWrap({ enabled: false, optionId: "none", optionName: "", price: 0, recipientName: "", message: "" });
    updateAppliedPromo("", 0);
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
    } catch {}

    const custId = explicitCustomerId || activeCustomerId;
    if (custId) {
      clearCloudCart(custId).catch(() => {});
    }
  }

  const totals = calculateCartSummary(items);
  const customWrapPrice = customGiftWrap?.enabled ? Math.max(0, Number(customGiftWrap.price) || 0) : 0;
  const effectiveGiftWrapTotal = totals.giftWrappingTotal + (totals.giftWrappingTotal === 0 ? customWrapPrice : 0);
  const discountAmount = Math.round((totals.productSubtotal || 0) * (appliedPromo?.discountRate || 0));
  const effectiveGrandTotal = Math.max(0, totals.productSubtotal + effectiveGiftWrapTotal - discountAmount);

  const legacyGiftWrap = {
    ...customGiftWrap,
    enabled: Boolean(customGiftWrap?.enabled || effectiveGiftWrapTotal > 0),
    optionId: customGiftWrap?.optionId && customGiftWrap.optionId !== "none"
      ? customGiftWrap.optionId
      : effectiveGiftWrapTotal > 0 ? "artisan" : "none",
    price: effectiveGiftWrapTotal,
  };

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        updateQuantity,
        toggleGiftWrapping,
        removeFromCart,
        clearCart,

        productSubtotal: totals.productSubtotal,
        subtotal: totals.productSubtotal,
        itemsSubtotal: totals.productSubtotal,
        giftWrappingTotal: effectiveGiftWrapTotal,
        giftWrapFee: effectiveGiftWrapTotal,
        grandTotal: effectiveGrandTotal,
        totalItems: totals.totalItems,

        appliedPromo,
        updateAppliedPromo,
        discountAmount,
        giftWrap: legacyGiftWrap,
        updateGiftWrap,
        GIFT_WRAP_OPTIONS,
        isInitialized,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
