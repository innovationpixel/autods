import { confirmPayPalPlan, confirmStripePlan } from "../services/PlanService";
import { toast } from "./toast";

/**
 * Open Stripe / PayPal checkout in a new browser tab.
 * Falls back to same-tab navigation if the popup is blocked.
 */
export function openPaymentCheckout(url) {
  if (!url) {
    return false;
  }

  const tab = window.open(url, "_blank", "noopener,noreferrer");

  if (!tab) {
    toast.warn("Your browser blocked the payment window. Allow popups for this site, or try again.");
    return false;
  }

  tab.opener = null;
  toast.info("Complete payment in the new tab. You can return here when finished.");
  return true;
}

/**
 * Parse Stripe / PayPal plan checkout return parameters from URLSearchParams or search string.
 */
export function extractPlanCheckoutReturn(searchInput) {
  const params =
    searchInput instanceof URLSearchParams
      ? searchInput
      : new URLSearchParams(searchInput || "");

  const isSuccess = params.get("success") === "1";
  const sessionId = params.get("session_id");
  const provider = (params.get("provider") || "").toLowerCase();
  const token = params.get("token");
  const orderId = params.get("order_id") || token;
  const subscriptionId = params.get("subscription_id");
  const planId = params.get("plan_id");
  const addonKey = params.get("addon_key");
  const billingCycle = params.get("billing_cycle") || params.get("billing_type");

  if (!isSuccess || addonKey) {
    return null;
  }

  const isPayPal =
    provider === "paypal" && Boolean(planId) && Boolean(subscriptionId || orderId);

  if (!sessionId && !isPayPal) {
    return null;
  }

  return {
    confirmKey: sessionId || `paypal:${planId}:${subscriptionId || orderId}`,
    provider: sessionId ? "stripe" : "paypal",
    sessionId,
    planId: planId ? Number(planId) : undefined,
    orderId: orderId || undefined,
    subscriptionId: subscriptionId || undefined,
    billingCycle: billingCycle || undefined,
  };
}

/**
 * Confirm a Stripe or PayPal plan checkout return against the backend API and broadcast updates.
 */
export async function confirmPlanCheckoutReturn(checkoutReturn) {
  const res =
    checkoutReturn.provider === "stripe"
      ? await confirmStripePlan({
          session_id: checkoutReturn.sessionId,
          billing_cycle: checkoutReturn.billingCycle,
        })
      : await confirmPayPalPlan({
          plan_id: checkoutReturn.planId,
          order_id: checkoutReturn.orderId,
          subscription_id: checkoutReturn.subscriptionId,
          billing_cycle: checkoutReturn.billingCycle,
        });

  window.dispatchEvent(new CustomEvent("autods_refresh_quota"));
  window.dispatchEvent(new CustomEvent("autods_refresh_addons"));
  try {
    localStorage.setItem("autods_plan_updated_at", String(Date.now()));
  } catch {
    // ignore storage errors in restricted browsing modes
  }

  return res;
}
