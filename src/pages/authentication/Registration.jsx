import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  LuArrowLeft,
  LuArrowRight,
  LuCheck,
  LuCircle,
  LuCircleAlert,
  LuCircleCheck,
  LuClock,
  LuCreditCard,
  LuCrown,
  LuEye,
  LuEyeOff,
  LuFileText,
  LuGlobe,
  LuLoader,
  LuLock,
  LuMail,
  LuRocket,
  LuShieldCheck,
  LuSparkles,
  LuStore,
  LuUser,
  LuZap,
} from "react-icons/lu";
import {
  clearAuthErrorsAction,
  loginConfirmedAction,
  LOGOUT_ACTION,
  signupAction,
  updateUserStateAction,
} from "../../store/actions/AuthActions";
import {
  activatePlan,
  checkoutPayPal,
  checkoutStripe,
  confirmPayPalPlan,
  confirmStripePlan,
  getPlans,
  startPlanFreeTrial,
} from "../../services/PlanService";
import {
  acceptLegalConsent,
  checkEmailAvailability,
  clearSession,
  getStoredToken,
  getStoredUser,
  saveSession,
} from "../../services/AuthService";
import { parseApiErrors } from "../../utils/apiErrors";
import { getLegalDocuments } from "../../services/LegalService";
import { getAddonPricing } from "../../services/SettingsService";
import LegalDocumentModal from "../../components/legal/LegalDocumentModal";
import { openPaymentCheckout } from "../../utils/paymentCheckout";
import { toast } from "../../utils/toast";
import "../../assets/css/legal-documents.css";

const COUNTRIES = [
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "CA", name: "Canada" },
  { code: "AU", name: "Australia" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "ES", name: "Spain" },
  { code: "IT", name: "Italy" },
  { code: "NL", name: "Netherlands" },
  { code: "PK", name: "Pakistan" },
  { code: "IN", name: "India" },
  { code: "AE", name: "United Arab Emirates" },
  { code: "OTHER", name: "Other" },
];

/** Max features listed per plan card; the rest collapse into "+ N more features". */
const PLAN_FEATURES_VISIBLE = 6;

/** Add-on keys that can be pre-selected via the `addons` URL param (comma separated). */
const ADDON_CATALOG = [
  { key: "trending", pricingKey: "trending_products", title: "Trending Products" },
  { key: "hand_picked", pricingKey: "hand_picked_products", title: "Hand-Picked Products" },
  { key: "order_processing", pricingKey: "order_processing", title: "Order Processing" },
  { key: "sourcing_20", pricingKey: "sourcing_requests", title: "Sourcing Requests (20 pack)" },
  { key: "auto_tracking", pricingKey: "auto_tracking", title: "Auto Tracking" },
];

function parseAddonsParam(value) {
  if (!value) return [];
  return [...new Set(value.split(",").map((v) => v.trim()).filter(Boolean))];
}

function describeAddonPrice(addon) {
  if (!addon) return "";
  if (addon.price !== undefined && addon.price !== null) {
    return `$${Number(addon.price).toFixed(2)}/mo`;
  }
  if (addon.monthly_unlimited_price !== undefined && addon.monthly_unlimited_price !== null) {
    return `$${Number(addon.monthly_unlimited_price).toFixed(2)}/mo`;
  }
  if (addon.price_per_order !== undefined && addon.price_per_order !== null) {
    return `$${Number(addon.price_per_order).toFixed(2)}/order`;
  }
  if (addon.price_per_request !== undefined && addon.price_per_request !== null) {
    return `$${Number(addon.price_per_request).toFixed(2)}/request`;
  }
  return "";
}

const MARKETPLACES = [
  "eBay",
  "AliExpress",
  "Amazon",
  "Shopify",
  "WooCommerce",
];

function resolveOnboardingPricing(plan, billingCycle = "monthly") {
  if (!plan) {
    return {
      baseType: "monthly",
      isAnnualView: false,
      hasAnnual: false,
      displayPrice: 0,
      periodLabel: "/ month",
      checkoutCycle: "monthly",
      monthlyPrice: 0,
      annualPrice: null,
      monthly12Months: 0,
      savingsAmount: 0,
      discountPercent: 0,
      monthlyEquivalent: null,
    };
  }

  const baseType = plan.base_billing_type ?? plan.billing_type ?? "monthly";
  const rawMonthly = Number(plan.monthly_price ?? plan.price ?? 0);
  const rawAnnual =
    plan.annual_price !== null &&
    plan.annual_price !== undefined &&
    plan.annual_price !== ""
      ? Number(plan.annual_price)
      : null;

  if (baseType === "one_time") {
    const oneTimePrice = Number(plan.price ?? 0);
    return {
      baseType,
      isAnnualView: false,
      hasAnnual: false,
      displayPrice: oneTimePrice,
      periodLabel: `/${plan.duration_days ?? 30} days`,
      checkoutCycle: "one_time",
      monthlyPrice: null,
      annualPrice: null,
      monthly12Months: 0,
      savingsAmount: 0,
      discountPercent: 0,
      monthlyEquivalent: null,
    };
  }

  if (baseType === "yearly") {
    const annualVal =
      rawAnnual !== null && Number.isFinite(rawAnnual)
        ? rawAnnual
        : Number(plan.price ?? 0);
    const monthlyEq =
      plan.annual_monthly_equivalent !== null &&
      plan.annual_monthly_equivalent !== undefined
        ? Number(plan.annual_monthly_equivalent)
        : Math.round((annualVal / 12) * 100) / 100;

    return {
      baseType,
      isAnnualView: true,
      hasAnnual: true,
      displayPrice: annualVal,
      periodLabel: "/ year",
      checkoutCycle: "yearly",
      monthlyPrice: null,
      annualPrice: annualVal,
      monthly12Months: 0,
      savingsAmount: 0,
      discountPercent: 0,
      monthlyEquivalent: monthlyEq,
    };
  }

  const monthlyPrice = Number.isFinite(rawMonthly) ? rawMonthly : 0;
  const hasAnnual = rawAnnual !== null && Number.isFinite(rawAnnual);
  const monthly12Months =
    plan.monthly_12_months_price !== null &&
    plan.monthly_12_months_price !== undefined
      ? Number(plan.monthly_12_months_price)
      : Math.round(monthlyPrice * 12 * 100) / 100;

  let savingsAmount = 0;
  let discountPercent = 0;
  if (hasAnnual && monthly12Months > 0 && rawAnnual < monthly12Months) {
    savingsAmount =
      plan.annual_savings_amount !== null &&
      plan.annual_savings_amount !== undefined
        ? Number(plan.annual_savings_amount)
        : Math.round((monthly12Months - rawAnnual) * 100) / 100;
    discountPercent =
      plan.annual_discount_percent !== null &&
      plan.annual_discount_percent !== undefined
        ? Number(plan.annual_discount_percent)
        : Math.round(((monthly12Months - rawAnnual) / monthly12Months) * 1000) / 10;
  }

  const monthlyEquivalent = hasAnnual
    ? plan.annual_monthly_equivalent !== null &&
      plan.annual_monthly_equivalent !== undefined
      ? Number(plan.annual_monthly_equivalent)
      : Math.round((rawAnnual / 12) * 100) / 100
    : null;

  const isAnnualView = billingCycle === "annual" && hasAnnual;

  return {
    baseType,
    isAnnualView,
    hasAnnual,
    displayPrice: isAnnualView ? rawAnnual : monthlyPrice,
    periodLabel: isAnnualView ? "/ year" : "/ month",
    checkoutCycle: isAnnualView ? "yearly" : "monthly",
    monthlyPrice,
    annualPrice: hasAnnual ? rawAnnual : null,
    monthly12Months,
    savingsAmount,
    discountPercent,
    monthlyEquivalent,
  };
}

