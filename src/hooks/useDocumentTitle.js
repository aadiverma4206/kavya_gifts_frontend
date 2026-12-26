import { useEffect } from "react";

export function useDocumentTitle(title, retainOnUnmount = false) {
  useEffect(() => {
    const defaultTitle = "Kavya Gifts | Handcrafted Luxury Gifts & Hampers";
    if (title) {
      document.title = title.includes("Kavya") ? title : `${title} | Kavya Gifts`;
    } else {
      document.title = defaultTitle;
    }

    return () => {
      if (!retainOnUnmount) {
        document.title = defaultTitle;
      }
    };
  }, [title, retainOnUnmount]);
}

export default useDocumentTitle;
