import { Navigate, useLocation, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

const SUPPORT_CONTACT_EMAIL = "care@kavyagifting.com";

const AUTH_REDIRECT_PATHS = {
  owner: "/owner/login",
  customer: "/login",
  default: "/login",
};

const DASHBOARD_ROUTES = {
  owner: "/owner/dashboard",
  storefront: "/",
};

function LoadingFallback({ message = "Verifying secure credentials..." }) {
  return (
    <div className="container section" role="status" aria-live="polite" style={{ textAlign: "center", padding: "100px 0" }}>
      <div style={DEFAULT_SPINNER_STYLE} />
      <p className="muted">{message}</p>
    </div>
  );
}

function AccessDeniedBanner({ onSwitchAccount }) {
  return (
    <div
      className="container section"
      role="alert"
      aria-labelledby="access-denied-heading"
      style={{ textAlign: "center", padding: "60px 20px", maxWidth: "600px", margin: "0 auto" }}
    >
      <div style={{ fontSize: "48px", marginBottom: "16px" }}>🔒</div>
      <h2 id="access-denied-heading">Administrative Access Denied</h2>
      <p className="muted" style={{ margin: "16px 0 24px" }}>
        This section is strictly restricted to verified Kavya Gifting store owners. Your current account does not have owner privileges.
      </p>
      <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
        <Link to="/" className="btn btn-primary">Return to Storefront</Link>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={onSwitchAccount}
        >
          Sign In with Owner Account
        </button>
      </div>
    </div>
  );
}

function AccountSuspendedBanner({ onSignOut, supportEmail = SUPPORT_CONTACT_EMAIL }) {
  return (
    <div
      className="container section"
      role="alert"
      aria-labelledby="account-suspended-heading"
      style={{ textAlign: "center", padding: "60px 20px", maxWidth: "600px", margin: "0 auto" }}
    >
      <div style={{ fontSize: "48px", marginBottom: "16px" }}>⚠️</div>
      <h2 id="account-suspended-heading">Account Temporarily Suspended</h2>
      <p className="muted" style={{ margin: "16px 0 24px" }}>
        Your customer account has been suspended by store administration. Access to checkout, profile, and orders is disabled.
      </p>
      <p style={{ fontSize: "14px", color: "var(--color-primary, #b76e79)", marginBottom: "24px" }}>
        For assistance, please contact support at <strong>{supportEmail}</strong>
      </p>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={onSignOut}
      >
        Sign Out & Return Home
      </button>
    </div>
  );
}

function resolveAuthRedirect(roleRequired) {
  if (roleRequired === "owner") return AUTH_REDIRECT_PATHS.owner;
  return AUTH_REDIRECT_PATHS.customer;
}

const DEFAULT_SPINNER_STYLE = {
  display: "inline-block",
  width: "36px",
  height: "36px",
  border: "3px solid #f3f3f3",
  borderTop: "3px solid var(--color-primary, #b76e79)",
  borderRadius: "50%",
  animation: "spin 1s linear infinite",
  marginBottom: "16px",
};

export default function ProtectedRoute({ children, roleRequired }) {
  const { currentUser, userProfile, loading, isOwner, isBlocked, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) {
    return <LoadingFallback />;
  }

  if (!currentUser) {
    const redirectPath = resolveAuthRedirect(roleRequired);
    return <Navigate to={redirectPath} state={{ from: location }} replace />;
  }

  if (roleRequired === "owner") {
    if (!isOwner) {
      return (
        <AccessDeniedBanner
          onSwitchAccount={async () => {
            await logout();
            navigate(AUTH_REDIRECT_PATHS.owner);
          }}
        />
      );
    }
    return children;
  }

  if (roleRequired === "customer") {

    if (isOwner) {
      return <Navigate to={DASHBOARD_ROUTES.owner} replace />;
    }

    if (isBlocked) {
      return (
        <AccountSuspendedBanner
          onSignOut={async () => {
            await logout();
            navigate(DASHBOARD_ROUTES.storefront);
          }}
        />
      );
    }

    return children;
  }

  return children;
}

export function OwnerRoute({ children }) {
  return <ProtectedRoute roleRequired="owner">{children}</ProtectedRoute>;
}

export function CustomerRoute({ children }) {
  return <ProtectedRoute roleRequired="customer">{children}</ProtectedRoute>;
}

export function GuestRoute({ children, fallback = "/" }) {
  const { currentUser, isOwner, loading } = useAuth();

  if (loading) {
    return <LoadingFallback message="Checking session state..." />;
  }

  if (currentUser) {
    return <Navigate to={isOwner ? DASHBOARD_ROUTES.owner : fallback} replace />;
  }

  return children;
}