export default function Registration() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();

  const authState = useSelector((state) => state.auth);
  const showLoading = authState.showLoading;
  const apiErrorMessage = authState.errorMessage;
  const reduxUser = authState.auth?.user || null;

  // Stepper state: 1 = User Info, 2 = Select Plan, 3 = Payment & Activation, 4 = Success
  const [step, setStep] = useState(1);

  // Form fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [storeName, setStoreName] = useState("");
  const [primaryMarketplace, setPrimaryMarketplace] = useState("eBay");
  const [country, setCountry] = useState("US");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  // Legal documents state
  const [legalDocs, setLegalDocs] = useState({
    terms_and_conditions: null,
    privacy_policy: null,
  });
  const [legalLoading, setLegalLoading] = useState(true);
  const [legalModalType, setLegalModalType] = useState(null); // "terms" | "privacy" | null

  // Field validation & errors
  const [clientErrors, setClientErrors] = useState({});
  const [touched, setTouched] = useState({});

  // Plans & Payment
  const initialPlanIdParam = searchParams.get("plan_id") || searchParams.get("plan");
  const parsedInitialPlanId =
    initialPlanIdParam &&
    !Number.isNaN(Number(initialPlanIdParam)) &&
    Number(initialPlanIdParam) > 0
      ? Number(initialPlanIdParam)
      : null;
  const initialCycleParam = (
    searchParams.get("billing_cycle") ||
    searchParams.get("billing_type") ||
    ""
  ).toLowerCase();
  const [plans, setPlans] = useState([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [signFreeAvailable, setSignFreeAvailable] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState(parsedInitialPlanId);
  const [billingCycle, setBillingCycle] = useState(
    initialCycleParam === "yearly" || initialCycleParam === "annual"
      ? "annual"
      : "monthly"
  );
  const appliedUrlSelectionRef = useRef("");
  const [selectedAddons] = useState(() => parseAddonsParam(searchParams.get("addons")));
  const [paymentMethod, setPaymentMethod] = useState("stripe"); // 'stripe' | 'paypal'
  const [activating, setActivating] = useState(false);
  const [trialStarting, setTrialStarting] = useState(false);
  const [countdown, setCountdown] = useState(4);
  const [activatedPlan, setActivatedPlan] = useState(null);
  const [activatedMode, setActivatedMode] = useState("paid"); // 'paid' | 'trial' | 'free'
  const [activatedTrialEndsAt, setActivatedTrialEndsAt] = useState(null);

  const hasUserLegalConsent = (user) =>
    Boolean(user?.legal_accepted || (user?.terms_accepted_at && user?.privacy_accepted_at));

  const sessionUser = reduxUser || getStoredUser();
  const sessionToken = getStoredToken();
  const isResumingSession = Boolean(
    sessionUser &&
      sessionToken &&
      !sessionUser.current_plan_id &&
      sessionUser.email &&
      sessionUser.email.toLowerCase() === email.trim().toLowerCase()
  );

  // Fetch legal agreements on mount
  useEffect(() => {
    let active = true;
    setLegalLoading(true);
    getLegalDocuments()
      .then((res) => {
        if (!active) return;
        setLegalDocs({
          terms_and_conditions: res.data?.terms_and_conditions ?? null,
          privacy_policy: res.data?.privacy_policy ?? null,
        });
      })
      .catch(() => {
        // Fallback handled in modal/error messages if server unreachable
      })
      .finally(() => {
        if (active) setLegalLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Check if user is already logged in (e.g. resumes onboarding)
  useEffect(() => {
    const storedUser = getStoredUser();
    const storedToken = getStoredToken();
    const params = new URLSearchParams(window.location.search);
    const hasPaymentReturn =
      params.get("success") === "1" &&
      Boolean(
        params.get("session_id") ||
          params.get("provider") ||
          params.get("token")
      );

    if (storedUser && storedToken && !storedUser.current_plan_id) {
      const storedHasLegal = hasUserLegalConsent(storedUser);
      setName((prev) => prev || storedUser.name || "");
      setEmail((prev) => prev || storedUser.email || "");
      if (storedHasLegal) {
        setTermsAccepted(true);
        setPrivacyAccepted(true);
        if (!hasPaymentReturn) {
          setStep((prev) => (prev === 1 ? 2 : prev));
        }
      }
    }
  }, []);

  // Fetch plans on mount
  useEffect(() => {
    setPlansLoading(true);
    getPlans()
      .then((res) => {
        const list = res.data?.plans ?? [];
        setPlans(list);
        setSignFreeAvailable(Boolean(res.data?.sign_free_available));
        if (list.length > 0) {
          const params = new URLSearchParams(window.location.search);
          const urlPlanRaw = params.get("plan_id") || params.get("plan");
          const urlPlanNum =
            urlPlanRaw && !Number.isNaN(Number(urlPlanRaw)) && Number(urlPlanRaw) > 0
              ? Number(urlPlanRaw)
              : null;
          const matchedFromUrl =
            urlPlanNum !== null
              ? list.find((p) => Number(p.id) === urlPlanNum)
              : null;

          if (matchedFromUrl) {
            setSelectedPlanId(matchedFromUrl.id);
            const urlCycle = (
              params.get("billing_cycle") ||
              params.get("billing_type") ||
              ""
            ).toLowerCase();
            if (urlCycle === "yearly" || urlCycle === "annual") {
              setBillingCycle("annual");
            } else if (urlCycle === "monthly") {
              setBillingCycle("monthly");
            } else if (
              (matchedFromUrl.base_billing_type ?? matchedFromUrl.billing_type) === "yearly"
            ) {
              setBillingCycle("annual");
            }
            appliedUrlSelectionRef.current = `${urlPlanRaw || ""}|${urlCycle}`;
          } else {
            // Select Pro by default if available, else first plan
            const pro = list.find((p) => /pro/i.test(p.title) && p.billing_type === "monthly");
            setSelectedPlanId((prev) => {
              const prevMatch =
                prev !== null ? list.find((p) => Number(p.id) === Number(prev)) : null;
              return prevMatch ? prevMatch.id : (pro ? pro.id : list[0].id);
            });
          }
        }
      })
      .catch((err) => {
        console.error("Failed to fetch plans:", err);
      })
      .finally(() => setPlansLoading(false));
  }, []);

  // Sync plan_id & billing_cycle when URL query parameters change
  useEffect(() => {
    const urlPlanRaw = searchParams.get("plan_id") || searchParams.get("plan");
    const urlCycle = (
      searchParams.get("billing_cycle") ||
      searchParams.get("billing_type") ||
      ""
    ).toLowerCase();

    if (!urlPlanRaw && !urlCycle) {
      return;
    }

    const selectionKey = `${urlPlanRaw || ""}|${urlCycle}`;
    if (appliedUrlSelectionRef.current === selectionKey) {
      return;
    }

    if (urlCycle === "yearly" || urlCycle === "annual") {
      setBillingCycle("annual");
    } else if (urlCycle === "monthly") {
      setBillingCycle("monthly");
    }

    if (urlPlanRaw && !Number.isNaN(Number(urlPlanRaw)) && Number(urlPlanRaw) > 0) {
      if (plans.length > 0) {
        const matched = plans.find((p) => Number(p.id) === Number(urlPlanRaw));
        if (matched) {
          setSelectedPlanId(matched.id);
          if (
            !urlCycle &&
            (matched.base_billing_type ?? matched.billing_type) === "yearly"
          ) {
            setBillingCycle("annual");
          }
        }
        appliedUrlSelectionRef.current = selectionKey;
      }
    } else {
      appliedUrlSelectionRef.current = selectionKey;
    }
  }, [searchParams, plans]);

  // Handle payment return callbacks (e.g., return from Stripe or PayPal)
  const paymentReturnHandledRef = useRef(null);

  useEffect(() => {
    const isSuccess = searchParams.get("success") === "1";
    const sessionId = searchParams.get("session_id");
    const providerParam = searchParams.get("provider");
    const tokenParam = searchParams.get("token");
    const planIdParam = searchParams.get("plan_id");
    const subscriptionIdParam = searchParams.get("subscription_id");
    const billingCycleParam =
      searchParams.get("billing_cycle") || searchParams.get("billing_type");

    if (isSuccess && (sessionId || providerParam || tokenParam)) {
      const confirmKey = sessionId || `paypal:${planIdParam || selectedPlanId || ""}:${subscriptionIdParam || tokenParam || ""}`;
      if (paymentReturnHandledRef.current === confirmKey) {
        return;
      }
      paymentReturnHandledRef.current = confirmKey;

      setActivating(true);
      setStep(3);
      if (planIdParam && !Number.isNaN(Number(planIdParam))) {
        setSelectedPlanId(Number(planIdParam));
      }
      if (
        billingCycleParam &&
        ["yearly", "annual"].includes(billingCycleParam.toLowerCase())
      ) {
        setBillingCycle("annual");
      }

      const confirmPromise = sessionId
        ? confirmStripePlan({
            session_id: sessionId,
            billing_cycle: billingCycleParam || undefined,
          })
        : confirmPayPalPlan({
            plan_id: Number(planIdParam) || selectedPlanId || (plans[0]?.id ?? 1),
            order_id: tokenParam,
            subscription_id: subscriptionIdParam,
            billing_cycle: billingCycleParam || undefined,
          });

      confirmPromise
        .then((res) => {
          const plan = res.data?.plan;
          const user = res.data?.user;
          if (user) {
            saveSession({ access_token: getStoredToken(), user });
            dispatch(loginConfirmedAction({ access_token: getStoredToken(), user }));
          }
          setActivatedPlan(plan);
          setActivatedMode("paid");
          setActivatedTrialEndsAt(null);
          setStep(4);
          window.dispatchEvent(new CustomEvent("autods_refresh_quota"));
          try {
            localStorage.setItem("autods_plan_updated_at", String(Date.now()));
          } catch {
            // ignore storage errors in restricted browsing modes
          }
          toast.success("Payment confirmed! Package activated successfully.");
          setSearchParams({}, { replace: true });
        })
        .catch((err) => {
          toast.error(err.response?.data?.error ?? "Failed to confirm payment.");
        })
        .finally(() => setActivating(false));
    }
  }, [searchParams, plans, selectedPlanId, dispatch, setSearchParams]);

  // Selected plan object
  const selectedPlan = useMemo(() => {
    return (
      plans.find((p) => Number(p.id) === Number(selectedPlanId)) ||
      plans[0] ||
      null
    );
  }, [plans, selectedPlanId]);

  const urlMatchedPlan = useMemo(() => {
    const raw = searchParams.get("plan_id") || searchParams.get("plan");
    if (!raw || Number.isNaN(Number(raw)) || Number(raw) <= 0) return null;
    return plans.find((p) => Number(p.id) === Number(raw)) || null;
  }, [plans, searchParams]);

  const hasAnyAnnualOption = useMemo(
    () =>
      plans.some(
        (p) =>
          Boolean(p.has_annual_plan) ||
          p.billing_type === "yearly" ||
          (p.billing_type === "monthly" &&
            p.annual_price !== null &&
            p.annual_price !== undefined &&
            p.annual_price !== "")
      ),
    [plans]
  );

  const maxAnnualDiscount = useMemo(() => {
    let best = 0;
    plans.forEach((p) => {
      const stats = resolveOnboardingPricing(p, "annual");
      if (stats.discountPercent > best) {
        best = stats.discountPercent;
      }
    });
    return best;
  }, [plans]);

  const selectedPricing = useMemo(
    () => resolveOnboardingPricing(selectedPlan, billingCycle),
    [selectedPlan, billingCycle]
  );

  const isSignFreeFreePlan = (planObj) =>
    Boolean(planObj?.is_sign_free) && Number(planObj?.price ?? 0) <= 0;

  const hasPlanFreeTrial = (planObj) =>
    Boolean(planObj?.has_free_trial) &&
    Number(planObj?.free_trial_days) > 0 &&
    !sessionUser?.has_used_free_trial &&
    !isSignFreeFreePlan(planObj);

  // Password strength calculation
  const passwordCriteria = useMemo(() => {
    return {
      length: password.length >= 8,
      lowercase: /[a-z]/.test(password),
      uppercase: /[a-z]/.test(password) && /[A-Z]/.test(password),
      numberOrSpecial: /[0-9!@#$%^&*(),.?":{}|<>]/.test(password),
      match: password.length > 0 && password === passwordConfirmation,
    };
  }, [password, passwordConfirmation]);

  const passwordStrengthScore = useMemo(() => {
    let score = 0;
    if (passwordCriteria.length) score++;
    if (passwordCriteria.lowercase) score++;
    if (passwordCriteria.uppercase) score++;
    if (passwordCriteria.numberOrSpecial) score++;
    return score;
  }, [passwordCriteria]);

  const passwordStrengthLabel = useMemo(() => {
    if (password.length === 0) return "";
    switch (passwordStrengthScore) {
      case 1:
        return "Weak";
      case 2:
        return "Fair";
      case 3:
        return "Good";
      case 4:
        return "Strong";
      default:
        return "Too short";
    }
  }, [password, passwordStrengthScore]);

  // Client validation for Step 1
  const validateStep1 = () => {
    const errors = {};
    if (!isResumingSession) {
      if (!name.trim()) {
        errors.name = "Full name is required";
      } else if (name.trim().length < 2) {
        errors.name = "Name must be at least 2 characters";
      }

      if (!email.trim()) {
        errors.email = "Email address is required";
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errors.email = "Please enter a valid email address";
      }

      if (!password) {
        errors.password = "Password is required";
      } else if (password.length < 8) {
        errors.password = "Password must be at least 8 characters";
      } else if (!passwordCriteria.numberOrSpecial) {
        errors.password = "Password must contain a number or special character";
      }

      if (!passwordConfirmation) {
        errors.passwordConfirmation = "Please confirm your password";
      } else if (password !== passwordConfirmation) {
        errors.passwordConfirmation = "Passwords do not match";
      }
    }

    if (!termsAccepted) {
      errors.terms = "You must agree to the Terms & Conditions before signing up";
    }

    if (!privacyAccepted) {
      errors.privacy = "You must agree to the Privacy Policy before signing up";
    }

    setClientErrors(errors);
    return errors;
  };

  /** Builds a toast message that names exactly what is wrong. */
  const describeStep1Errors = (errors) => {
    const fieldLabels = {
      name: "full name",
      email: "email",
      password: "password",
      passwordConfirmation: "confirm password",
    };
    const fieldIssues = Object.keys(fieldLabels).filter((k) => errors[k]);
    const missingLegal = [];
    if (errors.terms) missingLegal.push("Terms & Conditions");
    if (errors.privacy) missingLegal.push("Privacy Policy");

    const parts = [];
    if (fieldIssues.length === 1 && !missingLegal.length) {
      return errors[fieldIssues[0]];
    }
    if (fieldIssues.length) {
      parts.push(`Please fix: ${fieldIssues.map((k) => fieldLabels[k]).join(", ")}`);
    }
    if (missingLegal.length) {
      parts.push(`Please agree to the ${missingLegal.join(" and ")}`);
    }
    return `${parts.join(". ")}.`;
  };

  const [checkingEmail, setCheckingEmail] = useState(false);

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  };

  const handleEmailBlur = async () => {
    handleBlur("email");
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) || isResumingSession) {
      return;
    }
    try {
      setCheckingEmail(true);
      const res = await checkEmailAvailability(trimmed);
      if (res.data?.exists) {
        setClientErrors((prev) => ({
          ...prev,
          email: "An account with this email address already exists. Please sign in or use a different email.",
        }));
      }
    } catch {
      // Ignore background check failure
    } finally {
      setCheckingEmail(false);
    }
  };

  const ensureLegalAgreementsBeforePayment = () => {
    const currentStoredUser = getStoredUser();
    if (termsAccepted && privacyAccepted) {
      return true;
    }
    if (hasUserLegalConsent(currentStoredUser)) {
      return true;
    }
    toast.error("Please agree to both the Terms & Conditions and Privacy Policy before payment.");
    setStep(1);
    return false;
  };

  const handleSwitchSignupAccount = () => {
    clearSession();
    dispatch({ type: LOGOUT_ACTION });
    dispatch(clearAuthErrorsAction());
    setName("");
    setEmail("");
    setPassword("");
    setPasswordConfirmation("");
    setTermsAccepted(false);
    setPrivacyAccepted(false);
    setClientErrors({});
    setTouched({});
  };

  // Submit Step 1: Sign up user & navigate to Step 2
  const handleStep1Submit = async (e) => {
    e.preventDefault();
    setTouched({
      name: true,
      email: true,
      password: true,
      passwordConfirmation: true,
      terms: true,
      privacy: true,
    });

    const step1Errors = validateStep1();
    if (Object.keys(step1Errors).length > 0) {
      toast.error(describeStep1Errors(step1Errors));
      return;
    }

    // If user already created an unsubscribed account in this session, record consent if needed and advance
    if (isResumingSession) {
      try {
        if (!hasUserLegalConsent(sessionUser)) {
          const consentRes = await acceptLegalConsent({
            terms_accepted: true,
            privacy_accepted: true,
          });
          dispatch(updateUserStateAction(consentRes.data));
        }
        toast.success("Legal agreements confirmed! Choose your subscription plan.");
        setStep(2);
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to record legal agreement consent.");
      }
      return;
    }

    try {
      await dispatch(
        signupAction({
          name: name.trim(),
          email: email.trim(),
          password,
          password_confirmation: passwordConfirmation,
          store_name: storeName.trim(),
          country,
          primary_marketplace: primaryMarketplace,
          terms_accepted: true,
          privacy_accepted: true,
        })
      );
      toast.success("Account created! Now choose your subscription plan.");
      setStep(2);
    } catch (err) {
      const { fieldErrors } = parseApiErrors(err);
      if (fieldErrors?.email) {
        setClientErrors((prev) => ({ ...prev, email: fieldErrors.email }));
        setTouched((prev) => ({ ...prev, email: true }));
      }
    }
  };

  // Submit Step 2: Plan selected, proceed to Step 3
  const handleStep2Submit = (e) => {
    e.preventDefault();
    if (!ensureLegalAgreementsBeforePayment()) {
      return;
    }
    if (!selectedPlanId) {
      toast.error("Please select a plan to continue.");
      return;
    }
    setStep(3);
  };

  // Submit Step 3: Checkout or Direct Activation
  const handlePaymentAndActivation = async (provider) => {
    if (!ensureLegalAgreementsBeforePayment()) {
      return;
    }
    if (!selectedPlan) {
      toast.error("No plan selected.");
      return;
    }

    setActivating(true);
    const origin = window.location.origin;
    const checkoutCycle = selectedPricing.checkoutCycle;
    const addonsQuery = selectedAddons.length
      ? `&addons=${encodeURIComponent(selectedAddons.join(","))}`
      : "";
    const returnPath = `/onboarding?step=3&plan_id=${selectedPlan.id}&billing_cycle=${encodeURIComponent(checkoutCycle)}${addonsQuery}`;

    try {
      if (provider === "stripe") {
        const res = await checkoutStripe(selectedPlan.id, {
          billing_cycle: checkoutCycle,
          return_origin: origin,
          return_path: `${returnPath}&provider=stripe`,
          terms_accepted: true,
          privacy_accepted: true,
        });
        if (res.data?.url) {
          openPaymentCheckout(res.data.url);
          return;
        }
      } else if (provider === "paypal") {
        const res = await checkoutPayPal(selectedPlan.id, {
          billing_cycle: checkoutCycle,
          return_origin: origin,
          return_path: `${returnPath}&provider=paypal`,
          terms_accepted: true,
          privacy_accepted: true,
        });
        if (res.data?.url) {
          openPaymentCheckout(res.data.url);
          return;
        }
      }

      // Fallback or direct activation if gateway checkout URL is not returned
      await handleDirectActivation();
    } catch (err) {
      if (err.response?.status === 422 && err.response?.data?.requires_legal_consent) {
        toast.error(err.response?.data?.error || "You must agree to the Terms & Conditions and Privacy Policy before payment.");
        setStep(1);
        return;
      }
      const errMsg = err.response?.data?.error || err.response?.data?.message || err.message;
      toast.warning(`${errMsg} — Activating via sandbox provision...`);
      // Fallback: activate directly so user onboarding isn't blocked by unconfigured sandbox credentials
      await handleDirectActivation();
    } finally {
      setActivating(false);
    }
  };

  // Direct package activation
  const handleDirectActivation = async () => {
    if (!ensureLegalAgreementsBeforePayment()) {
      return;
    }
    if (!selectedPlan) return;
    try {
      setActivating(true);
      const res = await activatePlan(selectedPlan.id, {
        provider: paymentMethod,
        billing_cycle: selectedPricing.checkoutCycle,
        reference_id: `onboarding_${Date.now()}`,
        terms_accepted: true,
        privacy_accepted: true,
      });

      const user = res.data?.user;
      if (user) {
        saveSession({ access_token: getStoredToken(), user });
        dispatch(loginConfirmedAction({ access_token: getStoredToken(), user }));
      }
      setActivatedPlan(res.data?.plan || selectedPlan);
      setActivatedMode("paid");
      setActivatedTrialEndsAt(null);
      setStep(4);
      toast.success("Package activated successfully! Welcome aboard.");
    } catch (err) {
      if (err.response?.status === 422 && err.response?.data?.requires_legal_consent) {
        toast.error(err.response?.data?.error || "You must agree to the Terms & Conditions and Privacy Policy before payment.");
        setStep(1);
        return;
      }
      toast.error(err.response?.data?.message || "Failed to activate package.");
    } finally {
      setActivating(false);
    }
  };

  // Start free trial directly during onboarding
  const handleStartTrialOnboarding = async () => {
    if (!ensureLegalAgreementsBeforePayment()) {
      return;
    }
    if (!selectedPlan) {
      toast.error("Please select a plan first.");
      return;
    }

    setTrialStarting(true);
    try {
      const res = await startPlanFreeTrial(selectedPlan.id, {
        terms_accepted: true,
        privacy_accepted: true,
      });

      const user = res.data?.user;
      if (user) {
        saveSession({ access_token: getStoredToken(), user });
        dispatch(loginConfirmedAction({ access_token: getStoredToken(), user }));
      }
      setActivatedPlan(res.data?.plan || selectedPlan);
      setActivatedMode("trial");
      setActivatedTrialEndsAt(res.data?.trial_ends_at || res.data?.user?.trial_ends_at || null);
      setStep(4);
      toast.success(res.data?.message || "Free trial started! Welcome aboard.");
    } catch (err) {
      if (err.response?.status === 422 && err.response?.data?.requires_legal_consent) {
        toast.error(err.response?.data?.error || "You must agree to the Terms & Conditions and Privacy Policy first.");
        setStep(1);
        return;
      }
      toast.error(err.response?.data?.error ?? err.response?.data?.message ?? "Failed to start free trial.");
    } finally {
      setTrialStarting(false);
    }
  };

  // Activate $0 Sign Free plan directly during onboarding
  const handleActivateFreeOnboarding = async () => {
    if (!ensureLegalAgreementsBeforePayment()) {
      return;
    }
    if (!selectedPlan) {
      toast.error("Please select a plan first.");
      return;
    }

    const freeCycle =
      selectedPlan.base_billing_type === "one_time" || selectedPlan.billing_type === "one_time"
        ? "one_time"
        : selectedPlan.base_billing_type === "yearly" || selectedPlan.billing_type === "yearly"
        ? "yearly"
        : "monthly";

    setActivating(true);
    try {
      const res = await activatePlan(selectedPlan.id, {
        provider: "system",
        billing_cycle: freeCycle,
        terms_accepted: true,
        privacy_accepted: true,
      });

      const user = res.data?.user;
      if (user) {
        saveSession({ access_token: getStoredToken(), user });
        dispatch(loginConfirmedAction({ access_token: getStoredToken(), user }));
      }
      setActivatedPlan(res.data?.plan || selectedPlan);
      setActivatedMode("free");
      setActivatedTrialEndsAt(null);
      setStep(4);
      toast.success(res.data?.message || "Free plan activated! Welcome aboard.");
    } catch (err) {
      if (err.response?.status === 422 && err.response?.data?.requires_legal_consent) {
        toast.error(err.response?.data?.error || "You must agree to the Terms & Conditions and Privacy Policy first.");
        setStep(1);
        return;
      }
      toast.error(err.response?.data?.error ?? err.response?.data?.message ?? "Failed to activate free plan.");
    } finally {
      setActivating(false);
    }
  };

  // Auto redirect timer on Step 4
  useEffect(() => {
    if (step === 4) {
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            navigate("/");
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [step, navigate]);

  return (
    <div className="auth-page auth-page--onboarding">
      {/* Brand Sidebar */}
      <aside className="auth-page__brand">
        <div className="auth-page__brand-inner">
          <Link to="/" className="auth-page__logo">
            <img src="/autoprime-logo.png" alt="AutoDropshipPrime" />
          </Link>

          <div className="auth-page__brand-copy">
            <span className="auth-page__eyebrow">
              <LuSparkles />
              Merchant Onboarding
            </span>
            <h1>Launch your automated store in minutes</h1>
            <p>
              Join thousands of sellers automating their dropshipping workflow across
              eBay, AliExpress, and major marketplaces.
            </p>
          </div>

          <ul className="auth-page__features">
            <li>
              <span className="auth-page__feature-icon"><LuRocket /></span>
              <span>1-Click Product Imports & Monitoring</span>
            </li>
            <li>
              <span className="auth-page__feature-icon"><LuZap /></span>
              <span>Automated Inventory & Price Sync</span>
            </li>
            <li>
              <span className="auth-page__feature-icon"><LuShieldCheck /></span>
              <span>Secure Stripe & PayPal Checkout</span>
            </li>
          </ul>
        </div>
        <div className="auth-page__brand-glow" aria-hidden="true" />
      </aside>

      {/* Main Multi-Step Container */}
      <main className="auth-page__main">
        <div className="auth-page__card auth-page__card--wide">
          {/* Stepper Header */}
          <div className="onboarding-stepper">
            <div
              className="onboarding-stepper__progress"
              style={{
                width:
                  step === 1
                    ? "0%"
                    : step === 2
                    ? "calc(100% / 3)"
                    : "calc(200% / 3)",
              }}
            />

            <div
              className={`onboarding-step-item ${
                step === 1 ? "onboarding-step-item--active" : ""
              } ${step > 1 ? "onboarding-step-item--completed" : ""}`}
            >
              <div className="onboarding-step-circle">
                {step > 1 ? <LuCheck /> : "1"}
              </div>
              <span className="onboarding-step-label">Account Info</span>
            </div>

            <div
              className={`onboarding-step-item ${
                step === 2 ? "onboarding-step-item--active" : ""
              } ${step > 2 ? "onboarding-step-item--completed" : ""}`}
            >
              <div className="onboarding-step-circle">
                {step > 2 ? <LuCheck /> : "2"}
              </div>
              <span className="onboarding-step-label">Select Plan</span>
            </div>

            <div
              className={`onboarding-step-item ${
                step === 3 ? "onboarding-step-item--active" : ""
              } ${step >= 4 ? "onboarding-step-item--completed" : ""}`}
            >
              <div className="onboarding-step-circle">
                {step >= 4 ? <LuCheck /> : "3"}
              </div>
              <span className="onboarding-step-label">Payment & Activate</span>
            </div>
          </div>

          {/* ================= STEP 1: USER INFORMATION ================= */}
          {step === 1 && (
            <div className="onboarding-step-content">
              <div className="auth-page__card-head">
                <h2>
                  {isResumingSession
                    ? "Confirm legal agreements to continue"
                    : "Create your merchant account"}
                </h2>
                <p>
                  {isResumingSession
                    ? "Review and accept our Terms & Conditions and Privacy Policy before selecting a plan and completing payment."
                    : "Fill in your credentials and business details to get started."}
                </p>
              </div>

              {urlMatchedPlan ? (
                <div
                  className="onboarding-legal-verified"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                    background: "#f5f3ff",
                    borderColor: "#ddd6fe",
                    color: "#4c1d95",
                    marginBottom: "14px",
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <LuSparkles />
                    <span>
                      Selected Plan: <strong>{urlMatchedPlan.title}</strong>
                    </span>
                  </span>
                  <strong>
                    ${Number(resolveOnboardingPricing(urlMatchedPlan, billingCycle).displayPrice).toFixed(2)}{" "}
                    {resolveOnboardingPricing(urlMatchedPlan, billingCycle).periodLabel}
                  </strong>
                </div>
              ) : null}

              {isResumingSession ? (
                <div
                  className="onboarding-legal-verified"
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "8px",
                    background: "#f5f3ff",
                    borderColor: "#ddd6fe",
                    color: "#4c1d95",
                  }}
                >
                  <span>
                    Signed in as <strong>{sessionUser?.email}</strong>
                  </span>
                  <button
                    type="button"
                    className="auth-page__legal-link"
                    onClick={handleSwitchSignupAccount}
                  >
                    Use a different email
                  </button>
                </div>
              ) : null}

              {apiErrorMessage ? (
                <div className="auth-page__alert auth-page__alert--error" role="alert">
                  <LuCircleAlert />
                  <div>
                    <strong>{apiErrorMessage}</strong>
                  </div>
                </div>
              ) : null}

              <form className="auth-page__form" onSubmit={handleStep1Submit} noValidate>
                <div className="auth-page__form-row">
                  <label
                    className={`auth-page__field ${
                      touched.name && clientErrors.name ? "auth-page__field--error" : ""
                    }`}
                  >
                    <span>Full Name *</span>
                    <div className="auth-page__input-wrap">
                      <LuUser />
                      <input
                        type="text"
                        name="name"
                        value={name}
                        readOnly={isResumingSession}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (clientErrors.name) setClientErrors((c) => ({ ...c, name: null }));
                        }}
                        onBlur={() => handleBlur("name")}
                        placeholder="John Doe"
                        autoComplete="name"
                      />
                    </div>
                    {touched.name && clientErrors.name ? (
                      <span className="auth-page__field-error">{clientErrors.name}</span>
                    ) : null}
                  </label>

                  <label
                    className={`auth-page__field ${
                      touched.email && clientErrors.email ? "auth-page__field--error" : ""
                    }`}
                  >
                    <span>Email Address *</span>
                    <div className="auth-page__input-wrap">
                      <LuMail />
                      <input
                        type="email"
                        name="email"
                        value={email}
                        readOnly={isResumingSession}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (clientErrors.email) setClientErrors((c) => ({ ...c, email: null }));
                        }}
                        onBlur={handleEmailBlur}
                        placeholder="john@example.com"
                        autoComplete="email"
                      />
                      {checkingEmail ? (
                        <LuLoader className="auth-page__spinner auth-page__spinner--inline" style={{ animation: "spin 1s linear infinite" }} />
                      ) : null}
                    </div>
                    {touched.email && clientErrors.email ? (
                      <span className="auth-page__field-error">
                        {clientErrors.email}{" "}
                        {clientErrors.email.toLowerCase().includes("already") ? (
                          <Link to="/user/login" style={{ textDecoration: "underline", fontWeight: 600, marginLeft: 4 }}>
                            Sign in here
                          </Link>
                        ) : null}
                      </span>
                    ) : null}
                  </label>
                </div>

                {!isResumingSession && (
                  <>
                    <div className="auth-page__form-row">
                      <label
                        className={`auth-page__field ${
                          touched.password && clientErrors.password ? "auth-page__field--error" : ""
                        }`}
                      >
                        <span>Password *</span>
                        <div className="auth-page__input-wrap">
                          <LuLock />
                          <input
                            type={showPassword ? "text" : "password"}
                            name="password"
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              if (clientErrors.password) setClientErrors((c) => ({ ...c, password: null }));
                            }}
                            onBlur={() => handleBlur("password")}
                            placeholder="At least 8 characters"
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            className="auth-page__toggle-password"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                          >
                            {showPassword ? <LuEyeOff /> : <LuEye />}
                          </button>
                        </div>
                        {touched.password && clientErrors.password ? (
                          <span className="auth-page__field-error">{clientErrors.password}</span>
                        ) : null}
                      </label>

                      <label
                        className={`auth-page__field ${
                          touched.passwordConfirmation && clientErrors.passwordConfirmation
                            ? "auth-page__field--error"
                            : ""
                        }`}
                      >
                        <span>Confirm Password *</span>
                        <div className="auth-page__input-wrap">
                          <LuLock />
                          <input
                            type={showConfirmPassword ? "text" : "password"}
                            name="passwordConfirmation"
                            value={passwordConfirmation}
                            onChange={(e) => {
                              setPasswordConfirmation(e.target.value);
                              if (clientErrors.passwordConfirmation)
                                setClientErrors((c) => ({ ...c, passwordConfirmation: null }));
                            }}
                            onBlur={() => handleBlur("passwordConfirmation")}
                            placeholder="Re-enter password"
                            autoComplete="new-password"
                          />
                          <button
                            type="button"
                            className="auth-page__toggle-password"
                            onClick={() => setShowConfirmPassword((v) => !v)}
                            aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                          >
                            {showConfirmPassword ? <LuEyeOff /> : <LuEye />}
                          </button>
                        </div>
                        {touched.passwordConfirmation && clientErrors.passwordConfirmation ? (
                          <span className="auth-page__field-error">
                            {clientErrors.passwordConfirmation}
                          </span>
                        ) : null}
                      </label>
                    </div>

                    {/* Password strength & restriction checks */}
                    {password.length > 0 && (
                      <div className="password-strength">
                        <div className="password-strength__bar-wrapper">
                          <div
                            className={`password-strength__bar password-strength__bar--${passwordStrengthScore}`}
                          />
                        </div>
                        <div className="password-strength__meta">
                          <span>Password Strength</span>
                          <span>{passwordStrengthLabel}</span>
                        </div>

                        <div className="restrictions-checklist">
                          <div
                            className={`restriction-item ${
                              passwordCriteria.length ? "restriction-item--valid" : ""
                            }`}
                          >
                            {passwordCriteria.length ? <LuCircleCheck /> : <LuCircle />}
                            <span>At least 8 characters</span>
                          </div>
                          <div
                            className={`restriction-item ${
                              passwordCriteria.uppercase ? "restriction-item--valid" : ""
                            }`}
                          >
                            {passwordCriteria.uppercase ? <LuCircleCheck /> : <LuCircle />}
                            <span>Uppercase & lowercase</span>
                          </div>
                          <div
                            className={`restriction-item ${
                              passwordCriteria.numberOrSpecial ? "restriction-item--valid" : ""
                            }`}
                          >
                            {passwordCriteria.numberOrSpecial ? <LuCircleCheck /> : <LuCircle />}
                            <span>Number or symbol</span>
                          </div>
                          <div
                            className={`restriction-item ${
                              passwordCriteria.match ? "restriction-item--valid" : ""
                            }`}
                          >
                            {passwordCriteria.match ? <LuCircleCheck /> : <LuCircle />}
                            <span>Passwords match</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Store Profile Meta */}
                    <div className="auth-page__form-row">
                      <label className="auth-page__field">
                        <span>Store / Brand Name (Optional)</span>
                        <div className="auth-page__input-wrap">
                          <LuStore />
                          <input
                            type="text"
                            name="storeName"
                            value={storeName}
                            onChange={(e) => setStoreName(e.target.value)}
                            placeholder="My Auto Store"
                          />
                        </div>
                      </label>

                      <label className="auth-page__field">
                        <span>Primary Marketplace</span>
                        <div className="auth-page__input-wrap">
                          <LuGlobe />
                          <select
                            className="auth-page__select"
                            value={primaryMarketplace}
                            onChange={(e) => setPrimaryMarketplace(e.target.value)}
                          >
                            {MARKETPLACES.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      </label>
                    </div>

                    <div className="auth-page__form-row">
                      <label className="auth-page__field">
                        <span>Country</span>
                        <div className="auth-page__input-wrap">
                          <LuGlobe />
                          <select
                            className="auth-page__select"
                            value={country}
                            onChange={(e) => setCountry(e.target.value)}
                          >
                            {COUNTRIES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </label>
                    </div>
                  </>
                )}

                {/* Legal Agreement Checkboxes (Required before Signup & Payment) */}
                <div
                  className={`auth-page__legal-box ${
                    (touched.terms && clientErrors.terms) || (touched.privacy && clientErrors.privacy)
                      ? "auth-page__legal-box--error"
                      : ""
                  }`}
                >
                  <div className="auth-page__legal-header">
                    <LuFileText />
                    <span>Legal Agreements (Required Before Signup &amp; Payment)</span>
                  </div>

                  <div className="auth-page__legal-item">
                    <label className="auth-page__checkbox">
                      <input
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => {
                          setTermsAccepted(e.target.checked);
                          if (clientErrors.terms) setClientErrors((c) => ({ ...c, terms: null }));
                        }}
                      />
                      <span>
                        I have read and agree to the{" "}
                        <button
                          type="button"
                          className="auth-page__legal-link"
                          onClick={(e) => {
                            e.preventDefault();
                            setLegalModalType("terms");
                          }}
                        >
                          Terms &amp; Conditions
                        </button>{" "}
                        *
                      </span>
                    </label>
                    {touched.terms && clientErrors.terms ? (
                      <span className="auth-page__field-error">{clientErrors.terms}</span>
                    ) : null}
                  </div>

                  <div className="auth-page__legal-item">
                    <label className="auth-page__checkbox">
                      <input
                        type="checkbox"
                        checked={privacyAccepted}
                        onChange={(e) => {
                          setPrivacyAccepted(e.target.checked);
                          if (clientErrors.privacy) setClientErrors((c) => ({ ...c, privacy: null }));
                        }}
                      />
                      <span>
                        I have read and agree to the{" "}
                        <button
                          type="button"
                          className="auth-page__legal-link"
                          onClick={(e) => {
                            e.preventDefault();
                            setLegalModalType("privacy");
                          }}
                        >
                          Privacy Policy
                        </button>{" "}
                        *
                      </span>
                    </label>
                    {touched.privacy && clientErrors.privacy ? (
                      <span className="auth-page__field-error">{clientErrors.privacy}</span>
                    ) : null}
                  </div>
                </div>

                <button
                  type="submit"
                  className="auth-page__submit"
                  disabled={showLoading}
                >
                  {showLoading ? (
                    <>
                      <LuLoader className="spin-icon" />
                      <span>Creating Account…</span>
                    </>
                  ) : (
                    <>
                      <span>Continue to Plan Selection</span>
                      <LuArrowRight />
                    </>
                  )}
                </button>
              </form>

              <div className="auth-page__card-foot">
                <p>
                  Already have an account?{" "}
                  <Link to="/user/login">Sign in here</Link>
                </p>
              </div>
            </div>
          )}

          {/* ================= STEP 2: SELECT PLAN ================= */}
          {step === 2 && (
            <div className="onboarding-step-content">
              <div className="auth-page__card-head">
                <h2>Choose the subscription plan for your store</h2>
                <p>Select the plan that fits your inventory scale. You can upgrade or change anytime.</p>
              </div>

              {plansLoading ? (
                <div className="text-center py-5">
                  <LuLoader className="spin-icon" style={{ fontSize: 28, color: "#e29c41" }} />
                  <p className="mt-2 text-muted">Loading plans from admin panel…</p>
                </div>
              ) : (
                <form onSubmit={handleStep2Submit}>
                  {hasAnyAnnualOption ? (
                    <div className="onboarding-billing-switch-wrap">
                      <div
                        className="onboarding-billing-switch"
                        role="group"
                        aria-label="Choose Billing Cycle"
                      >
                        <button
                          type="button"
                          className={`onboarding-billing-switch__btn ${
                            billingCycle === "monthly" ? "is-active" : ""
                          }`}
                          onClick={() => setBillingCycle("monthly")}
                        >
                          <span>Monthly</span>
                        </button>
                        <button
                          type="button"
                          className={`onboarding-billing-switch__btn ${
                            billingCycle === "annual" ? "is-active" : ""
                          }`}
                          onClick={() => setBillingCycle("annual")}
                        >
                          <span>Annual</span>
                          {maxAnnualDiscount > 0 ? (
                            <span className="onboarding-billing-switch__badge">
                              Save up to {maxAnnualDiscount}%
                            </span>
                          ) : null}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className="onboarding-plans">
                    {plans.map((plan) => {
                      const isSelected = Number(selectedPlanId) === Number(plan.id);
                      const isPro = /pro/i.test(plan.title);
                      const planPricing = resolveOnboardingPricing(plan, billingCycle);
                      const showTrialTag = hasPlanFreeTrial(plan);
                      const showFreeTag = isSignFreeFreePlan(plan);
                      return (
                        <div
                          key={plan.id}
                          className={`onboarding-plan-card ${
                            isSelected ? "onboarding-plan-card--selected" : ""
                          }`}
                          onClick={() => setSelectedPlanId(plan.id)}
                        >
                          {isPro && (
                            <span className="onboarding-plan-card__badge">
                              <LuCrown className="me-1" /> Best Value
                            </span>
                          )}

                          <div className="onboarding-plan-card__header">
                            <h3 className="onboarding-plan-card__title">{plan.title}</h3>
                            <div className="onboarding-plan-card__check">
                              <LuCheck />
                            </div>
                          </div>

                          {(showTrialTag || showFreeTag) ? (
                            <div className="onboarding-plan-tag-row">
                              {showTrialTag ? (
                                <span className="onboarding-plan-trial-tag">
                                  <LuClock />
                                  <span>{plan.free_trial_days}-Day Free Trial</span>
                                </span>
                              ) : null}
                              {showFreeTag ? (
                                <span className="onboarding-plan-free-tag">
                                  Free Plan
                                </span>
                              ) : null}
                            </div>
                          ) : null}

                          <div className="onboarding-plan-price-row">
                            <div className="onboarding-plan-card__price">
                              <span className="onboarding-plan-card__amount">
                                ${Number(planPricing.displayPrice).toFixed(2)}
                              </span>
                              <span className="onboarding-plan-card__period">
                                {planPricing.periodLabel}
                              </span>
                            </div>
                            {planPricing.isAnnualView && planPricing.discountPercent > 0 ? (
                              <span className="onboarding-plan-save-badge">
                                Save {planPricing.discountPercent}%
                              </span>
                            ) : null}
                          </div>

                          {planPricing.isAnnualView ? (
                            <div className="onboarding-plan-subnote">
                              {planPricing.discountPercent > 0 && planPricing.monthly12Months > 0 ? (
                                <>
                                  <s className="onboarding-plan-compare">
                                    ${planPricing.monthly12Months.toFixed(2)}/yr
                                  </s>
                                  <span>·</span>
                                </>
                              ) : null}
                              <span>
                                <strong>${Number(planPricing.monthlyEquivalent).toFixed(2)}/mo</strong>{" "}
                                billed annually
                              </span>
                            </div>
                          ) : planPricing.baseType === "monthly" &&
                            billingCycle === "monthly" &&
                            planPricing.hasAnnual ? (
                            <div className="onboarding-plan-subnote">
                              Or <strong>${Number(planPricing.annualPrice).toFixed(2)}/yr</strong>
                              {planPricing.discountPercent > 0
                                ? ` (Save ${planPricing.discountPercent}%)`
                                : ""}
                            </div>
                          ) : planPricing.baseType === "monthly" &&
                            billingCycle === "annual" &&
                            !planPricing.hasAnnual ? (
                            <div className="onboarding-plan-subnote onboarding-plan-subnote--muted">
                              Billed monthly (${planPricing.monthly12Months.toFixed(2)}/yr)
                            </div>
                          ) : null}

                          <p className="onboarding-plan-card__desc">{plan.description}</p>

                          {showTrialTag ? (
                            <div className="onboarding-plan-subnote">
                              <strong>Free for {plan.free_trial_days} days</strong> ·{" "}
                              {signFreeAvailable
                                ? "Auto-switches to Free plan unless upgraded"
                                : "Upgrade before trial ends"}
                            </div>
                          ) : null}

                          {Array.isArray(plan.inclusions) && plan.inclusions.length > 0 && (
                            <>
                              <ul className="onboarding-plan-card__features">
                                {plan.inclusions.slice(0, PLAN_FEATURES_VISIBLE).map((feature, idx) => (
                                  <li key={idx}>
                                    <LuCheck />
                                    <span>{feature}</span>
                                  </li>
                                ))}
                              </ul>
                              {plan.inclusions.length > PLAN_FEATURES_VISIBLE ? (
                                <div className="onboarding-plan-card__more">
                                  + {plan.inclusions.length - PLAN_FEATURES_VISIBLE} more features
                                </div>
                              ) : null}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* <div className="onboarding-addons">
                    <h3 className="onboarding-addons__title">Add-on services (optional)</h3>
                    <div className="onboarding-addons__list">
                      {ADDON_CATALOG.filter((a) => addonPricing[a.pricingKey]?.enabled !== false).map((addon) => {
                        const info = addonPricing[addon.pricingKey];
                        const checked = selectedAddons.includes(addon.key);
                        const priceLabel = describeAddonPrice(info);
                        return (
                          <label
                            key={addon.key}
                            className={`onboarding-addon ${checked ? "onboarding-addon--selected" : ""}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAddon(addon.key)}
                            />
                            <span className="onboarding-addon__body">
                              <strong>{info?.title || addon.title}</strong>
                              {info?.description ? <small>{info.description}</small> : null}
                            </span>
                            {priceLabel ? (
                              <span className="onboarding-addon__price">{priceLabel}</span>
                            ) : null}
                          </label>
                        );
                      })}
                    </div>
                  </div> */}

                  <div className="onboarding-action-buttons">
                    <button
                      type="button"
                      className="onboarding-btn-back"
                      disabled={trialStarting || activating}
                      onClick={() => setStep(1)}
                    >
                      <LuArrowLeft />
                      <span>Back</span>
                    </button>

                    {isSignFreeFreePlan(selectedPlan) ? (
                      <button
                        type="button"
                        className="auth-page__submit flex-grow-1"
                        disabled={!selectedPlanId || activating}
                        onClick={handleActivateFreeOnboarding}
                      >
                        {activating ? (
                          <>
                            <LuLoader className="spin-icon" />
                            <span>Activating Free Plan…</span>
                          </>
                        ) : (
                          <>
                            <span>Activate Free Plan &amp; Go to Dashboard</span>
                            <LuArrowRight />
                          </>
                        )}
                      </button>
                    ) : hasPlanFreeTrial(selectedPlan) ? (
                      <>
                        <button
                          type="button"
                          className="onboarding-btn-trial flex-grow-1"
                          disabled={!selectedPlanId || trialStarting || activating}
                          onClick={handleStartTrialOnboarding}
                        >
                          {trialStarting ? (
                            <>
                              <LuLoader className="spin-icon" />
                              <span>Starting Free Trial…</span>
                            </>
                          ) : (
                            <>
                              <LuClock />
                              <span>
                                Start {selectedPlan.free_trial_days}-Day Free Trial ($0 Today)
                              </span>
                              <LuArrowRight />
                            </>
                          )}
                        </button>
                        <button
                          type="submit"
                          className="auth-page__submit"
                          disabled={!selectedPlanId || trialStarting}
                        >
                          <span>Continue to Payment</span>
                          <LuArrowRight />
                        </button>
                      </>
                    ) : (
                      <button
                        type="submit"
                        className="auth-page__submit flex-grow-1"
                        disabled={!selectedPlanId}
                      >
                        <span>Continue to Payment &amp; Activation</span>
                        <LuArrowRight />
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}

          {/* ================= STEP 3: PAYMENT & ACTIVATION ================= */}
          {step === 3 && selectedPlan && (
            <div className="onboarding-step-content">
              <div className="auth-page__card-head">
                <h2>
                  {isSignFreeFreePlan(selectedPlan)
                    ? "Activate your free plan"
                    : "Complete payment & activate package"}
                </h2>
                <p>
                  {isSignFreeFreePlan(selectedPlan)
                    ? "No credit card required. Activate your free fallback package now."
                    : "Choose your preferred payment gateway to activate your subscription."}
                </p>
              </div>

              {/* Selected Plan Summary Box */}
              <div className="onboarding-checkout-summary">
                <div>
                  <h4 className="onboarding-checkout-summary__title">
                    <LuSparkles className="me-1" /> {selectedPlan.title} Plan
                  </h4>
                  <div className="onboarding-checkout-summary__meta">
                    {selectedPricing.checkoutCycle === "yearly" ? (
                      <>
                        Billed Annually
                        {selectedPricing.monthlyEquivalent !== null
                          ? ` ($${Number(selectedPricing.monthlyEquivalent).toFixed(2)}/mo)`
                          : ""}
                        {selectedPricing.discountPercent > 0
                          ? ` • Save ${selectedPricing.discountPercent}% vs monthly`
                          : ""}
                      </>
                    ) : selectedPricing.checkoutCycle === "monthly" ? (
                      "Billed Monthly • Automatic Renewal & Instant Activation"
                    ) : (
                      `One-Time Access (${selectedPlan.duration_days ?? 30} days) • Instant Activation`
                    )}
                  </div>
                </div>
                <div className="onboarding-checkout-summary__price">
                  ${Number(selectedPricing.displayPrice).toFixed(2)}
                  <small className="onboarding-checkout-summary__unit">
                    {selectedPricing.checkoutCycle === "yearly"
                      ? "/yr"
                      : selectedPricing.checkoutCycle === "monthly"
                      ? "/mo"
                      : ""}
                  </small>
                </div>
              </div>

              {hasPlanFreeTrial(selectedPlan) ? (
                <div className="onboarding-trial-notice-box">
                  <div className="onboarding-trial-notice-box__copy">
                    <strong>
                      <LuClock /> {selectedPlan.free_trial_days}-Day Free Trial Available ($0 Today)
                    </strong>
                    <span>
                      {signFreeAvailable
                        ? "Start using all plan features free. If you do not upgrade before your trial ends, your account switches automatically to our Free plan."
                        : "Start using all plan features free. Upgrade before your trial ends to keep your account active."}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="onboarding-btn-trial"
                    disabled={trialStarting || activating}
                    onClick={handleStartTrialOnboarding}
                  >
                    {trialStarting ? (
                      <>
                        <LuLoader className="spin-icon" />
                        <span>Starting…</span>
                      </>
                    ) : (
                      <>
                        <span>Start Free Trial</span>
                        <LuArrowRight />
                      </>
                    )}
                  </button>
                </div>
              ) : null}

              {isSignFreeFreePlan(selectedPlan) ? (
                <div className="onboarding-action-buttons">
                  <button
                    type="button"
                    className="onboarding-btn-back"
                    onClick={() => setStep(2)}
                    disabled={activating}
                  >
                    <LuArrowLeft />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    className="auth-page__submit flex-grow-1"
                    disabled={activating}
                    onClick={handleActivateFreeOnboarding}
                  >
                    {activating ? (
                      <>
                        <LuLoader className="spin-icon" />
                        <span>Activating Free Plan…</span>
                      </>
                    ) : (
                      <>
                        <span>Activate Free Plan ($0.00)</span>
                        <LuArrowRight />
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <>
                  {/* Payment Method Cards */}
                  <div className="onboarding-payment-cards">
                    <div
                      className={`onboarding-payment-card onboarding-payment-card--stripe ${
                        paymentMethod === "stripe" ? "onboarding-payment-card--active" : ""
                      }`}
                      onClick={() => setPaymentMethod("stripe")}
                    >
                      <div className="onboarding-payment-card__icon">
                        <LuCreditCard />
                      </div>
                      <div className="onboarding-payment-card__info">
                        <h5 className="onboarding-payment-card__name">Credit / Debit Card</h5>
                        <p className="onboarding-payment-card__desc">Secure checkout via Stripe</p>
                      </div>
                      <div className="onboarding-plan-card__check">
                        {paymentMethod === "stripe" ? <LuCheck /> : null}
                      </div>
                    </div>

                    <div
                      className={`onboarding-payment-card onboarding-payment-card--paypal ${
                        paymentMethod === "paypal" ? "onboarding-payment-card--active" : ""
                      }`}
                      onClick={() => setPaymentMethod("paypal")}
                    >
                      <div className="onboarding-payment-card__icon">
                        <LuShieldCheck />
                      </div>
                      <div className="onboarding-payment-card__info">
                        <h5 className="onboarding-payment-card__name">PayPal</h5>
                        <p className="onboarding-payment-card__desc">PayPal balance or linked cards</p>
                      </div>
                      <div className="onboarding-plan-card__check">
                        {paymentMethod === "paypal" ? <LuCheck /> : null}
                      </div>
                    </div>
                  </div>

                  <div className="auth-page__trust mt-0 mb-3 pt-0 border-top-0">
                    <span><LuShieldCheck /> 256-bit SSL Encryption</span>
                    <span><LuCheck /> Cancel Anytime</span>
                  </div>

                  <div className="onboarding-legal-verified" style={{ width: "100%", flexWrap: "wrap" }}>
                    <LuCircleCheck />
                    <span>
                      Verified agreement to our{" "}
                      <button
                        type="button"
                        className="auth-page__legal-link"
                        onClick={() => setLegalModalType("terms")}
                      >
                        Terms &amp; Conditions
                      </button>{" "}
                      and{" "}
                      <button
                        type="button"
                        className="auth-page__legal-link"
                        onClick={() => setLegalModalType("privacy")}
                      >
                        Privacy Policy
                      </button>
                      .
                    </span>
                  </div>

                  {/* Action Buttons */}
                  <div className="onboarding-action-buttons">
                    <button
                      type="button"
                      className="onboarding-btn-back"
                      onClick={() => setStep(2)}
                      disabled={activating || trialStarting}
                    >
                      <LuArrowLeft />
                      <span>Back</span>
                    </button>

                    <button
                      type="button"
                      className="auth-page__submit flex-grow-1"
                      disabled={activating || trialStarting}
                      onClick={() => handlePaymentAndActivation(paymentMethod)}
                    >
                      {activating ? (
                        <>
                          <LuLoader className="spin-icon" />
                          <span>Processing Activation…</span>
                        </>
                      ) : (
                        <>
                          <span>Pay with {paymentMethod === "stripe" ? "Credit Card/Debit Cards" : "PayPal"} & Activate</span>
                          <LuArrowRight />
                        </>
                      )}
                    </button>
                  </div>

                </>
              )}
            </div>
          )}

          {/* ================= STEP 4: CELEBRATION / REDIRECT ================= */}
          {step === 4 && (
            <div className="onboarding-success">
              <div className="onboarding-success__icon-wrap">
                <LuCheck />
              </div>

              <h2>
                {activatedMode === "trial"
                  ? "Your Free Trial Is Active!"
                  : activatedMode === "free"
                  ? "Your Free Plan Is Active!"
                  : "Welcome to AutoDropshipPrime!"}
              </h2>
              <p>
                {activatedMode === "trial" ? (
                  <>
                    You now have full free trial access to <strong>{activatedPlan?.title || "your selected plan"}</strong>
                    {activatedTrialEndsAt
                      ? ` until ${new Date(activatedTrialEndsAt).toLocaleDateString()}.`
                      : "."}{" "}
                    {signFreeAvailable
                      ? "After your trial ends, your account will automatically switch to the Free plan unless you upgrade."
                      : "Please upgrade before your trial ends to keep your account active."}
                  </>
                ) : activatedMode === "free" ? (
                  <>
                    Your <strong>{activatedPlan?.title || "Free"}</strong> plan is now active. You can upgrade anytime to unlock higher quotas and features.
                  </>
                ) : (
                  <>
                    Your <strong>{activatedPlan?.title || "Subscription"}</strong> package is now active.
                    Your dropshipping dashboard is ready for product imports and order automation.
                  </>
                )}
              </p>

              <div className="onboarding-success__badge">
                {activatedMode === "trial" ? <LuClock /> : <LuCrown />}
                <span>
                  {activatedMode === "trial"
                    ? `Free Trial Active: ${activatedPlan?.title || "Plan"}`
                    : activatedMode === "free"
                    ? `Free Plan Active: ${activatedPlan?.title || "Plan"}`
                    : `Subscription Active: ${activatedPlan?.title || "Plan"}`}
                </span>
              </div>

              <div className="onboarding-success__countdown-bar">
                <div className="onboarding-success__countdown-fill" />
              </div>

              <button
                type="button"
                className="auth-page__submit"
                onClick={() => navigate("/")}
              >
                <span>Go to Dashboard Now ({countdown}s)</span>
                <LuArrowRight />
              </button>
            </div>
          )}
        </div>
      </main>

      <LegalDocumentModal
        open={Boolean(legalModalType)}
        type={legalModalType || "terms"}
        documentData={
          legalModalType === "privacy"
            ? legalDocs.privacy_policy
            : legalDocs.terms_and_conditions
        }
        loading={legalLoading}
        onAgree={
          step === 1
            ? () => {
                if (legalModalType === "privacy") {
                  setPrivacyAccepted(true);
                  setClientErrors((c) => ({ ...c, privacy: null }));
                } else {
                  setTermsAccepted(true);
                  setClientErrors((c) => ({ ...c, terms: null }));
                }
              }
            : undefined
        }
        onClose={() => setLegalModalType(null)}
      />
    </div>
  );
}
