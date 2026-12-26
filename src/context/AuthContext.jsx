import { createContext, useContext, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "../firebase/firebase";
import { doc, onSnapshot } from "firebase/firestore";
import {
  executeCustomerRegistration,
  executeCustomerLogin,
  executeOwnerLogin,
  executePasswordReset,
} from "../controllers/authController";
import { logoutUser, getUserProfile } from "../services/authService";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const getStoredCustomerSession = () => {
    try {
      if (typeof localStorage !== "undefined") {
        const saved = localStorage.getItem("kavya_customer_session");
        return saved ? JSON.parse(saved) : null;
      }
    } catch (e) {
      console.warn("Could not parse saved customer session:", e);
    }
    return null;
  };

  const getStoredAdminSession = () => {
    try {
      if (typeof localStorage !== "undefined") {
        const saved = localStorage.getItem("kavya_admin_session");
        return saved ? JSON.parse(saved) : null;
      }
    } catch (e) {
      console.warn("Could not parse saved admin session:", e);
    }
    return null;
  };

  useEffect(() => {
    const adminSession = getStoredAdminSession();
    const customerSession = getStoredCustomerSession();

    // Cached localStorage sessions are used only as non-authoritative hints;
    // Firebase Auth + Firestore listener below remain the source of truth.
    if (customerSession && customerSession.customerId && customerSession.role !== "owner") {
      setUserProfile((prev) => prev || customerSession);
    }
    if (adminSession && adminSession.role === "owner") {
      // Do not elevate privileges from localStorage without an active Firebase Auth user.
      if (typeof localStorage !== "undefined" && !auth.currentUser) {
        console.warn("Ignoring unverified cached admin session until Firebase Auth confirms identity.");
      }
    }
  }, []);

  useEffect(() => {
    let unsubscribeProfile = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }
      if (user) {
        setCurrentUser(user);

        const userDocRef = doc(db, "users", user.uid);
        unsubscribeProfile = onSnapshot(
          userDocRef,
          (docSnap) => {
            if (docSnap.exists()) {
              const { passwordHash: _ph, ...data } = docSnap.data();

              if ((data.isBlocked === true || data.status === "blocked") && data.role === "customer") {
                if (typeof localStorage !== "undefined") {
                  localStorage.removeItem("kavya_customer_session");
                }
                logoutUser().catch(() => {});
                setCurrentUser(null);
                setUserProfile(data);
                setLoading(false);
                return;
              }

              setUserProfile(data);
              if (typeof localStorage !== "undefined" && data.role === "customer") {
                localStorage.setItem("kavya_customer_session", JSON.stringify(data));
              }
            } else {
              setUserProfile((prev) => prev || {
                uid: user.uid,
                email: user.email,
                role: "customer",
                status: "active",
                isBlocked: false,
              });
            }
            setLoading(false);
          },
          (err) => {
            console.warn("Real-time profile listener error:", err);
            getUserProfile(user.uid).then((prof) => {
              if (prof) setUserProfile(prof);
              setLoading(false);
            });
          }
        );
      } else {
        if (unsubscribeProfile) {
          unsubscribeProfile();
          unsubscribeProfile = null;
        }

        if (typeof localStorage !== "undefined") {
          localStorage.removeItem("kavya_admin_session");
        }
        const customerSession = getStoredCustomerSession();

        if (customerSession && customerSession.customerId && customerSession.role !== "owner") {
          setCurrentUser(null);
          setUserProfile(null);
          localStorage.removeItem("kavya_customer_session");
        } else {
          setCurrentUser(null);
          setUserProfile(null);
        }
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  const isBlocked = Boolean(userProfile?.isBlocked || userProfile?.status === "blocked");
  const isOwner = !isBlocked && userProfile?.role === "owner";
  const isCustomer = !isBlocked && Boolean(currentUser) && (userProfile?.role === "customer" || !isOwner);

  const handleRegister = async (step1Data, step2Data) => {
    const res = await executeCustomerRegistration(step1Data, step2Data);
    if (res?.user && res?.profile) {
      setCurrentUser(res.user);
      setUserProfile(res.profile);
    }
    return res;
  };

  const handleCustomerLogin = async (identifier, password) => {
    const res = await executeCustomerLogin(identifier, password);
    if (res?.user && res?.profile) {
      setCurrentUser(res.user);
      setUserProfile(res.profile);
    }
    return res;
  };

  const handleOwnerLogin = async (email, password) => {
    const res = await executeOwnerLogin(email, password);
    setCurrentUser(res.user);
    setUserProfile(res.profile);
    return res;
  };

  const handleLogout = async () => {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem("kavya_admin_session");
      localStorage.removeItem("kavya_customer_session");
    }
    await logoutUser();
    setCurrentUser(null);
    setUserProfile(null);
  };

  const handlePasswordReset = async (email) => {
    return await executePasswordReset(email);
  };

  const value = {
    currentUser,
    userProfile,
    loading,
    isOwner,
    isCustomer,
    isBlocked,

    register: handleRegister,
    loginCustomer: handleCustomerLogin,
    loginOwner: handleOwnerLogin,

    login: async (identifier, password) => {
      return await handleCustomerLogin(identifier, password);
    },
    logout: handleLogout,
    resetPassword: handlePasswordReset,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
