import {
  registerCustomer,
  loginUser,
  logoutUser,
  resetCustomerPassword,
  getUserProfile,
  loginOwnerAccount,
} from "../services/authService.js";
import { validateCaptcha } from "../utils/captcha.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MOBILE_REGEX = /^[6-9]\d{9}$/;

export function validateRegistrationStep1(data) {
  const { fullName = "", mobile = "", email = "", address = "" } = data;

  if (!fullName.trim() || fullName.trim().length < 2) {
    return { isValid: false, error: "Please enter your Full Name (minimum 2 characters)." };
  }

  let cleanMobile = mobile.replace(/\D/g, "");
  if (cleanMobile.length === 11 && cleanMobile.startsWith("0")) {
    cleanMobile = cleanMobile.slice(1);
  }
  if (cleanMobile.length === 12 && cleanMobile.startsWith("91")) {
    cleanMobile = cleanMobile.slice(2);
  }
  if (!MOBILE_REGEX.test(cleanMobile)) {
    return { isValid: false, error: "Please enter a valid 10-digit Indian Mobile Number." };
  }

  if (!email.trim() || !EMAIL_REGEX.test(email.trim().toLowerCase())) {
    return { isValid: false, error: "Please enter a valid Email address." };
  }

  if (!address.trim() || address.trim().length < 5) {
    return { isValid: false, error: "Please enter a complete delivery address (street, city, pincode)." };
  }

  return { isValid: true, error: null };
}

export function validateRegistrationStep2(data) {
  const { password = "", confirmPassword = "", captchaInput = "", actualCaptcha = "" } = data;

  if (!password || password.length < 6) {
    return { isValid: false, error: "Password must be at least 6 characters long." };
  }

  if (password !== confirmPassword) {
    return { isValid: false, error: "Passwords do not match. Please re-enter." };
  }

  if (!captchaInput || !actualCaptcha || !validateCaptcha(captchaInput, actualCaptcha)) {
    return { isValid: false, error: "Incorrect Captcha code. Please try again." };
  }

  return { isValid: true, error: null };
}

export async function executeCustomerRegistration(step1Data, step2Data) {

  const step1Check = validateRegistrationStep1(step1Data);
  if (!step1Check.isValid) {
    throw new Error(step1Check.error);
  }

  const step2Check = validateRegistrationStep2(step2Data);
  if (!step2Check.isValid) {
    throw new Error(step2Check.error);
  }

  const cleanMobile = step1Data.mobile.replace(/\D/g, "").slice(-10);

  const result = await registerCustomer({
    fullName: step1Data.fullName.trim(),
    mobile: cleanMobile,
    email: step1Data.email.trim().toLowerCase(),
    address: step1Data.address.trim(),
    password: step2Data.password,
  });

  return result;
}

export async function executeCustomerLogin(identifier, password) {
  if (!identifier || !identifier.trim()) {
    throw new Error("Please enter your registered Email address or Customer ID.");
  }
  if (!password) {
    throw new Error("Please enter your password.");
  }

  const cleanIdentifier = identifier.trim();
  const normalizedIdentifier = cleanIdentifier.includes("@") ? cleanIdentifier.toLowerCase() : cleanIdentifier;

  const { user, profile } = await loginUser(normalizedIdentifier, password);

  let latestProfile = profile;
  if (!latestProfile && user?.uid) {
    latestProfile = await getUserProfile(user.uid);
  }

  if (latestProfile?.isBlocked === true || latestProfile?.status === "blocked") {

    await logoutUser();
    const blockedErr = new Error(
      "Your account has been suspended by store administration. Please contact care@kavyagifting.com."
    );
    blockedErr.code = "ACCOUNT_BLOCKED";
    throw blockedErr;
  }

  const isOwner = latestProfile?.role === "owner";
  return {
    user,
    profile: latestProfile,
    redirectPath: isOwner ? "/owner/dashboard" : "/dashboard",
  };
}

export async function executeOwnerLogin(email, password) {
  if (!email || !email.trim()) {
    throw new Error("Please enter your owner administrator email.");
  }
  if (!password) {
    throw new Error("Please enter your password.");
  }

  const { user, profile } = await loginOwnerAccount(email, password);

  if (profile?.role !== "owner") {
    await logoutUser();
    const forbiddenErr = new Error(
      "Access Restricted: This account does not possess Owner permissions."
    );
    forbiddenErr.code = "ACCESS_DENIED";
    throw forbiddenErr;
  }

  return {
    user,
    profile,
    redirectPath: "/owner/dashboard",
  };
}

export async function executePasswordReset(email) {
  if (!email || !EMAIL_REGEX.test(email.trim().toLowerCase())) {
    throw new Error("Please enter a valid registered email address.");
  }

  await resetCustomerPassword(email.trim().toLowerCase());
  return { success: true, message: "Password reset link sent to your email. Check your inbox." };
}
