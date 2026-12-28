import { useEffect, useRef, useState, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import {
  LuBadgeCheck,
  LuChartLine,
  LuChevronDown,
  LuCopy,
  LuLink,
  LuUnplug,
  LuLoader,
  LuMapPin,
  LuPencil,
  LuPlus,
  LuRefreshCcw,
  LuX,
  LuCreditCard,
  LuShield,
  LuUser,
  LuReceipt,
  LuTrash2,
  LuCrown,
  LuCalendar,
  LuArrowUpRight,
  LuWallet,
  LuCheck,
  LuMail,
  LuSparkles,
  LuStore,
  LuPackageSearch,
  LuZap,
  LuExternalLink,
  LuClock,
  LuPackage,
  LuShoppingCart,
  LuChevronRight,
  LuTruck,
  LuSearch,
  LuDollarSign,
  LuBoxes,
  LuUserPlus,
  LuUsers,
  LuShieldCheck,
  LuLock,
  LuEye,
  LuEyeOff,
} from "react-icons/lu";
import { FaAmazon, FaShopify, FaWix, FaWordpress } from "react-icons/fa6";
import { fetchEbayStatus, disconnectEbayAction, syncEbayListingsAction, setEbayPrimaryAction } from "../../store/actions/EbayActions";
import ConnectEbayModal, { EBAY_MARKETPLACES } from "../autods/ConnectEbayModal";
import { updateProfileAction } from "../../store/actions/AuthActions";
import { getEbayAuthUrl, completeEbayOAuth, syncShipFromFromEbay } from "../../services/EbayService";
import { parseEbayOAuthUrl } from "../../utils/ebayOAuth";
import ShipFromSetupNotice from "../autods/ShipFromSetupNotice";
import ConfirmModal from "../autods/ConfirmModal";
import {
  buildSupplierProfile,
  normalizeSuppliersFromApi,
} from "../../utils/supplierProfiles";
import {
  selectEbayConnections,
  selectEbayConnectionsLoading,
  selectEbaySyncingIds,
  selectEbayStoresLimit,
  selectEbayStoresCount,
  selectEbayLinkedStoresCount,
  selectEbayLinkedStores,
  selectEbayCanConnectNew,
  selectEbayQuotaBreached,
} from "../../store/selectors/EbaySelectors";
import { selectUser } from "../../store/selectors/AuthSelectors";
import { toast } from "../../utils/toast";
import { openOAuthTab, watchOAuthTab, markOAuthReturnOrigin, OAUTH_TAB_HINT } from "../../utils/oauthBridge";
import { getAccountSettings, updateAccountSettings, getAddonPricing } from "../../services/SettingsService";
import {
  cancelAddonSubscription,
  confirmAddonPayPal,
  confirmAddonStripe,
} from "../../services/AddonService";
import {
  getVirtualAssistants,
  createVirtualAssistant,
  updateVirtualAssistant,
  deleteVirtualAssistant,
  toggleVirtualAssistantStatus,
} from "../../services/VirtualAssistantService";
import { getEbayPolicies } from "../../services/ProductService";
import {
  createStripeSetupIntent,
  deletePaymentMethod,
  emailBillingInvoice,
  getPaymentHistory,
  getPaymentMethods,
  savePayPalPaymentMethod,
  saveStripePaymentMethod,
} from "../../services/BillingService";
import { getCurrentPlan } from "../../services/PlanService";
import { getAiConfig } from "../../services/AiGenerationService";
import { formatAiUsd, normalizeAiConfig } from "../../utils/aiPricing";
import {
  getBuyerAccounts,
  getBuyerAccountAuthUrl,
  updateBuyerAccount,
  disconnectBuyerAccount,
} from "../../services/BuyerAccountService";
import SettingsTemplatesPanel from "../autods/settings/SettingsTemplatesPanel";
import { allTemplates } from "../autods/settings/settingsTemplates";
import BuyAiCreditsModal from "../autods/pages/BuyAiCreditsModal";
import AddonPurchaseModal from "../autods/pages/AddonPurchaseModal";

const settingsPrimaryTabs = [
  "Store Settings",
  "Supplier Settings",
  "Buyer Accounts",
  "Automations",
  "Templates",
  "Keywords",
  "Plans & Add-ons",
  "Account & Billing",
  "VAs",
  "Notifications",
];

const settingsInnerTabs = ["Lister", "Pricing", "Orders", "General"];
const VA_MODULES = [
  {
    id: "products",
    label: "Products & Listings",
    description: "Create, edit, draft, and publish products to stores",
    color: "#0284c7",
    bg: "#e0f2fe",
    border: "#bae6fd",
  },
  {
    id: "orders",
    label: "Orders & Fulfillment",
    description: "View customer orders, 1-click AliExpress placement, and addresses",
    color: "#059669",
    bg: "#ecfdf5",
    border: "#a7f3d0",
  },
  {
    id: "messages",
    label: "Customer Messages",
    description: "Read & reply to customer inquiries, templates, and support tickets",
    color: "#7c3aed",
    bg: "#f5f3ff",
    border: "#ddd6fe",
  },
  {
    id: "returns",
    label: "Returns & Disputes",
    description: "Handle eBay return requests, dispute cases, and refund processes",
    color: "#d97706",
    bg: "#fffbeb",
    border: "#fde68a",
  },
  {
    id: "finder",
    label: "Product Finder & Research",
    description: "Browse winning products and curated bestseller recommendations",
    color: "#0891b2",
    bg: "#ecfeff",
    border: "#a5f3fc",
  },
  {
    id: "sourcing",
    label: "VIP Sourcing Requests",
    description: "Submit product sourcing requests and review factory supplier quotes",
    color: "#c026d3",
    bg: "#fdf4ff",
    border: "#f5d0fe",
  },
  {
    id: "settings",
    label: "Store & Supplier Settings",
    description: "Configure pricing markup rules, templates, and supplier policies",
    color: "#475569",
    bg: "#f1f5f9",
    border: "#e2e8f0",
  },
];


function getUserInitials(name, email) {
  const source = (name || email || "?").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatCardBrand(brand) {
  if (!brand) return "Card";
  return brand.charAt(0).toUpperCase() + brand.slice(1).replace(/_/g, " ");
}

function formatBillingDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatBillingDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function PlanEbayLogoMark() {
  return (
    <span className="plans-settings__ebay-mark" aria-hidden="true">
      <span className="plans-settings__ebay-mark-e">e</span>
      <span className="plans-settings__ebay-mark-b">b</span>
      <span className="plans-settings__ebay-mark-a">a</span>
      <span className="plans-settings__ebay-mark-y">y</span>
    </span>
  );
}

function PlanPlatformLogo({ logo, name }) {
  const icon = (() => {
    switch (logo) {
      case "ebay":
        return <PlanEbayLogoMark />;
      case "shop":
        return <FaShopify aria-hidden="true" />;
      case "a":
        return <FaAmazon aria-hidden="true" />;
      case "f":
        return <span className="plans-settings__facebook-mark" aria-hidden="true">f</span>;
      case "wix":
        return <FaWix aria-hidden="true" />;
      case "woo":
        return <FaWordpress aria-hidden="true" />;
      case "hub":
        return <LuPackageSearch aria-hidden="true" />;
      default:
        return name?.slice(0, 2)?.toUpperCase() ?? "?";
    }
  })();

  return (
    <span
      className={`plans-settings__brand plans-settings__brand--${logo}`}
      aria-label={`${name} logo`}
      title={name}
    >
      {icon}
    </span>
  );
}

const staticPlanCards = [
  {
    id: "shopify-plan",
    name: "Shopify",
    logo: "shop",
    copy: "All-in-one dropshipping automation for Shopify stores — listings, pricing, and orders.",
    primaryAction: "Browse Plans",
    features: ["Bulk import", "Smart pricing", "Order sync"],
  },
  {
    id: "amazon-plan",
    name: "Amazon",
    logo: "a",
    copy: "Automate listings, stock monitoring, and fulfillment workflows on Amazon.",
    primaryAction: "Browse Plans",
    features: ["Listing automation", "Stock alerts", "FBA ready"],
  },
  {
    id: "facebook-plan",
    name: "Facebook",
    logo: "f",
    copy: "Scale Facebook Marketplace sales with automated product and order management.",
    primaryAction: "Browse Plans",
    features: ["Fast listing", "Auto messages", "Insights"],
  },
  {
    id: "wix-plan",
    name: "Wix",
    logo: "wix",
    copy: "Grow your Wix store with automated imports, pricing rules, and order handling.",
    primaryAction: "Browse Plans",
    features: ["One-click import", "Templates", "Analytics"],
  },
  {
    id: "woocommerce-plan",
    name: "WooCommerce",
    logo: "woo",
    copy: "Optimize WooCommerce listings, images, pricing, and inventory from one hub.",
    primaryAction: "Browse Plans",
    features: ["Image tools", "Bulk edit", "Monitoring"],
  },
];

const addOnIconMap = {
  "finding-hub": LuPackageSearch,
  "orders-processor": LuZap,
  "ai-credits": LuSparkles,
};

const settingsAddOns = [
  {
    id: "finding-hub",
    title: "Product Finding Hub",
    copy: "Discover proven best-sellers with sales analytics and import-ready product data.",
    linkLabel: "Learn more",
    actionLabel: "Enable",
    footerLink: "See how it works",
    accent: "amber",
  },
  {
    id: "orders-processor",
    title: "Orders Processor",
    copy: "Automate fulfillment steps and reduce manual work on every customer order.",
    linkLabel: "Learn more",
    actionLabel: "Cancel",
    footerLink: "See how it works",
    price: "$9.90/mo",
    startedOn: "Started Apr 15, 2026",
    tag: "Active",
    active: true,
    accent: "green",
  },
  {
    id: "ai-credits",
    title: "AI Credits",
    copy: "Generate studio-grade product photos, lifestyle images, and marketing content powered by OpenAI.",
    linkLabel: "Open AI Studio",
    actionLabel: "Buy Credits",
    footerLink: "View packages",
    accent: "purple",
    isAiCredits: true,
  },
];


const zipRotations = [
  { zipcode: "10001", city: "New York", state: "NY", country: "US" },
  { zipcode: "90210", city: "Beverly Hills", state: "CA", country: "US" },
  { zipcode: "19801", city: "Wilmington", state: "DE", country: "US" },
  { zipcode: "2042", city: "Newtown", state: "NSW", country: "AU" },
  { zipcode: "2000", city: "Sydney", state: "NSW", country: "AU" },
];

const countryOptions = [
  { value: "US", label: "United States" },
  { value: "AU", label: "Australia" },
  { value: "GB", label: "United Kingdom" },
  { value: "CA", label: "Canada" },
];

function mapStoredCountry(country) {
  if (!country) return "US";
  if (country.length === 2) return country.toUpperCase();
  const names = {
    Australia: "AU",
    "United States": "US",
    "United Kingdom": "GB",
    Canada: "CA",
  };
  return names[country] ?? "US";
}
const shippingMethodOptions = [
  "Cheapest with tracking",
  "Fastest delivery",
  "Economy shipping",
  "Express courier",
];
const templateOptions = [
  "Select default template",
  "Aussie Essentials",
  "Marketplace Growth",
  "High Margin Template",
];
const policyPlaceholderOption = { value: "", label: "Select a policy" };

function countryToEbaySiteId(country) {
  const normalized = String(country ?? "US").trim().toUpperCase();
  const map = {
    US: "EBAY_US",
    AU: "EBAY_AU",
    UK: "EBAY_GB",
    GB: "EBAY_GB",
    DE: "EBAY_DE",
    CA: "EBAY_CA",
    FR: "EBAY_FR",
    IT: "EBAY_IT",
    ES: "EBAY_ES",
  };

  return map[normalized] ?? `EBAY_${normalized}`;
}

function mapPolicyOptions(options = []) {
  if (!Array.isArray(options) || !options.length) {
    return [policyPlaceholderOption];
  }

  return [
    policyPlaceholderOption,
    ...options.map((option) => ({
      value: option.id,
      label: option.name,
    })),
  ];
}
const shippedStatusOptions = [
  "Shipped Status",
  "Marked as shipped",
  "Tracking uploaded",
  "Completed",
];
const pricingAutomationOptions = [
  "No automation",
  "Low margin safeguard",
  "Fixed markup automation",
  "Category based automation",
];
const weightUnitOptions = ["Lb", "Kg", "Oz", "G"];

const advancedListerColumns = [
  [
    { key: "allowDuplicates", label: "Allow Duplicates" },
    { key: "uploadVariations", label: "Upload Variations" },
    { key: "applyWatermark", label: "Apply Watermark" },
    { key: "duplicateMainImage", label: "Duplicate Main Image up to 12" },
    { key: "allowBlockedKeywords", label: "Allow Vero/Blocked Keywords" },
  ],
  [
    { key: "allowOosVariations", label: "Allow OOS Variations" },
    { key: "capitalizeTitle", label: "Capitalize Title" },
    { key: "autofillBrand", label: "Autofill Brand" },
    { key: "splitVariants", label: "Split Variants into Products" },
    { key: "privateListing", label: "Private Listing" },
  ],
];

const monitoringToggleOptions = [
  { key: "stockMonitoring", label: "Stock Monitoring" },
  { key: "priceMonitoring", label: "Price Monitoring" },
];

function formatAud(value) {
  const numericValue = Number.isFinite(value) ? value : 0;
  const precision = Number.isInteger(numericValue) ? 0 : 2;
  return `$${numericValue.toFixed(precision)}`;
}

function parseNumericValue(value) {
  const numericValue = Number.parseFloat(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(numericValue) ? numericValue : 0;
}

function createInitialOrdersMessages() {
  return [
    {
      id: "gift-message",
      title: "Gift Message",
      message: "Thank you for buying from us!",
      enabled: true,
    },
    {
      id: "feedback",
      title: "Feedback",
      message: "An exceptionally first-rate buyer. We can't wait to do business with you again!",
      enabled: false,
    },
    {
      id: "order-placed",
      title: "Order was placed",
      message:
        "Dear {{ buyer_first_name }}, Your order is being processed and will be shipped soon. We will add a Tracking Number for your order as soon as it gets shipped, so you can track the delivery progress. Once your item arrives in satisfactory condition, please leave positive feedback and five stars for us.",
      enabled: false,
    },
    {
      id: "tracking-available",
      title: "Tracking number available",
      message:
        "Dear {{ buyer_first_name }}, Your package is on its way! The tracking number is updated on your order details. The tracking carrier is {{ shipping_carrier }}, and the tracking number is {{ tracking_number }}. It will arrive soon. Thank you for your patience!",
      enabled: false,
    },
    {
      id: "order-delivered",
      title: "Order was delivered",
      message:
        "Dear {{ buyer_first_name }}, Thank you for buying from us. We hope your package was delivered successfully and in satisfactory condition. If there are any issues with your order, please let us know and we will be happy to help. Thank you once again and have a great day!",
      enabled: false,
    },
  ];
}

function createInitialSupplierSettings() {
  return {
    lister: {
      defaultQuantity: "5",
      itemCountry: "US",
      zipcode: "",
      city: "",
      state: "",
      shippingMethod: "Cheapest with tracking",
      defaultTemplate: "Select default template",
      blockedKeywords: "",
      useDynamicPolicies: false,
      paymentPolicyId: "",
      shippingPolicyId: "",
      returnPolicyId: "",
      paymentPolicy: "",
      shippingPolicy: "",
      returnPolicy: "",
      advanced: {
        allowDuplicates: false,
        uploadVariations: true,
        applyWatermark: false,
        duplicateMainImage: true,
        allowBlockedKeywords: true,
        allowOosVariations: true,
        capitalizeTitle: true,
        autofillBrand: false,
        splitVariants: false,
        privateListing: false,
      },
      monitoring: {
        stockMonitoring: true,
        priceMonitoring: true,
      },
      aiOptimization: {
        aiTitle: false,
        aiDescription: false,
      },
      itemSpecifics: [],
    },
    pricing: {
      productCost: "",
      feesPercent: "0",
      fixedFeeAmount: "0",
      additionalProfitPercent: "0",
      additionalProfitAmount: "0",
      defaultAutomation: "No automation",
      minimumProfit: "0",
      dynamicProfit: false,
      setPriceCentsValue: false,
      includeShippingPrice: true,
    },
    orders: {
      overridePhoneNumber: false,
      autoDeliver: false,
      shippedStatus: "Shipped Status",
      maximumPurchasePrice: "500",
      maximumLoss: "5",
      messages: createInitialOrdersMessages(),
    },
    general: {
      defaultWeightUnit: "Lb",
      automaticSkuFilling: false,
      minimumProductQuantity: "1",
      maximumShippingDays: "40",
    },
  };
}

function createSupplierFromOption(option) {
  return buildSupplierProfile(option.platform, option.country, createInitialSupplierSettings);
}

function createSupplier(template) {
  if (template?.platform && template?.country) {
    return createSupplierFromOption(template);
  }

  return {
    ...template,
    settings: createInitialSupplierSettings(),
  };
}

function createInitialSuppliers() {
  return [];
}

function SettingsHelpBadge() {
  return (
    <span className="marketplace-settings__help-badge" aria-hidden="true">
      ?
    </span>
  );
}

function SettingsField({ label, required = false, help = false, className = "", children }) {
  return (
    <label className={`marketplace-settings__field ${className}`}>
      <span className="marketplace-settings__field-label">
        {required ? <span className="marketplace-settings__required">*</span> : null}
        <span>{label}</span>
        {help ? <SettingsHelpBadge /> : null}
      </span>
      {children}
    </label>
  );
}

function SettingsSelect({ value, options, onChange, disabled = false }) {
  return (
    <span className="marketplace-settings__select-wrap">
      <select
        className="marketplace-settings__control"
        value={value}
        onChange={onChange}
        disabled={disabled}
      >
        {options.map((option) => {
          const optionValue = typeof option === "object" ? option.value : option;
          const optionLabel = typeof option === "object" ? option.label : option;
          return (
            <option key={optionValue} value={optionValue}>
              {optionLabel}
            </option>
          );
        })}
      </select>
      <LuChevronDown />
    </span>
  );
}

function SettingsInput({ type = "text", value, onChange, placeholder = "" }) {
  return (
    <input
      className="marketplace-settings__control"
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
    />
  );
}

function coerceBoolFlag(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "true" || normalized === "1" || normalized === "yes" || normalized === "on";
  }
  return false;
}

function mergeOrdersMessages(remoteMessages, fallbackMessages) {
  if (!Array.isArray(remoteMessages) || remoteMessages.length === 0) {
    return fallbackMessages;
  }

  const normalized = remoteMessages.map((msg) => ({
    ...msg,
    enabled: coerceBoolFlag(msg?.enabled),
  }));
  const seen = new Set(normalized.map((msg) => msg.id));

  for (const baseMsg of fallbackMessages) {
    if (!seen.has(baseMsg.id)) {
      normalized.push(baseMsg);
    }
  }

  return normalized;
}

function SettingsSwitch({ checked, onChange, children, compact = false, disabled = false }) {
  const isChecked = coerceBoolFlag(checked);
  return (
    <label
      className={`marketplace-settings__switch-row ${compact ? "marketplace-settings__switch-row--compact" : ""}`}
      style={disabled ? { opacity: 0.6, cursor: "not-allowed" } : undefined}
    >
      <span className={`marketplace-settings__switch ${isChecked ? "marketplace-settings__switch--checked" : ""}`}>
        <input
          type="checkbox"
          checked={isChecked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="marketplace-settings__switch-track">
          <span className="marketplace-settings__switch-thumb" />
        </span>
      </span>
      {children ? <span className="marketplace-settings__switch-copy">{children}</span> : null}
    </label>
  );
}

function SettingsCheckbox({ checked, onChange, children }) {
  return (
    <label className="marketplace-settings__checkbox">
      <span className={`marketplace-settings__checkbox-box ${checked ? "marketplace-settings__checkbox-box--checked" : ""}`}>
        <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
        <span>✓</span>
      </span>
      <span className="marketplace-settings__checkbox-label">
        <span>{children}</span>
        <SettingsHelpBadge />
      </span>
    </label>
  );
}

function SettingsPlaceholder({ title }) {
  return (
    <div className="marketplace-settings__placeholder card-wrapper">
      <h2>{title}</h2>
      <p>Coming soon — we&apos;re working on something like this.</p>
    </div>
  );
}

function buildPricingSummary(pricing) {
  const productCost = parseNumericValue(pricing.productCost);
  const percentFee = (productCost * parseNumericValue(pricing.feesPercent)) / 100;
  const fixedFee = parseNumericValue(pricing.fixedFeeAmount);
  const percentProfit = (productCost * parseNumericValue(pricing.additionalProfitPercent)) / 100;
  const directProfit = parseNumericValue(pricing.additionalProfitAmount);
  let profit = percentProfit + directProfit;

  if (pricing.dynamicProfit) {
    profit = Math.max(profit, parseNumericValue(pricing.minimumProfit));
  }

  const totalFees = percentFee + fixedFee;
  const totalPrice = productCost + totalFees + profit;
  const safeTotal = totalPrice > 0 ? totalPrice : 1;
  const productWidth = `${Math.max((productCost / safeTotal) * 100, productCost ? 12 : 0)}%`;
  const profitWidth = `${Math.max((profit / safeTotal) * 100, profit ? 10 : 0)}%`;

  return {
    productCost,
    percentFee,
    fixedFee,
    profit,
    totalPrice,
    productWidth,
    profitWidth,
  };
}

export default function MarketplaceSettingsPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { search } = useLocation();
  const ebayConnections        = useSelector(selectEbayConnections);
  const ebayStoresLimit        = useSelector(selectEbayStoresLimit);
  const ebayStoresCount        = useSelector(selectEbayStoresCount);
  const ebayLinkedStoresCount  = useSelector(selectEbayLinkedStoresCount);
  const ebayLinkedStores       = useSelector(selectEbayLinkedStores);
  const ebayCanConnectNew      = useSelector(selectEbayCanConnectNew);
  const ebayQuotaBreached      = useSelector(selectEbayQuotaBreached);
  const ebayConnectionsLoading = useSelector(selectEbayConnectionsLoading);
  const ebaySyncingIds         = useSelector(selectEbaySyncingIds);
  const user                   = useSelector(selectUser);

  const visiblePrimaryTabs = useMemo(() => {
    if (user?.role === "va" || Boolean(user?.parent_id)) {
      return settingsPrimaryTabs.filter((t) => t !== "VAs" && t !== "Account & Billing");
    }
    return settingsPrimaryTabs;
  }, [user]);

  const initialTab = useMemo(() => {
    const tab = new URLSearchParams(search).get("tab");
    if (tab === "store") return "Store Settings";
    if (tab === "supplier") return "Supplier Settings";
    if (tab === "buyer-accounts" || tab === "buyer" || tab === "buyer_accounts") return "Buyer Accounts";
    if (tab === "billing") return "Account & Billing";
    if (tab === "templates") return "Templates";
    if (tab === "plans") return "Plans & Add-ons";
    return "Store Settings";
  }, [search]);

  const [activePrimaryTab, setActivePrimaryTab] = useState(initialTab);
  const [activeInnerTab, setActiveInnerTab] = useState("Lister");

  useEffect(() => {
    const tab = new URLSearchParams(search).get("tab");
    const inner = new URLSearchParams(search).get("inner");
    if (tab === "store") {
      setActivePrimaryTab("Store Settings");
    } else if (tab === "supplier") {
      setActivePrimaryTab("Supplier Settings");
    } else if (tab === "buyer-accounts" || tab === "buyer" || tab === "buyer_accounts") {
      setActivePrimaryTab("Buyer Accounts");
    } else if (tab === "billing") {
      setActivePrimaryTab("Account & Billing");
    } else if (tab === "templates") {
      setActivePrimaryTab("Templates");
    } else if (tab === "plans") {
      setActivePrimaryTab("Plans & Add-ons");
    }
    if (inner === "lister") {
      setActivePrimaryTab("Supplier Settings");
      setActiveInnerTab("Lister");
    }
  }, [search]);
  const primaryEbayConnection = ebayConnections.find((c) => c.is_primary) ?? ebayConnections[0] ?? null;
  const [suppliers, setSuppliers] = useState(createInitialSuppliers);
  const [activeSupplierId, setActiveSupplierId] = useState("");
  const [switchingSupplierId, setSwitchingSupplierId] = useState("");
  const [itemSpecificDraft, setItemSpecificDraft] = useState({ name: "", description: "" });
  const [editAllItemSpecifics, setEditAllItemSpecifics] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState("");
  const [messageDraft, setMessageDraft] = useState("");
  const [togglingMessageId, setTogglingMessageId] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const [connectEbayModalOpen, setConnectEbayModalOpen] = useState(false);
  const [ebaySiteId, setEbaySiteId] = useState("EBAY_US");
  const [ebayConnecting, setEbayConnecting] = useState(false);
  const [ebayCompleting, setEbayCompleting] = useState(false);
  const [ebayPasteUrl, setEbayPasteUrl] = useState("");
  const [buyerAccounts, setBuyerAccounts] = useState([]);
  const [buyerAccountsLoading, setBuyerAccountsLoading] = useState(true);
  const [buyerAccountConnecting, setBuyerAccountConnecting] = useState(false);
  const [editingBuyerAccountId, setEditingBuyerAccountId] = useState("");
  const [buyerAccountNicknameDraft, setBuyerAccountNicknameDraft] = useState("");
  const [savingBuyerAccountId, setSavingBuyerAccountId] = useState("");
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [paymentHistory, setPaymentHistory] = useState([]);
  const [sendingInvoiceId, setSendingInvoiceId] = useState(null);
  const [currentSubscription, setCurrentSubscription] = useState(null);
  const [addOns, setAddOns] = useState(settingsAddOns);
  const [addOnTermsTarget, setAddOnTermsTarget] = useState(null);
  const [aiCreditsModalOpen, setAiCreditsModalOpen] = useState(false);
  const [aiConfig, setAiConfig] = useState(() => normalizeAiConfig());
  const [purchaseAddonTarget, setPurchaseAddonTarget] = useState(null);
  const [cancelAddonTarget, setCancelAddonTarget] = useState(null);
  const [cancelingAddon, setCancelingAddon] = useState(false);
  const [confirmingAddonReturn, setConfirmingAddonReturn] = useState(false);
  const [syncingShipFrom, setSyncingShipFrom] = useState(false);
  const addonConfirmHandledRef = useRef("");

  // Platform Add-ons Pricing from Super Admin Settings
  const [addonPricing, setAddonPricing] = useState({
    order_processing: {
      enabled: true,
      price_per_order: 0.30,
      monthly_unlimited_price: 29.99,
      included_free_orders: 0,
      billing_mode: "per_order",
      description: "Automated 1-click & bulk AliExpress order fulfillment, address formatting, and tracking synchronization.",
    },
    sourcing_requests: {
      enabled: true,
      price_per_request: 1.50,
      included_free_monthly: 5,
      bulk_pack_5_price: 6.00,
      bulk_pack_10_price: 10.00,
      description: "Get dedicated agent sourcing quotes from verified factory suppliers with guaranteed 24-48h turnaround.",
    },
    auto_tracking: {
      enabled: true,
      price_per_order: 0.05,
      description: "Automated tracking number retrieval and instant update to eBay buyers.",
    },
    trending_products: {
      key: "trending_products",
      title: "Trending Products",
      curated_type: "trending",
      enabled: true,
      price: 14.99,
      billing_mode: "monthly",
      description: "Unlock daily winning & trending product feeds curated by AutoDS market research analysts.",
      entitled: false,
      is_free: false,
      subscription: null,
    },
    hand_picked_products: {
      key: "hand_picked_products",
      title: "Hand-Picked Products",
      curated_type: "hand_picked",
      enabled: true,
      price: 19.99,
      billing_mode: "monthly",
      description: "Access hand-picked high-margin winning products with verified supplier links and profit potential.",
      entitled: false,
      is_free: false,
      subscription: null,
    },
  });
  const [addonPricingLoading, setAddonPricingLoading] = useState(false);

  // Virtual Assistants (VAs) State
  const [vas, setVas] = useState([]);
  const [vasLoading, setVasLoading] = useState(false);
  const [vaModalOpen, setVaModalOpen] = useState(false);
  const [editingVa, setEditingVa] = useState(null);
  const [vaFormData, setVaFormData] = useState({
    name: "",
    email: "",
    password: "",
    modules: ["products", "orders"],
    is_active: true,
  });
  const [showVaPassword, setShowVaPassword] = useState(false);
  const [vaSaving, setVaSaving] = useState(false);
  const [vaDeletingId, setVaDeletingId] = useState(null);
  const [paypalEmail, setPaypalEmail] = useState("");
  const [showAddPayment, setShowAddPayment] = useState(false);
  const [addingPayment, setAddingPayment] = useState(false);
  const [accountSettings, setAccountSettings] = useState(null);
  const [ebayPolicyOptions, setEbayPolicyOptions] = useState({
    payment: [policyPlaceholderOption],
    shipping: [policyPlaceholderOption],
    return: [policyPlaceholderOption],
  });
  const [ebayPoliciesLoading, setEbayPoliciesLoading] = useState(false);
  const [templateCatalog, setTemplateCatalog] = useState({ custom: [], default_id: "" });
  const oauthTabRef = useRef(null);

  useEffect(() => {
    if (!saveNotice) {
      return undefined;
    }

    const timeoutId = window.setTimeout(() => {
      setSaveNotice("");
    }, 2400);

    return () => window.clearTimeout(timeoutId);
  }, [saveNotice]);

  useEffect(() => {
    setEditingMessageId("");
    setMessageDraft("");
    setItemSpecificDraft({ name: "", description: "" });
    setEditAllItemSpecifics(false);
  }, [activeInnerTab, activePrimaryTab, activeSupplierId]);

  // ─── eBay connection status ───────────────────────────────────────────────────
  useEffect(() => {
    dispatch(fetchEbayStatus());

    getAccountSettings()
      .then((res) => {
        const remote = res.data?.settings ?? {};
        setAccountSettings(remote);
        if (remote.suppliers?.length) {
          const normalized = normalizeSuppliersFromApi(remote.suppliers, createInitialSupplierSettings).map(
            (supplier) =>
              remote.ebay
                ? {
                    ...supplier,
                    settings: {
                      ...supplier.settings,
                      lister: {
                        ...supplier.settings.lister,
                        paymentPolicyId:
                          remote.ebay.payment_policy_id ?? supplier.settings.lister.paymentPolicyId ?? "",
                        shippingPolicyId:
                          remote.ebay.fulfillment_policy_id ?? supplier.settings.lister.shippingPolicyId ?? "",
                        returnPolicyId:
                          remote.ebay.return_policy_id ?? supplier.settings.lister.returnPolicyId ?? "",
                      },
                    },
                  }
                : supplier,
          );
          setSuppliers(normalized);
          setActiveSupplierId((current) => current || normalized[0]?.id || "");
        }
        if (remote.lister) {
          setSuppliers((prev) =>
            prev.map((supplier) => ({
              ...supplier,
              settings: {
                ...supplier.settings,
                lister: {
                  ...supplier.settings.lister,
                  defaultQuantity: String(remote.lister.default_quantity ?? supplier.settings.lister.defaultQuantity),
                  itemCountry: mapStoredCountry(remote.lister.country),
                  zipcode: remote.lister.zipcode ?? supplier.settings.lister.zipcode,
                  city: remote.lister.city ?? supplier.settings.lister.city,
                  state: remote.lister.state ?? supplier.settings.lister.state ?? "",
                  shippingMethod: remote.lister.shipping_method ?? supplier.settings.lister.shippingMethod,
                  defaultTemplate: remote.lister.template ?? supplier.settings.lister.defaultTemplate,
                  blockedKeywords: remote.lister.blocked_keywords ?? remote.lister.blockedKeywords ?? supplier.settings.lister.blockedKeywords ?? "",
                },
              },
            })),
          );
        }
        if (remote.pricing) {
          setSuppliers((prev) =>
            prev.map((supplier) => ({
              ...supplier,
              settings: {
                ...supplier.settings,
                pricing: {
                  ...supplier.settings.pricing,
                  feesPercent: String(remote.pricing.fees_percent ?? supplier.settings.pricing.feesPercent),
                  fixedFeeAmount: String(remote.pricing.fixed_fees ?? supplier.settings.pricing.fixedFeeAmount),
                  additionalProfitPercent: String(
                    remote.pricing.profit_percent ?? supplier.settings.pricing.additionalProfitPercent,
                  ),
                  additionalProfitAmount: String(
                    remote.pricing.profit_amount ?? supplier.settings.pricing.additionalProfitAmount,
                  ),
                  minimumProfit: String(remote.pricing.minimum_profit ?? supplier.settings.pricing.minimumProfit),
                  dynamicProfit: remote.pricing.dynamic_profit ?? supplier.settings.pricing.dynamicProfit,
                  setPriceCentsValue: remote.pricing.round_price_cents ?? supplier.settings.pricing.setPriceCentsValue,
                  includeShippingPrice:
                    remote.pricing.include_shipping_price ?? supplier.settings.pricing.includeShippingPrice,
                  defaultAutomation:
                    remote.pricing.default_automation ?? supplier.settings.pricing.defaultAutomation,
                },
              },
            })),
          );
        }
        if (remote.orders) {
          setSuppliers((prev) =>
            prev.map((supplier) => ({
              ...supplier,
              settings: {
                ...supplier.settings,
                orders: {
                  ...supplier.settings.orders,
                  autoDeliver: remote.orders.auto_deliver ?? supplier.settings.orders.autoDeliver,
                  shippedStatus: remote.orders.shipped_status ?? supplier.settings.orders.shippedStatus,
                  maximumPurchasePrice: String(
                    remote.orders.maximum_purchase_price ?? supplier.settings.orders.maximumPurchasePrice,
                  ),
                  maximumLoss: String(
                    remote.orders.maximum_loss ?? supplier.settings.orders.maximumLoss,
                  ),
                  messages: mergeOrdersMessages(
                    remote.orders.messages,
                    supplier.settings.orders.messages,
                  ),
                },
              },
            })),
          );
        }
        if (remote.templates) {
          setTemplateCatalog({
            custom: remote.templates.custom ?? [],
            default_id: remote.templates.default_id ?? "",
          });
        }
      })
      .catch(() => {});

    getPaymentMethods().then((res) => setPaymentMethods(res.data?.payment_methods ?? [])).catch(() => {});
    getPaymentHistory().then((res) => setPaymentHistory(res.data?.data ?? [])).catch(() => {});
    getCurrentPlan().then((res) => setCurrentSubscription(res.data)).catch(() => {});
    getAddonPricing()
      .then((res) => {
        if (res.data?.addons) {
          setAddonPricing(res.data.addons);
        }
      })
      .catch(() => {});
    getAiConfig()
      .then((res) => {
        if (res.data) {
          setAiConfig(normalizeAiConfig(res.data));
        }
      })
      .catch(() => {});
  }, [dispatch]);

  const refreshAddonPricing = async (silent = false) => {
    if (!silent) setAddonPricingLoading(true);
    try {
      const res = await getAddonPricing();
      if (res.data?.addons) {
        setAddonPricing(res.data.addons);
      }
    } catch {
      // keep existing fallback catalog
    } finally {
      if (!silent) setAddonPricingLoading(false);
    }
  };

  useEffect(() => {
    if (activePrimaryTab === "Plans & Add-ons") {
      refreshAddonPricing(false);
      getPaymentHistory().then((res) => setPaymentHistory(res.data?.data ?? [])).catch(() => {});
      getAiConfig().then((res) => { if (res.data) setAiConfig(normalizeAiConfig(res.data)); }).catch(() => {});
      getCurrentPlan().then((res) => setCurrentSubscription(res.data)).catch(() => {});
    }
    if (activePrimaryTab === "Account & Billing") {
      getCurrentPlan().then((res) => setCurrentSubscription(res.data)).catch(() => {});
    }
    if (activePrimaryTab === "VAs") {
      loadVAs();
    }
  }, [activePrimaryTab]);

  useEffect(() => {
    const refreshAiConfig = () => {
      getAiConfig()
        .then((res) => {
          if (res.data) {
            setAiConfig(normalizeAiConfig(res.data));
          }
        })
        .catch(() => {});
    };
    const handleStorageAi = (event) => {
      if (event.key === "autods_ai_config_updated_at") {
        refreshAiConfig();
      }
    };
    window.addEventListener("autods_refresh_ai_config", refreshAiConfig);
    window.addEventListener("ai_credits_updated", refreshAiConfig);
    window.addEventListener("focus", refreshAiConfig);
    window.addEventListener("storage", handleStorageAi);
    return () => {
      window.removeEventListener("autods_refresh_ai_config", refreshAiConfig);
      window.removeEventListener("ai_credits_updated", refreshAiConfig);
      window.removeEventListener("focus", refreshAiConfig);
      window.removeEventListener("storage", handleStorageAi);
    };
  }, []);

  useEffect(() => {
    const handleAddonRefresh = () => {
      refreshAddonPricing(true);
      getPaymentHistory().then((res) => setPaymentHistory(res.data?.data ?? [])).catch(() => {});
    };
    const handleStorage = (event) => {
      if (event.key === "autods_addon_updated_at") {
        handleAddonRefresh();
      }
    };
    window.addEventListener("autods_refresh_addons", handleAddonRefresh);
    window.addEventListener("focus", handleAddonRefresh);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("autods_refresh_addons", handleAddonRefresh);
      window.removeEventListener("focus", handleAddonRefresh);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  useEffect(() => {
    const refreshCurrentPlan = () => {
      getCurrentPlan()
        .then((res) => {
          if (res.data) setCurrentSubscription(res.data);
        })
        .catch(() => {});
    };
    window.addEventListener("autods_refresh_quota", refreshCurrentPlan);
    window.addEventListener("autods_refresh_addons", refreshCurrentPlan);
    return () => {
      window.removeEventListener("autods_refresh_quota", refreshCurrentPlan);
      window.removeEventListener("autods_refresh_addons", refreshCurrentPlan);
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(search);
    const addonKey = params.get("addon_key");
    const success = params.get("success");
    const canceled = params.get("canceled");
    const provider = params.get("provider");
    const sessionId = params.get("session_id");
    const paypalToken = params.get("token") || params.get("order_id");

    if (!addonKey || (!success && !canceled)) {
      return;
    }

    const handledSignature = `${addonKey}:${success || ""}:${canceled || ""}:${provider || ""}:${sessionId || paypalToken || ""}`;
    if (addonConfirmHandledRef.current === handledSignature) {
      return;
    }
    addonConfirmHandledRef.current = handledSignature;

    setActivePrimaryTab("Plans & Add-ons");

    if (canceled) {
      toast.info("Add-on checkout was canceled.");
      navigate("/settings?tab=plans", { replace: true });
      return;
    }

    if (success) {
      setConfirmingAddonReturn(true);

      const confirmCall =
        provider === "paypal" && paypalToken
          ? confirmAddonPayPal({ order_id: paypalToken })
          : sessionId
            ? confirmAddonStripe({ session_id: sessionId })
            : Promise.reject(new Error("Missing payment session reference."));

      confirmCall
        .then(async (res) => {
          toast.success(res.data?.message || "Add-on activated successfully!");
          await refreshAddonPricing(true);
          getPaymentHistory().then((h) => setPaymentHistory(h.data?.data ?? [])).catch(() => {});
          window.dispatchEvent(new CustomEvent("autods_refresh_addons"));
          try {
            localStorage.setItem("autods_addon_updated_at", String(Date.now()));
          } catch { /* ignore storage errors */ }
        })
        .catch((err) => {
          toast.error(
            err.response?.data?.error ||
              err.response?.data?.message ||
              err.message ||
              "Could not verify add-on payment."
          );
        })
        .finally(() => {
          setConfirmingAddonReturn(false);
          navigate("/settings?tab=plans", { replace: true });
        });
    }
  }, [search, navigate]);

  const loadVAs = () => {
    setVasLoading(true);
    getVirtualAssistants()
      .then((res) => {
        setVas(res.data?.vas ?? []);
      })
      .catch((err) => {
        toast.error(err.response?.data?.message ?? "Failed to load Virtual Assistants.");
      })
      .finally(() => setVasLoading(false));
  };

  const handleOpenAddVa = () => {
    setEditingVa(null);
    setVaFormData({
      name: "",
      email: "",
      password: "",
      modules: ["products", "orders"],
      is_active: true,
    });
    setShowVaPassword(false);
    setVaModalOpen(true);
  };

  const handleOpenEditVa = (va) => {
    setEditingVa(va);
    setVaFormData({
      name: va.name || "",
      email: va.email || "",
      password: "",
      modules: Array.isArray(va.admin_modules) ? va.admin_modules : [],
      is_active: Boolean(va.is_active),
    });
    setShowVaPassword(false);
    setVaModalOpen(true);
  };

  const handleToggleVaModule = (moduleId) => {
    setVaFormData((prev) => {
      const exists = prev.modules.includes(moduleId);
      return {
        ...prev,
        modules: exists
          ? prev.modules.filter((id) => id !== moduleId)
          : [...prev.modules, moduleId],
      };
    });
  };

  const handleSelectAllVaModules = () => {
    setVaFormData((prev) => ({
      ...prev,
      modules: VA_MODULES.map((m) => m.id),
    }));
  };

  const handleDeselectAllVaModules = () => {
    setVaFormData((prev) => ({
      ...prev,
      modules: [],
    }));
  };

  const handleSaveVa = async (e) => {
    e.preventDefault();
    if (!vaFormData.name.trim()) {
      toast.error("Please enter the assistant's name.");
      return;
    }
    if (!vaFormData.email.trim()) {
      toast.error("Please enter a valid email address.");
      return;
    }
    if (!editingVa && (!vaFormData.password || vaFormData.password.length < 6)) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    if (editingVa && vaFormData.password && vaFormData.password.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    if (vaFormData.modules.length === 0) {
      toast.error("Please select at least one module permission.");
      return;
    }

    setVaSaving(true);
    try {
      const payload = {
        name: vaFormData.name.trim(),
        email: vaFormData.email.trim(),
        modules: vaFormData.modules,
        is_active: vaFormData.is_active,
      };
      if (vaFormData.password.trim()) {
        payload.password = vaFormData.password.trim();
      }

      if (editingVa) {
        const res = await updateVirtualAssistant(editingVa.id, payload);
        toast.success(res.data?.message || "Virtual Assistant updated successfully.");
      } else {
        const res = await createVirtualAssistant(payload);
        toast.success(res.data?.message || "Virtual Assistant created successfully.");
      }
      setVaModalOpen(false);
      loadVAs();
    } catch (err) {
      toast.error(err.response?.data?.message ?? "Failed to save Virtual Assistant.");
    } finally {
      setVaSaving(false);
    }
  };

  const handleToggleVaStatus = async (va) => {
    try {
      await toggleVirtualAssistantStatus(va.id);
      setVas((prev) =>
        prev.map((item) => (item.id === va.id ? { ...item, is_active: !item.is_active } : item))
      );
      toast.success(`${va.name}'s account is now ${!va.is_active ? "Active" : "Disabled"}.`);
    } catch (err) {
      toast.error(err.response?.data?.message ?? "Failed to update status.");
    }
  };

  const handleDeleteVa = async (va) => {
    if (!window.confirm(`Are you sure you want to remove Virtual Assistant "${va.name}"? They will lose all access immediately.`)) {
      return;
    }
    setVaDeletingId(va.id);
    try {
      await deleteVirtualAssistant(va.id);
      setVas((prev) => prev.filter((item) => item.id !== va.id));
      toast.success(`Virtual Assistant ${va.name} removed.`);
    } catch (err) {
      toast.error(err.response?.data?.message ?? "Failed to remove Virtual Assistant.");
    } finally {
      setVaDeletingId(null);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(search);
    const ebay = params.get("ebay");
    const aliexpress = params.get("aliexpress");
    const reason = params.get("reason");

    if (ebay === "connected") {
      dispatch(fetchEbayStatus());
    } else if (ebay === "error") {
      toast.error(`eBay connection failed: ${reason ?? "Unknown error"}`);
    }

    if (aliexpress === "connected") {
      loadBuyerAccounts();
      toast.success("AliExpress account connected successfully!");
    } else if (aliexpress === "error") {
      toast.error(`AliExpress connection failed: ${reason ?? "Unknown error"}`);
    }
  }, [search, dispatch]);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.data?.type === "OAUTH_CALLBACK" && event.data?.platform === "aliexpress") {
        setBuyerAccountConnecting(false);
        loadBuyerAccounts();
      }
    };
    const handleStorage = (event) => {
      if (event.key === "autods_oauth_result") {
        setBuyerAccountConnecting(false);
        loadBuyerAccounts();
      }
    };
    window.addEventListener("message", handleMessage);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("message", handleMessage);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const startEbayOAuthFlow = async (chosenSiteId = ebaySiteId) => {
    try {
      setEbayConnecting(true);
      markOAuthReturnOrigin();

      const res = await getEbayAuthUrl(chosenSiteId);
      const tab = openOAuthTab(res.data.url);
      oauthTabRef.current = tab;

      if (!tab) {
        setEbayConnecting(false);
        toast.error("Your browser blocked the new tab. Allow popups for this site and try again.");
        return;
      }

      toast.info(
        `${OAUTH_TAB_HINT} If eBay only shows “Authorization successfully completed”, copy that page’s URL and use the box below.`,
        { autoClose: 10000 },
      );

      watchOAuthTab(tab, () => {
        setEbayConnecting(false);
        setConnectEbayModalOpen(false);
        dispatch(fetchEbayStatus());
      });
    } catch (err) {
      setEbayConnecting(false);
      const details = err.response?.data?.details;
      const message = err.response?.data?.error ?? "Failed to start eBay authorization.";
      toast.error(details?.length ? `${message} ${details.join(" ")}` : message);
    }
  };

  const connectEbay = () => setConnectEbayModalOpen(true);

  const finishEbayFromPastedUrl = async () => {
    const parsed = parseEbayOAuthUrl(ebayPasteUrl);
    if (!parsed || parsed.error) {
      toast.error(
        parsed?.error
          ?? "Paste the full URL from the eBay success tab (https://auth2.ebay.com/oauth2/ThirdPartyAuthSucessFailure?...).",
      );
      return;
    }

    setEbayCompleting(true);
    try {
      await completeEbayOAuth({ callback_url: ebayPasteUrl.trim(), site_id: ebaySiteId });
      setEbayPasteUrl("");
      toast.success("eBay account connected successfully!");
      dispatch(fetchEbayStatus());
    } catch (err) {
      toast.error(err.response?.data?.error ?? "Failed to complete eBay connection.");
    } finally {
      setEbayCompleting(false);
    }
  };

  const disconnectEbay = (id) => {
    if (!window.confirm('Disconnect this eBay account? Synced listings from it will remain in the database.')) return;
    dispatch(disconnectEbayAction(id));
  };

  const setPrimaryEbay = (id) => dispatch(setEbayPrimaryAction(id));

  const syncNow = (connectionId) => dispatch(syncEbayListingsAction(connectionId));

  const loadBuyerAccounts = () => {
    setBuyerAccountsLoading(true);
    return getBuyerAccounts()
      .then((res) => setBuyerAccounts(res.data?.accounts ?? []))
      .catch(() => setBuyerAccounts([]))
      .finally(() => setBuyerAccountsLoading(false));
  };

  useEffect(() => {
    loadBuyerAccounts();
  }, []);

  const connectBuyerAccount = async () => {
    try {
      setBuyerAccountConnecting(true);
      markOAuthReturnOrigin();

      const res = await getBuyerAccountAuthUrl();
      const tab = openOAuthTab(res.data.url);

      if (!tab) {
        setBuyerAccountConnecting(false);
        toast.error("Your browser blocked the new tab. Allow popups for this site and try again.");
        return;
      }

      toast.info(OAUTH_TAB_HINT, { autoClose: 8000 });

      watchOAuthTab(tab, () => {
        setBuyerAccountConnecting(false);
        loadBuyerAccounts();
      });
    } catch (err) {
      setBuyerAccountConnecting(false);
      toast.error(err.response?.data?.error ?? "Failed to start AliExpress authorization.");
    }
  };

  const startEditBuyerAccountNickname = (account) => {
    setEditingBuyerAccountId(account.id);
    setBuyerAccountNicknameDraft(account.nickname ?? "");
  };

  const saveBuyerAccountNickname = async (account) => {
    setSavingBuyerAccountId(account.id);
    try {
      await updateBuyerAccount(account.id, { nickname: buyerAccountNicknameDraft.trim() || null });
      toast.success("Buyer account updated.");
      setEditingBuyerAccountId("");
      setBuyerAccountNicknameDraft("");
      loadBuyerAccounts();
    } catch (err) {
      toast.error(err.response?.data?.error ?? "Could not update buyer account.");
    } finally {
      setSavingBuyerAccountId("");
    }
  };

  const toggleBuyerAccountMarketplace = async (account, siteId) => {
    const current = account.site_ids ?? [];
    const next = current.includes(siteId)
      ? current.filter((id) => id !== siteId)
      : [...current, siteId];

    setSavingBuyerAccountId(account.id);
    try {
      await updateBuyerAccount(account.id, { site_ids: next });
      loadBuyerAccounts();
    } catch (err) {
      toast.error(err.response?.data?.error ?? "Could not update marketplaces.");
    } finally {
      setSavingBuyerAccountId("");
    }
  };

  const removeBuyerAccount = (id) => {
    if (!window.confirm("Disconnect this buyer account? Orders already processed through it keep their history.")) return;

    disconnectBuyerAccount(id)
      .then(() => {
        toast.success("Buyer account disconnected.");
        loadBuyerAccounts();
      })
      .catch((err) => toast.error(err.response?.data?.error ?? "Could not disconnect buyer account."));
  };

  const templateSelectOptions = useMemo(() => {
    const names = allTemplates(templateCatalog.custom).map((template) => template.name);
    return ["Select default template", ...names];
  }, [templateCatalog.custom]);

  const handleSwitchSupplier = (supplierId) => {
    if (supplierId === activeSupplierId || switchingSupplierId) {
      return;
    }

    setSwitchingSupplierId(supplierId);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setActiveSupplierId(supplierId);
        setSwitchingSupplierId("");
      });
    });
  };

  const renderSupplierSidebar = () => (
    <aside className="marketplace-settings__sidebar">
      <div className="marketplace-settings__sidebar-field">
        <div className="marketplace-settings__supplier-label">Supplier Profiles</div>
        <div className="marketplace-settings__supplier-panel">
          <div className="marketplace-settings__supplier-list">
            {suppliers.length ? (
              suppliers.map((supplier) => (
                <div
                  className={`marketplace-settings__supplier-item ${activeSupplierId === supplier.id ? "marketplace-settings__supplier-item--active" : ""}`}
                  key={supplier.id}
                >
                  <button
                    type="button"
                    className="marketplace-settings__supplier-main"
                    onClick={() => handleSwitchSupplier(supplier.id)}
                    disabled={Boolean(switchingSupplierId)}
                  >
                    {switchingSupplierId === supplier.id ? (
                      <LuLoader className="spin-icon marketplace-settings__supplier-badge" />
                    ) : (
                      <span className="marketplace-settings__supplier-badge">{supplier.badge}</span>
                    )}
                    <span>{supplier.label}</span>
                  </button>
                  <button type="button" className="marketplace-settings__supplier-menu" aria-label={`${supplier.label} options`}>
                    <LuChevronDown />
                  </button>
                </div>
              ))
            ) : (
              <p style={{ margin: 0, padding: "12px 14px", color: "#6b7280", fontSize: 13, lineHeight: 1.5 }}>
                No supplier profiles yet. Import a product from Add Product to auto-create one (e.g. Walmart US).
              </p>
            )}
          </div>
        </div>
      </div>
    </aside>
  );

  const renderStoreSettingsTab = () => (
    <div className="marketplace-settings__store-settings card-wrapper">

      {/* ── eBay section ─────────────────────────────────────────────────────── */}
      {ebayConnections.length > 0 ? <ShipFromSetupNotice settings={accountSettings} /> : null}
      <div className="marketplace-settings__store-settings-header">
        <div className="marketplace-settings__ebay-header">
          <div className="marketplace-settings__ebay-header-copy">
            <h3>
              <span className="marketplace-settings__ebay-wordmark">
                <span style={{ color: "#E53238" }}>e</span>
                <span style={{ color: "#0064D2" }}>B</span>
                <span style={{ color: "#F5AF02" }}>a</span>
                <span style={{ color: "#86B817" }}>y</span>
              </span>
              Accounts
            </h3>
            <p>
              Connect multiple eBay seller accounts. Use the <em>Primary</em> badge to set which account is used by default.
            </p>
          </div>
          <button
            type="button"
            className="marketplace-settings__ebay-btn marketplace-settings__ebay-btn--connect"
            onClick={connectEbay}
            disabled={ebayConnecting}
          >
            {ebayConnecting ? <LuLoader className="spin-icon" /> : <LuLink />}
            <span>{ebayConnecting ? "Opening eBay…" : "Add eBay Account"}</span>
          </button>
        </div>
      </div>

      {/* Connected eBay accounts list */}
      {ebayConnectionsLoading ? (
        <div className="marketplace-settings__ebay-status marketplace-settings__ebay-status--loading" style={{ padding: "16px 0" }}>
          <LuLoader className="spin-icon" />
          <span>Checking connection status…</span>
        </div>
      ) : ebayConnections.length === 0 ? (
        <div className="marketplace-settings__ebay-empty-wrap">
          <div className="marketplace-settings__ebay-empty">
            <span className="marketplace-settings__ebay-empty-icon"><LuUnplug /></span>
            <strong>No eBay accounts connected</strong>
            <span>Click <em>Add eBay Account</em> to get started.</span>
          </div>

          <details className="marketplace-settings__ebay-help">
            <summary>
              Stuck on eBay “Authorization successfully completed”?
            </summary>
            <p>
              eBay did not redirect to Auto DS. Copy the <strong>full address bar URL</strong> from that eBay tab and paste it here, then click Complete connection.
            </p>
            <input
              className="marketplace-settings__control"
              type="text"
              value={ebayPasteUrl}
              onChange={(e) => setEbayPasteUrl(e.target.value)}
              placeholder="https://auth2.ebay.com/oauth2/ThirdPartyAuthSucessFailure?..."
            />
            <button
              type="button"
              className="marketplace-settings__ebay-btn marketplace-settings__ebay-btn--connect"
              onClick={finishEbayFromPastedUrl}
              disabled={ebayCompleting || !ebayPasteUrl.trim()}
            >
              {ebayCompleting ? <LuLoader className="spin-icon" /> : <LuLink />}
              <span>{ebayCompleting ? "Connecting…" : "Complete connection"}</span>
            </button>
          </details>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
          {ebayConnections.map((conn) => {
            const isSyncing = ebaySyncingIds.includes(conn.id);
            return (
              <div key={conn.id} className="marketplace-settings__ebay-card" style={{ background: conn.is_primary ? "#f0fdf4" : undefined, border: conn.is_primary ? "1px solid #bbf7d0" : undefined }}>
                <div className="marketplace-settings__ebay-info">
                  <div className="marketplace-settings__ebay-status marketplace-settings__ebay-status--connected">
                    <LuBadgeCheck />
                    <span>
                      <strong>{conn.ebay_username ?? "eBay Seller"}</strong>
                      {conn.is_primary && (
                        <span style={{ marginLeft: 8, fontSize: 11, background: "#065f46", color: "#fff", borderRadius: 4, padding: "1px 6px", fontWeight: 600 }}>
                          PRIMARY
                        </span>
                      )}
                    </span>
                  </div>
                  <p className="marketplace-settings__ebay-sub">
                    Marketplace:&nbsp;
                    <span style={{ fontWeight: 600, color: "#111827" }}>
                      {EBAY_MARKETPLACES.find((option) => option.value === (conn.site_id ?? "EBAY_US"))?.label ?? (conn.site_id ?? "United States — ebay.com")}
                    </span>
                    &nbsp;·&nbsp;
                    Connected: {conn.connected_at ? new Date(conn.connected_at).toLocaleDateString() : "—"}
                    {conn.granted_scope_count ? (
                      <>&nbsp;·&nbsp;Scopes: {conn.granted_scope_count}</>
                    ) : null}
                  </p>
                  {conn.needs_reauthorization ? (
                    <p style={{ margin: "8px 0 0", fontSize: 12, color: "#b45309", fontWeight: 600 }}>
                      Missing permissions (orders/inventory). Disconnect and reconnect, or click Reconnect to grant all scopes.
                    </p>
                  ) : null}
                </div>

                <div className="marketplace-settings__ebay-actions">
                  {!conn.is_primary && (
                    <button
                      type="button"
                      className="marketplace-settings__ebay-btn"
                      style={{ background: "#f3f4f6", color: "#374151" }}
                      onClick={() => setPrimaryEbay(conn.id)}
                    >
                      Set Primary
                    </button>
                  )}
                  <button
                    type="button"
                    className="marketplace-settings__ebay-btn marketplace-settings__ebay-btn--sync"
                    onClick={() => syncNow(conn.id)}
                    disabled={isSyncing}
                  >
                    {isSyncing ? <LuLoader className="spin-icon" /> : <LuRefreshCcw />}
                    <span>{isSyncing ? "Syncing…" : "Sync"}</span>
                  </button>
                  {conn.needs_reauthorization ? (
                    <button
                      type="button"
                      className="marketplace-settings__ebay-btn marketplace-settings__ebay-btn--connect"
                      onClick={() => startEbayOAuthFlow(conn.site_id ?? "EBAY_US")}
                    >
                      <LuLink />
                      <span>Reconnect</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="marketplace-settings__ebay-btn marketplace-settings__ebay-btn--disconnect"
                    onClick={() => disconnectEbay(conn.id)}
                  >
                    <LuUnplug />
                    <span>Disconnect</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const activeSupplier = suppliers.find((supplier) => supplier.id === activeSupplierId) || suppliers[0];
  const currentSettings = useMemo(() => {
    const base = activeSupplier?.settings || createInitialSupplierSettings();
    const remoteOrders = accountSettings?.orders;
    if (!remoteOrders) {
      return base;
    }

    return {
      ...base,
      orders: {
        ...base.orders,
        autoDeliver: activeSupplier ? base.orders.autoDeliver : (remoteOrders.auto_deliver ?? base.orders.autoDeliver),
        shippedStatus: activeSupplier ? base.orders.shippedStatus : (remoteOrders.shipped_status ?? base.orders.shippedStatus),
        maximumPurchasePrice: activeSupplier
          ? base.orders.maximumPurchasePrice
          : String(remoteOrders.maximum_purchase_price ?? base.orders.maximumPurchasePrice),
        maximumLoss: activeSupplier
          ? base.orders.maximumLoss
          : String(remoteOrders.maximum_loss ?? base.orders.maximumLoss),
        messages: activeSupplier
          ? mergeOrdersMessages(base.orders.messages, createInitialOrdersMessages())
          : mergeOrdersMessages(remoteOrders.messages, base.orders.messages),
      },
    };
  }, [activeSupplier, accountSettings]);
  const pricingSummary = buildPricingSummary(currentSettings.pricing);
  const editingMessage = currentSettings.orders.messages.find((message) => message.id === editingMessageId) || null;

  const resolveEbayConnectionForSupplier = (supplier) => {
    if (!ebayConnections.length) {
      return null;
    }

    if (!supplier) {
      return primaryEbayConnection;
    }

    const siteId = countryToEbaySiteId(supplier.country);

    return (
      ebayConnections.find((connection) => connection.site_id === siteId) ??
      primaryEbayConnection
    );
  };

  useEffect(() => {
    if (activePrimaryTab !== "Supplier Settings" || activeInnerTab !== "Lister") {
      return undefined;
    }

    const supplier = suppliers.find((row) => row.id === activeSupplierId) || suppliers[0];
    const connection = resolveEbayConnectionForSupplier(supplier);

    if (!connection?.id) {
      setEbayPolicyOptions({
        payment: [policyPlaceholderOption],
        shipping: [policyPlaceholderOption],
        return: [policyPlaceholderOption],
      });
      return undefined;
    }

    let cancelled = false;
    setEbayPoliciesLoading(true);

    getEbayPolicies(connection.id)
      .then((res) => {
        if (cancelled) {
          return;
        }

        const data = res.data ?? {};
        setEbayPolicyOptions({
          payment: mapPolicyOptions(data.payment_options),
          shipping: mapPolicyOptions(data.shipping_options),
          return: mapPolicyOptions(data.return_options),
        });
      })
      .catch((err) => {
        if (cancelled) {
          return;
        }

        toast.error(err.response?.data?.error ?? "Failed to load eBay policies.");
        setEbayPolicyOptions({
          payment: [policyPlaceholderOption],
          shipping: [policyPlaceholderOption],
          return: [policyPlaceholderOption],
        });
      })
      .finally(() => {
        if (!cancelled) {
          setEbayPoliciesLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activePrimaryTab, activeInnerTab, activeSupplierId, suppliers, ebayConnections, primaryEbayConnection]);

  const updateActiveSupplierSettings = (transformer) => {
    setSuppliers((currentSuppliers) =>
      currentSuppliers.map((supplier) =>
        supplier.id === activeSupplierId
          ? {
              ...supplier,
              settings: transformer(supplier.settings),
            }
          : supplier,
      ),
    );
  };

  const patchSection = (section, patch) => {
    updateActiveSupplierSettings((settings) => ({
      ...settings,
      [section]: {
        ...settings[section],
        ...patch,
      },
    }));
  };

  const handlePolicyChange = (labelField, idField, options, value) => {
    const selected = options.find((option) => option.value === value);

    patchSection("lister", {
      [idField]: value,
      [labelField]: selected?.label ?? "",
    });
  };

  const patchNestedSection = (section, nestedSection, key, value) => {
    updateActiveSupplierSettings((settings) => ({
      ...settings,
      [section]: {
        ...settings[section],
        [nestedSection]: {
          ...settings[section][nestedSection],
          [key]: value,
        },
      },
    }));
  };

  const rotateZipcode = () => {
    const currentIndex = zipRotations.findIndex(
      (location) =>
        location.zipcode === currentSettings.lister.zipcode && location.city === currentSettings.lister.city,
    );
    const nextLocation = zipRotations[(currentIndex + 1 + zipRotations.length) % zipRotations.length];

    patchSection("lister", {
      zipcode: nextLocation.zipcode,
      city: nextLocation.city,
      state: nextLocation.state ?? "",
      itemCountry: nextLocation.country,
    });
  };

  const handleSyncShipFromEbay = async () => {
    if (!ebayConnections.length) {
      toast.error("Please connect an eBay store first.");
      return;
    }

    setSyncingShipFrom(true);
    try {
      const targetId = primaryEbayConnection?.id ?? ebayConnections[0]?.id ?? null;
      const response = await syncShipFromFromEbay(targetId);
      const data = response?.data;

      if (data?.success && data?.address) {
        const addr = data.address;
        const newCountry = addr.country || currentSettings.lister.itemCountry || "US";
        const newCity = addr.city || "";
        const newState = addr.state || "";
        const newZipcode = addr.postal_code || addr.zipcode || "";

        patchSection("lister", {
          itemCountry: newCountry,
          city: newCity,
          state: newState,
          zipcode: newZipcode,
        });

        if (data.settings) {
          setAccountSettings(data.settings);
          setSuppliers((prev) =>
            prev.map((supplier) => ({
              ...supplier,
              settings: {
                ...supplier.settings,
                lister: {
                  ...supplier.settings.lister,
                  itemCountry: mapStoredCountry(newCountry),
                  zipcode: newZipcode,
                  city: newCity,
                  state: newState,
                },
              },
            }))
          );
        }

        const locationStr = [newCity, newState, newZipcode].filter(Boolean).join(", ");
        toast.success(`Ship-from address fetched from eBay: ${locationStr}`);
      } else {
        toast.info(data?.message || "No address found on eBay.");
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.response?.data?.error || err.message || "Failed to fetch address from eBay.";
      toast.error(msg);
    } finally {
      setSyncingShipFrom(false);
    }
  };

  const addItemSpecific = () => {
    if (!itemSpecificDraft.name.trim() || !itemSpecificDraft.description.trim()) {
      return;
    }

    updateActiveSupplierSettings((settings) => ({
      ...settings,
      lister: {
        ...settings.lister,
        itemSpecifics: [
          ...settings.lister.itemSpecifics,
          {
            id: `item-specific-${Date.now()}`,
            name: itemSpecificDraft.name.trim(),
            description: itemSpecificDraft.description.trim(),
          },
        ],
      },
    }));

    setItemSpecificDraft({ name: "", description: "" });
  };

  const copyItemSpecificsFromUrl = () => {
    updateActiveSupplierSettings((settings) => ({
      ...settings,
      lister: {
        ...settings.lister,
        itemSpecifics: [
          { id: "brand", name: "Brand", description: "AutoDS Essentials" },
          { id: "condition", name: "Condition", description: "New" },
          { id: "material", name: "Material", description: "Premium Blend" },
        ],
      },
    }));
    setEditAllItemSpecifics(true);
  };

  const updateItemSpecific = (itemId, key, value) => {
    updateActiveSupplierSettings((settings) => ({
      ...settings,
      lister: {
        ...settings.lister,
        itemSpecifics: settings.lister.itemSpecifics.map((item) =>
          item.id === itemId
            ? {
                ...item,
                [key]: value,
              }
            : item,
        ),
      },
    }));
  };

  const removeItemSpecific = (itemId) => {
    updateActiveSupplierSettings((settings) => ({
      ...settings,
      lister: {
        ...settings.lister,
        itemSpecifics: settings.lister.itemSpecifics.filter((item) => item.id !== itemId),
      },
    }));
  };

  const openMessageEditor = (messageId) => {
    const message = currentSettings.orders.messages.find((item) => item.id === messageId);
    setEditingMessageId(messageId);
    setMessageDraft(message?.message || "");
  };

  const saveMessageDraft = async () => {
    if (!editingMessageId) {
      return;
    }

    const previousMessages = currentSettings.orders.messages;
    const updatedMessages = previousMessages.map((message) =>
      message.id === editingMessageId
        ? {
            ...message,
            message: messageDraft.trim() || message.message,
          }
        : message,
    );

    setSuppliers((currentSuppliers) =>
      currentSuppliers.map((supplier) => ({
        ...supplier,
        settings: {
          ...supplier.settings,
          orders: {
            ...supplier.settings.orders,
            messages: updatedMessages,
          },
        },
      })),
    );
    setAccountSettings((prev) => ({
      ...(prev ?? {}),
      orders: {
        ...(prev?.orders ?? {}),
        auto_deliver: currentSettings.orders.autoDeliver,
        shipped_status: currentSettings.orders.shippedStatus,
        maximum_purchase_price: currentSettings.orders.maximumPurchasePrice,
        maximum_loss: currentSettings.orders.maximumLoss,
        messages: updatedMessages,
      },
    }));

    const target = previousMessages.find((m) => m.id === editingMessageId);
    setEditingMessageId("");
    setMessageDraft("");

    try {
      const res = await updateAccountSettings({
        orders: {
          auto_deliver: currentSettings.orders.autoDeliver,
          shipped_status: currentSettings.orders.shippedStatus,
          maximum_purchase_price: currentSettings.orders.maximumPurchasePrice,
          maximum_loss: currentSettings.orders.maximumLoss,
          messages: updatedMessages,
        },
      });
      if (res.data?.settings) {
        setAccountSettings(res.data.settings);
      }
      toast.success(`"${target?.title || "Automatic message"}" template saved.`);
    } catch (err) {
      setSuppliers((currentSuppliers) =>
        currentSuppliers.map((supplier) => ({
          ...supplier,
          settings: {
            ...supplier.settings,
            orders: {
              ...supplier.settings.orders,
              messages: previousMessages,
            },
          },
        })),
      );
      setAccountSettings((prev) => ({
        ...(prev ?? {}),
        orders: {
          ...(prev?.orders ?? {}),
          messages: previousMessages,
        },
      }));
      toast.error(err.response?.data?.error ?? err.response?.data?.message ?? "Failed to save message template.");
    }
  };

  const toggleMessageEnabled = async (messageId, value) => {
    if (togglingMessageId) {
      return;
    }

    const nextEnabled = Boolean(value);
    const previousMessages = currentSettings.orders.messages;
    const updatedMessages = previousMessages.map((message) =>
      message.id === messageId
        ? {
            ...message,
            enabled: nextEnabled,
          }
        : message,
    );

    setSuppliers((currentSuppliers) =>
      currentSuppliers.map((supplier) => ({
        ...supplier,
        settings: {
          ...supplier.settings,
          orders: {
            ...supplier.settings.orders,
            messages: updatedMessages,
          },
        },
      })),
    );
    setAccountSettings((prev) => ({
      ...(prev ?? {}),
      orders: {
        ...(prev?.orders ?? {}),
        auto_deliver: currentSettings.orders.autoDeliver,
        shipped_status: currentSettings.orders.shippedStatus,
        maximum_purchase_price: currentSettings.orders.maximumPurchasePrice,
        maximum_loss: currentSettings.orders.maximumLoss,
        messages: updatedMessages,
      },
    }));

    const target = previousMessages.find((m) => m.id === messageId);
    setTogglingMessageId(messageId);

    try {
      const res = await updateAccountSettings({
        orders: {
          auto_deliver: currentSettings.orders.autoDeliver,
          shipped_status: currentSettings.orders.shippedStatus,
          maximum_purchase_price: currentSettings.orders.maximumPurchasePrice,
          maximum_loss: currentSettings.orders.maximumLoss,
          messages: updatedMessages,
        },
      });
      if (res.data?.settings) {
        setAccountSettings(res.data.settings);
      }
      toast.success(`"${target?.title || "Automatic message"}" ${nextEnabled ? "enabled" : "disabled"}.`);
    } catch (err) {
      setSuppliers((currentSuppliers) =>
        currentSuppliers.map((supplier) => ({
          ...supplier,
          settings: {
            ...supplier.settings,
            orders: {
              ...supplier.settings.orders,
              messages: previousMessages,
            },
          },
        })),
      );
      setAccountSettings((prev) => ({
        ...(prev ?? {}),
        orders: {
          ...(prev?.orders ?? {}),
          messages: previousMessages,
        },
      }));
      toast.error(err.response?.data?.error ?? err.response?.data?.message ?? "Failed to update automatic message setting.");
    } finally {
      setTogglingMessageId("");
    }
  };

  const saveCurrentTab = async () => {
    if (!activeSupplier) {
      toast.warn("Add or import a supplier profile first.");
      return;
    }

    try {
      await updateAccountSettings({
        lister: {
          default_quantity: Number(currentSettings.lister.defaultQuantity) || 1,
          country: currentSettings.lister.itemCountry,
          city: currentSettings.lister.city,
          state: currentSettings.lister.state ?? "",
          zipcode: currentSettings.lister.zipcode,
          shipping_method: currentSettings.lister.shippingMethod,
          template: currentSettings.lister.defaultTemplate,
          blocked_keywords: currentSettings.lister.blockedKeywords ?? "",
        },
        pricing: {
          product_cost_percent: 0,
          fees_percent: parseNumericValue(currentSettings.pricing.feesPercent),
          fixed_fees: parseNumericValue(currentSettings.pricing.fixedFeeAmount),
          profit_percent: parseNumericValue(currentSettings.pricing.additionalProfitPercent),
          profit_amount: parseNumericValue(currentSettings.pricing.additionalProfitAmount),
          minimum_profit: parseNumericValue(currentSettings.pricing.minimumProfit),
          dynamic_profit: Boolean(currentSettings.pricing.dynamicProfit),
          round_price_cents: Boolean(currentSettings.pricing.setPriceCentsValue),
          include_shipping_price: Boolean(currentSettings.pricing.includeShippingPrice),
          default_automation: currentSettings.pricing.defaultAutomation,
        },
        orders: {
          auto_deliver: currentSettings.orders.autoDeliver,
          shipped_status: currentSettings.orders.shippedStatus,
          maximum_purchase_price: currentSettings.orders.maximumPurchasePrice,
          maximum_loss: currentSettings.orders.maximumLoss,
          messages: currentSettings.orders.messages,
        },
        general: {
          weight_unit: currentSettings.general.defaultWeightUnit,
          min_product_quantity: Number(currentSettings.general.minimumProductQuantity) || 1,
          max_shipping_days: Number(currentSettings.general.maximumShippingDays) || 30,
        },
        ebay: {
          payment_policy_id: currentSettings.lister.paymentPolicyId || null,
          fulfillment_policy_id: currentSettings.lister.shippingPolicyId || null,
          return_policy_id: currentSettings.lister.returnPolicyId || null,
        },
        suppliers,
      });
      setSaveNotice(`${activeInnerTab} settings saved for ${activeSupplier.label}.`);
      setAccountSettings((prev) => ({
        ...(prev ?? {}),
        ebay: {
          payment_policy_id: currentSettings.lister.paymentPolicyId || null,
          fulfillment_policy_id: currentSettings.lister.shippingPolicyId || null,
          return_policy_id: currentSettings.lister.returnPolicyId || null,
        },
        lister: {
          default_quantity: Number(currentSettings.lister.defaultQuantity) || 1,
          country: currentSettings.lister.itemCountry,
          city: currentSettings.lister.city,
          state: currentSettings.lister.state ?? "",
          zipcode: currentSettings.lister.zipcode,
          shipping_method: currentSettings.lister.shippingMethod,
          template: currentSettings.lister.defaultTemplate,
        },
        pricing: {
          product_cost_percent: 0,
          fees_percent: parseNumericValue(currentSettings.pricing.feesPercent),
          fixed_fees: parseNumericValue(currentSettings.pricing.fixedFeeAmount),
          profit_percent: parseNumericValue(currentSettings.pricing.additionalProfitPercent),
          profit_amount: parseNumericValue(currentSettings.pricing.additionalProfitAmount),
          minimum_profit: parseNumericValue(currentSettings.pricing.minimumProfit),
          dynamic_profit: Boolean(currentSettings.pricing.dynamicProfit),
          round_price_cents: Boolean(currentSettings.pricing.setPriceCentsValue),
          include_shipping_price: Boolean(currentSettings.pricing.includeShippingPrice),
          default_automation: currentSettings.pricing.defaultAutomation,
        },
      }));
      toast.success("Settings saved.");
    } catch (err) {
      toast.error(err.response?.data?.error ?? "Failed to save settings.");
    }
  };

  const addStripePaymentMethod = async () => {
    try {
      setAddingPayment(true);
      await createStripeSetupIntent();
      const paymentMethodId = window.prompt(
        "Enter Stripe payment method ID from SetupIntent (use Stripe.js in production):",
      );
      if (!paymentMethodId) return;
      await saveStripePaymentMethod(paymentMethodId);
      const methods = await getPaymentMethods();
      setPaymentMethods(methods.data?.payment_methods ?? []);
      setShowAddPayment(false);
      toast.success("Card saved.");
    } catch (err) {
      toast.error(err.response?.data?.error ?? "Failed to add card.");
    } finally {
      setAddingPayment(false);
    }
  };

  const addPayPalPaymentMethod = async () => {
    if (!paypalEmail.trim()) {
      toast.warn("Enter your PayPal email.");
      return;
    }
    try {
      setAddingPayment(true);
      await savePayPalPaymentMethod(paypalEmail.trim());
      const methods = await getPaymentMethods();
      setPaymentMethods(methods.data?.payment_methods ?? []);
      setPaypalEmail("");
      setShowAddPayment(false);
      toast.success("PayPal account saved.");
    } catch (err) {
      toast.error(err.response?.data?.error ?? "Failed to save PayPal.");
    } finally {
      setAddingPayment(false);
    }
  };

  const removePaymentMethod = async (id) => {
    try {
      await deletePaymentMethod(id);
      setPaymentMethods((cur) => cur.filter((m) => m.id !== id));
      toast.success("Payment method removed.");
    } catch (err) {
      toast.error(err.response?.data?.error ?? "Failed to remove payment method.");
    }
  };


  const renderListerTab = () => (
    <div className="marketplace-settings__tab-panel">
      {ebayConnections.length > 0 ? (
        <ShipFromSetupNotice
          settings={{
            lister: {
              country: currentSettings.lister.itemCountry,
              city: currentSettings.lister.city,
              state: currentSettings.lister.state,
              zipcode: currentSettings.lister.zipcode,
            },
          }}
        />
      ) : null}
      <section className="marketplace-settings__section">
        <h3 className="marketplace-settings__section-title">Lister Settings</h3>
        <p style={{ margin: "0 0 12px", color: "#6b7280", fontSize: 13 }}>
          Ship-from address is saved per your account and sent to eBay when publishing (country must match your eBay marketplace, e.g. US zip for ebay.com).
        </p>

        {ebayConnections.length > 0 && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 16,
              padding: "10px 14px",
              background: "#f0fdf4",
              border: "1px solid #bbf7d0",
              borderRadius: 8,
              fontSize: 13,
              color: "#166534",
            }}
          >
            <span>
              <strong>eBay Ship-from Address:</strong> Auto-synced from your eBay account. If you changed your address on eBay, click to re-sync.
            </span>
            <button
              type="button"
              className="marketplace-settings__btn marketplace-settings__btn--secondary"
              onClick={handleSyncShipFromEbay}
              disabled={syncingShipFrom}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12,
                padding: "6px 12px",
                whiteSpace: "nowrap",
                marginLeft: 12,
              }}
            >
              <LuRefreshCcw className={syncingShipFrom ? "spin-icon" : ""} />
              {syncingShipFrom ? "Fetching from eBay..." : "Sync from eBay"}
            </button>
          </div>
        )}

        <div className="marketplace-settings__grid marketplace-settings__grid--2">
          <SettingsField label="Default Product Quantity" help className="marketplace-settings__field--full">
            <SettingsInput
              type="number"
              value={currentSettings.lister.defaultQuantity}
              onChange={(event) => patchSection("lister", { defaultQuantity: event.target.value })}
            />
          </SettingsField>

          <SettingsField label="Default Item Country" required help>
            <SettingsSelect
              value={currentSettings.lister.itemCountry}
              options={countryOptions}
              onChange={(event) => patchSection("lister", { itemCountry: event.target.value })}
            />
          </SettingsField>

          <SettingsField label="Ship-from City" required help>
            <SettingsInput
              value={currentSettings.lister.city}
              onChange={(event) => patchSection("lister", { city: event.target.value })}
              placeholder="e.g. New York"
            />
          </SettingsField>

          <SettingsField label="Ship-from State / Province" help>
            <SettingsInput
              value={currentSettings.lister.state ?? ""}
              onChange={(event) => patchSection("lister", { state: event.target.value })}
              placeholder={currentSettings.lister.itemCountry === "US" ? "e.g. NY" : "Optional"}
            />
          </SettingsField>

          <SettingsField label="Ship-from Zip / Postcode" required help>
            <div className="marketplace-settings__zipcode-row">
              <SettingsInput
                value={currentSettings.lister.zipcode}
                onChange={(event) => patchSection("lister", { zipcode: event.target.value })}
              />
              <button
                type="button"
                className="marketplace-settings__icon-btn"
                onClick={rotateZipcode}
                title="Rotate sample zipcode"
                aria-label="Rotate zipcode"
              >
                <LuRefreshCcw />
              </button>
              {ebayConnections.length > 0 && (
                <button
                  type="button"
                  className="marketplace-settings__icon-btn"
                  onClick={handleSyncShipFromEbay}
                  disabled={syncingShipFrom}
                  title="Fetch ship-from address directly from connected eBay store"
                  aria-label="Fetch from eBay"
                  style={{ color: "#2563eb" }}
                >
                  <LuRefreshCcw className={syncingShipFrom ? "spin-icon" : ""} />
                </button>
              )}
              <span className="marketplace-settings__location-chip">
                <LuMapPin />
                <span>{currentSettings.lister.city}</span>
              </span>
            </div>
          </SettingsField>

          <SettingsField label="Shipping Methods" help>
            <SettingsSelect
              value={currentSettings.lister.shippingMethod}
              options={shippingMethodOptions}
              onChange={(event) => patchSection("lister", { shippingMethod: event.target.value })}
            />
          </SettingsField>

          <SettingsField label="Default Template" help>
            <SettingsSelect
              value={currentSettings.lister.defaultTemplate}
              options={templateSelectOptions}
              onChange={(event) => patchSection("lister", { defaultTemplate: event.target.value })}
            />
          </SettingsField>
        </div>
      </section>

      <section className="marketplace-settings__section">
        <h3 className="marketplace-settings__section-title">Selling Platform Policies</h3>
        <SettingsSwitch
          checked={currentSettings.lister.useDynamicPolicies}
          onChange={(value) => patchSection("lister", { useDynamicPolicies: value })}
        >
          <span>
            Use Dynamic Policies (Shipping, Payment, Returns) <SettingsHelpBadge />
          </span>
        </SettingsSwitch>

        <div className="marketplace-settings__grid marketplace-settings__grid--2">
          <SettingsField label="Payment Policy" help>
            <SettingsSelect
              value={currentSettings.lister.paymentPolicyId ?? ""}
              options={ebayPolicyOptions.payment}
              disabled={ebayPoliciesLoading || !ebayConnections.length}
              onChange={(event) =>
                handlePolicyChange(
                  "paymentPolicy",
                  "paymentPolicyId",
                  ebayPolicyOptions.payment,
                  event.target.value,
                )
              }
            />
          </SettingsField>

          <SettingsField label="Shipping Policy" help>
            <SettingsSelect
              value={currentSettings.lister.shippingPolicyId ?? ""}
              options={ebayPolicyOptions.shipping}
              disabled={ebayPoliciesLoading || !ebayConnections.length}
              onChange={(event) =>
                handlePolicyChange(
                  "shippingPolicy",
                  "shippingPolicyId",
                  ebayPolicyOptions.shipping,
                  event.target.value,
                )
              }
            />
          </SettingsField>

          <SettingsField label="Return Policy" help>
            <SettingsSelect
              value={currentSettings.lister.returnPolicyId ?? ""}
              options={ebayPolicyOptions.return}
              disabled={ebayPoliciesLoading || !ebayConnections.length}
              onChange={(event) =>
                handlePolicyChange(
                  "returnPolicy",
                  "returnPolicyId",
                  ebayPolicyOptions.return,
                  event.target.value,
                )
              }
            />
          </SettingsField>
        </div>

        {!ebayConnections.length ? (
          <p className="marketplace-settings__policy-note">
            Connect your eBay account in Store Settings to load payment, shipping, and return policies.
          </p>
        ) : ebayPoliciesLoading ? (
          <p className="marketplace-settings__policy-note">Loading policies from eBay…</p>
        ) : null}
      </section>

      <section className="marketplace-settings__section marketplace-settings__section--dual">
        <div>
          <h3 className="marketplace-settings__section-title">Advanced Lister Settings</h3>
          <div className="marketplace-settings__advanced-grid">
            {advancedListerColumns.map((column, columnIndex) => (
              <div className="marketplace-settings__checkbox-column" key={`advanced-column-${columnIndex}`}>
                {column.map((item) => (
                  <SettingsCheckbox
                    checked={currentSettings.lister.advanced[item.key]}
                    key={item.key}
                    onChange={(value) => patchNestedSection("lister", "advanced", item.key, value)}
                  >
                    {item.label}
                  </SettingsCheckbox>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="marketplace-settings__section-title">Price &amp; Stock Monitoring Settings</h3>
          <div className="marketplace-settings__monitoring-box">
            {monitoringToggleOptions.map((item) => (
              <SettingsSwitch
                checked={currentSettings.lister.monitoring[item.key]}
                key={item.key}
                onChange={(value) => patchNestedSection("lister", "monitoring", item.key, value)}
              >
                <span>
                  {item.label} <SettingsHelpBadge />
                </span>
              </SettingsSwitch>
            ))}
          </div>
        </div>
      </section>

      <section className="marketplace-settings__section">
        <h3 className="marketplace-settings__section-title">Blocked Keywords Settings</h3>
        <p style={{ color: "#64748b", fontSize: 13, margin: "4px 0 10px" }}>
          Listings containing any of these keywords in the title or description will be blocked from being listed on eBay.
        </p>
        <SettingsField label="Blocked Keywords (comma-separated or one per line)">
          <textarea
            className="marketplace-settings__control"
            rows={3}
            style={{ width: "100%", padding: 10, fontSize: 13, borderRadius: 6, border: "1px solid #cbd5e1", resize: "vertical" }}
            placeholder="e.g. counterfeit, replica, fake, vero_brand, rolex"
            value={currentSettings.lister.blockedKeywords ?? ""}
            onChange={(event) => patchSection("lister", { blockedKeywords: event.target.value })}
          />
        </SettingsField>
      </section>

      <section className="marketplace-settings__section">
        <div className="marketplace-settings__section-head">
          <h3 className="marketplace-settings__section-title">Ai Optimization Settings</h3>
          <div className="marketplace-settings__balance-pill">
            <span>AI Balance: {Number(user?.ai_credits ?? 0).toLocaleString()} credits · {formatAiUsd(aiConfig.price_per_credit)}/credit · {aiConfig.credits_per_title}⚡ ({formatAiUsd(aiConfig.title_cost_usd)}) / title.</span>
            <button type="button" onClick={() => setAiCreditsModalOpen(true)}>Buy More</button>
          </div>
        </div>

        <div className="marketplace-settings__ai-toggles">
          <SettingsSwitch
            checked={currentSettings.lister.aiOptimization.aiTitle}
            onChange={(value) => patchNestedSection("lister", "aiOptimization", "aiTitle", value)}
          >
            <span>
              Ai Title ({aiConfig.credits_per_title} credit{aiConfig.credits_per_title === 1 ? "" : "s"} · {formatAiUsd(aiConfig.title_cost_usd)} / title) <SettingsHelpBadge />
            </span>
          </SettingsSwitch>

          <SettingsSwitch
            checked={currentSettings.lister.aiOptimization.aiDescription}
            onChange={(value) => patchNestedSection("lister", "aiOptimization", "aiDescription", value)}
          >
            <span>
              Ai Description <SettingsHelpBadge />
            </span>
          </SettingsSwitch>
        </div>
      </section>

      <section className="marketplace-settings__section">
        <h3 className="marketplace-settings__section-title">Default Item Specifics</h3>

        <div className="marketplace-settings__spec-actions">
          <button
            type="button"
            className="marketplace-settings__ghost-action"
            onClick={() => setItemSpecificDraft({ name: "", description: "" })}
          >
            <LuPlus />
            <span>Add Item Specification</span>
          </button>

          <button
            type="button"
            className="marketplace-settings__ghost-action"
            onClick={() => setEditAllItemSpecifics((current) => !current)}
          >
            <LuPencil />
            <span>{editAllItemSpecifics ? "Done Editing" : "Edit All Item Specifications"}</span>
          </button>

          <button type="button" className="marketplace-settings__ghost-action marketplace-settings__ghost-action--active" onClick={copyItemSpecificsFromUrl}>
            <LuCopy />
            <span>Copy from URL</span>
          </button>
        </div>

        <div className="marketplace-settings__spec-entry">
          <SettingsInput
            value={itemSpecificDraft.name}
            onChange={(event) =>
              setItemSpecificDraft((current) => ({
                ...current,
                name: event.target.value,
              }))
            }
            placeholder="Enter name"
          />
          <SettingsInput
            value={itemSpecificDraft.description}
            onChange={(event) =>
              setItemSpecificDraft((current) => ({
                ...current,
                description: event.target.value,
              }))
            }
            placeholder="Enter description"
          />
          <button type="button" className="marketplace-settings__small-save" onClick={addItemSpecific}>
            Add
          </button>
        </div>

        {currentSettings.lister.itemSpecifics.length ? (
          <div className="marketplace-settings__spec-list">
            {currentSettings.lister.itemSpecifics.map((item) => (
              <div className="marketplace-settings__spec-item" key={item.id}>
                {editAllItemSpecifics ? (
                  <>
                    <input
                      className="marketplace-settings__inline-input"
                      value={item.name}
                      onChange={(event) => updateItemSpecific(item.id, "name", event.target.value)}
                    />
                    <input
                      className="marketplace-settings__inline-input"
                      value={item.description}
                      onChange={(event) => updateItemSpecific(item.id, "description", event.target.value)}
                    />
                  </>
                ) : (
                  <>
                    <span className="marketplace-settings__spec-name">{item.name}</span>
                    <span className="marketplace-settings__spec-description">{item.description}</span>
                  </>
                )}

                <button
                  type="button"
                  className="marketplace-settings__spec-remove"
                  onClick={() => removeItemSpecific(item.id)}
                  aria-label={`Remove ${item.name}`}
                >
                  <LuX />
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  );

  const renderPricingTab = () => (
    <div className="marketplace-settings__tab-panel">
      <section className="marketplace-settings__section">
        <div className="marketplace-settings__section-head marketplace-settings__section-head--spread">
          <h3 className="marketplace-settings__section-title">Profit settings</h3>
          <p className="marketplace-settings__pricing-help">
            Need Help?
            <button type="button">See how to set up your settings</button>
          </p>
        </div>

        <div className="marketplace-settings__pricing-summary">
          <div className="marketplace-settings__pricing-bar-copy">
            <span>Product cost</span>
            <span>Profits</span>
          </div>

          <div className="marketplace-settings__pricing-visual">
            <div className="marketplace-settings__pricing-rail">
              <span className="marketplace-settings__pricing-segment marketplace-settings__pricing-segment--cost" style={{ width: pricingSummary.productWidth }} />
              <span className="marketplace-settings__pricing-segment marketplace-settings__pricing-segment--profit" style={{ width: pricingSummary.profitWidth }} />
            </div>

            <div className="marketplace-settings__pricing-totals">
              <div>
                <strong>Profits</strong>
                <span>{formatAud(pricingSummary.profit)}</span>
              </div>
              <div>
                <strong>+ {parseNumericValue(currentSettings.pricing.feesPercent).toFixed(2)}% Fees</strong>
                <span>{formatAud(pricingSummary.percentFee)}</span>
              </div>
              <div>
                <strong>+ $ Fee</strong>
                <span>{formatAud(pricingSummary.fixedFee)}</span>
              </div>
              <div>
                <strong>= Total Price</strong>
                <span>{formatAud(pricingSummary.totalPrice)}</span>
              </div>
            </div>
          </div>

          <div className="marketplace-settings__pricing-example">
            <span>{currentSettings.pricing.productCost ? formatAud(pricingSummary.productCost) : "e.g: $100"}</span>
            <span>{formatAud(pricingSummary.profit)}</span>
            <span>{formatAud(pricingSummary.percentFee)}</span>
            <span>{formatAud(pricingSummary.fixedFee)}</span>
            <span>{formatAud(pricingSummary.totalPrice)}</span>
          </div>
        </div>

        <div className="marketplace-settings__grid marketplace-settings__grid--4 marketplace-settings__grid--tight">
          <SettingsField label="Fees">
            <SettingsInput
              value={currentSettings.pricing.feesPercent}
              onChange={(event) => patchSection("pricing", { feesPercent: event.target.value })}
              placeholder="0%"
            />
          </SettingsField>

          <SettingsField label="$ Fee Amount">
            <SettingsInput
              value={currentSettings.pricing.fixedFeeAmount}
              onChange={(event) => patchSection("pricing", { fixedFeeAmount: event.target.value })}
              placeholder="$0"
            />
          </SettingsField>

          <SettingsField label="Additional Profit in %">
            <SettingsInput
              value={currentSettings.pricing.additionalProfitPercent}
              onChange={(event) => patchSection("pricing", { additionalProfitPercent: event.target.value })}
              placeholder="0%"
            />
          </SettingsField>

          <SettingsField label="Additional Profit in $">
            <SettingsInput
              value={currentSettings.pricing.additionalProfitAmount}
              onChange={(event) => patchSection("pricing", { additionalProfitAmount: event.target.value })}
              placeholder="$0"
            />
          </SettingsField>

          <SettingsField label="Default automation" className="marketplace-settings__field--wide">
            <SettingsSelect
              value={currentSettings.pricing.defaultAutomation}
              options={pricingAutomationOptions}
              onChange={(event) => patchSection("pricing", { defaultAutomation: event.target.value })}
            />
          </SettingsField>

          <SettingsField label="Minimum profit per product" className="marketplace-settings__field--wide">
            <SettingsInput
              value={currentSettings.pricing.minimumProfit}
              onChange={(event) => patchSection("pricing", { minimumProfit: event.target.value })}
              placeholder="$0"
            />
          </SettingsField>
        </div>

        <SettingsSwitch
          checked={currentSettings.pricing.dynamicProfit}
          onChange={(value) => patchSection("pricing", { dynamicProfit: value })}
        >
          <span>
            Dynamic profit <SettingsHelpBadge />
          </span>
        </SettingsSwitch>
      </section>

      <section className="marketplace-settings__section">
        <h3 className="marketplace-settings__section-title">Additional Pricing Settings</h3>
        <div className="marketplace-settings__pricing-extra">
          <SettingsSwitch
            checked={currentSettings.pricing.setPriceCentsValue}
            onChange={(value) => patchSection("pricing", { setPriceCentsValue: value })}
          >
            <span>
              Set Price Cents Value <SettingsHelpBadge />
            </span>
          </SettingsSwitch>

          <SettingsCheckbox
            checked={currentSettings.pricing.includeShippingPrice}
            onChange={(value) => patchSection("pricing", { includeShippingPrice: value })}
          >
            Include shipping price
          </SettingsCheckbox>
        </div>
      </section>
    </div>
  );

  const renderOrdersTab = () => (
    <div className="marketplace-settings__tab-panel">
      <section className="marketplace-settings__section">
        <h3 className="marketplace-settings__section-title">Orders Settings</h3>

        <div className="marketplace-settings__orders-switches">
          <SettingsSwitch
            checked={currentSettings.orders.overridePhoneNumber}
            onChange={(value) => patchSection("orders", { overridePhoneNumber: value })}
          >
            Override customer's phone number
          </SettingsSwitch>

          <SettingsSwitch
            checked={currentSettings.orders.autoDeliver}
            onChange={(value) => patchSection("orders", { autoDeliver: value })}
          >
            Mark order as Delivered automatically
          </SettingsSwitch>
        </div>

        <div className="marketplace-settings__grid marketplace-settings__grid--2">
          <SettingsField label="Set order as shipped" help className="marketplace-settings__field--full">
            <SettingsSelect
              value={currentSettings.orders.shippedStatus}
              options={shippedStatusOptions}
              onChange={(event) => patchSection("orders", { shippedStatus: event.target.value })}
            />
          </SettingsField>

          <SettingsField label="Maximum Purchase Order Price" help>
            <SettingsInput
              value={currentSettings.orders.maximumPurchasePrice}
              onChange={(event) => patchSection("orders", { maximumPurchasePrice: event.target.value })}
            />
          </SettingsField>

          <SettingsField label="Maximum Loss" help>
            <SettingsInput
              value={currentSettings.orders.maximumLoss}
              onChange={(event) => patchSection("orders", { maximumLoss: event.target.value })}
            />
          </SettingsField>
        </div>
      </section>

      <section className="marketplace-settings__section">
        <h3 className="marketplace-settings__section-title">Automatic Messages Sent to Customers</h3>
        <div className="marketplace-settings__message-table">
          {currentSettings.orders.messages.map((message) => (
            <div className="marketplace-settings__message-row" key={message.id}>
              <div className="marketplace-settings__message-title">{message.title}</div>
              <div className="marketplace-settings__message-copy">{message.message}</div>
              <button
                type="button"
                className="marketplace-settings__message-edit"
                onClick={() => openMessageEditor(message.id)}
                aria-label={`Edit ${message.title}`}
              >
                <LuPencil />
              </button>
              <SettingsSwitch
                checked={message.enabled}
                compact
                disabled={togglingMessageId === message.id}
                onChange={(value) => toggleMessageEnabled(message.id, value)}
              />
            </div>
          ))}
        </div>
      </section>
    </div>
  );

  const renderGeneralTab = () => (
    <div className="marketplace-settings__tab-panel marketplace-settings__tab-panel--compact">
      <section className="marketplace-settings__section">
        <h3 className="marketplace-settings__section-title">General</h3>
        <div className="marketplace-settings__grid marketplace-settings__grid--2">
          <SettingsField label="Default Weight Unit" className="marketplace-settings__field--full">
            <SettingsSelect
              value={currentSettings.general.defaultWeightUnit}
              options={weightUnitOptions}
              onChange={(event) => patchSection("general", { defaultWeightUnit: event.target.value })}
            />
          </SettingsField>
        </div>

        <SettingsSwitch
          checked={currentSettings.general.automaticSkuFilling}
          onChange={(value) => patchSection("general", { automaticSkuFilling: value })}
        >
          <span>
            Automatic SKU Filling <SettingsHelpBadge />
          </span>
        </SettingsSwitch>
      </section>

      <section className="marketplace-settings__section">
        <h3 className="marketplace-settings__section-title">Monitoring</h3>
        <div className="marketplace-settings__grid marketplace-settings__grid--2">
          <SettingsField label="Minimum Product Quantity" help>
            <SettingsInput
              value={currentSettings.general.minimumProductQuantity}
              onChange={(event) => patchSection("general", { minimumProductQuantity: event.target.value })}
            />
          </SettingsField>

          <SettingsField label="Maximum Shipping Days" help>
            <SettingsInput
              value={currentSettings.general.maximumShippingDays}
              onChange={(event) => patchSection("general", { maximumShippingDays: event.target.value })}
            />
          </SettingsField>
        </div>
      </section>
    </div>
  );

  const formatAddOnStartDate = () =>
    new Date().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

  const openAddOnTerms = (addOn) => {
    setAddOnTermsTarget(addOn);
  };

  const confirmEnableAddOn = () => {
    if (!addOnTermsTarget) {
      return;
    }

    setAddOns((current) =>
      current.map((addOn) =>
        addOn.id === addOnTermsTarget.id
          ? { ...addOn, active: true, actionLabel: "Cancel", tag: "Active", startedOn: `Started ${formatAddOnStartDate()}` }
          : addOn,
      ),
    );
    toast.success(`${addOnTermsTarget.title} enabled.`);
    setAddOnTermsTarget(null);
  };

  const handleCancelAddOn = (addOn) => {
    setAddOns((current) =>
      current.map((item) =>
        item.id === addOn.id
          ? { ...item, active: false, actionLabel: "Enable", tag: undefined, startedOn: undefined }
          : item,
      ),
    );
    toast.info(`${addOn.title} canceled.`);
  };

  const renderBuyerAccountsTab = () => (
    <div className="marketplace-settings__store-settings card-wrapper">
      <div className="marketplace-settings__store-settings-header">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div>
            <h3 style={{ margin: 0 }}>Buyer Accounts</h3>
            <p style={{ margin: "4px 0 0", color: "#6b7280", fontSize: 13 }}>
              Connect your own AliExpress account(s) to use as the "Buyer" processing method in Order Processing — orders are billed directly by AliExpress to that account instead of your AutoDS processing wallet. Tag each account with the eBay marketplace(s) it should handle — an order automatically uses the buyer account tagged for its own marketplace. An untagged account is used as a fallback for any marketplace with no dedicated account.
            </p>
          </div>
          <button
            type="button"
            className="marketplace-settings__ebay-btn marketplace-settings__ebay-btn--connect"
            onClick={connectBuyerAccount}
            disabled={buyerAccountConnecting}
            style={{ flexShrink: 0 }}
          >
            {buyerAccountConnecting ? <LuLoader className="spin-icon" /> : <LuLink />}
            <span>{buyerAccountConnecting ? "Opening AliExpress…" : "Connect Buyer Account"}</span>
          </button>
        </div>
      </div>

      {buyerAccountsLoading ? (
        <div className="marketplace-settings__ebay-status marketplace-settings__ebay-status--loading" style={{ padding: "16px 0" }}>
          <LuLoader className="spin-icon" />
          <span>Checking connected accounts…</span>
        </div>
      ) : buyerAccounts.length === 0 ? (
        <div style={{ padding: "20px 0" }}>
          <div className="marketplace-settings__ebay-status marketplace-settings__ebay-status--disconnected">
            <LuUnplug />
            <span>No buyer accounts connected. Click <em>Connect Buyer Account</em> to link your AliExpress login.</span>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
          {buyerAccounts.map((account) => (
            <div
              key={account.id}
              className="marketplace-settings__ebay-card"
              style={{ background: account.is_primary ? "#f0fdf4" : undefined, border: account.is_primary ? "1px solid #bbf7d0" : undefined }}
            >
              <div className="marketplace-settings__ebay-info">
                <div className="marketplace-settings__ebay-status marketplace-settings__ebay-status--connected">
                  <LuBadgeCheck />
                  {editingBuyerAccountId === account.id ? (
                    <input
                      className="marketplace-settings__control"
                      style={{ maxWidth: 220 }}
                      value={buyerAccountNicknameDraft}
                      onChange={(e) => setBuyerAccountNicknameDraft(e.target.value)}
                      placeholder={account.ae_user_nick ?? "Nickname"}
                      autoFocus
                    />
                  ) : (
                    <span>
                      <strong>{account.nickname || account.ae_user_nick || "AliExpress Account"}</strong>
                      {account.is_primary && (
                        <span style={{ marginLeft: 8, fontSize: 11, background: "#065f46", color: "#fff", borderRadius: 4, padding: "1px 6px", fontWeight: 600 }}>
                          DEFAULT
                        </span>
                      )}
                    </span>
                  )}
                </div>
                <p className="marketplace-settings__ebay-sub">
                  {account.ae_user_nick ? `AliExpress: ${account.ae_user_nick}` : "AliExpress account"}
                  &nbsp;·&nbsp;
                  Connected: {account.connected_at ? new Date(account.connected_at).toLocaleDateString() : "—"}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 8 }}>
                  <span style={{ fontSize: 12, color: "#6b7280" }}>Marketplaces:</span>
                  {EBAY_MARKETPLACES.map((option) => {
                    const tagged = (account.site_ids ?? []).includes(option.value);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => toggleBuyerAccountMarketplace(account, option.value)}
                        disabled={savingBuyerAccountId === account.id}
                        title={option.label}
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          borderRadius: 999,
                          padding: "2px 9px",
                          border: tagged ? "1px solid #065f46" : "1px solid #e5e7eb",
                          background: tagged ? "#065f46" : "#f9fafb",
                          color: tagged ? "#fff" : "#6b7280",
                          cursor: savingBuyerAccountId === account.id ? "wait" : "pointer",
                        }}
                      >
                        {option.value.replace("EBAY_", "")}
                      </button>
                    );
                  })}
                  {(account.site_ids ?? []).length === 0 ? (
                    <span style={{ fontSize: 11, color: "#9ca3af" }}>(any marketplace — used as fallback)</span>
                  ) : null}
                </div>
              </div>

              <div className="marketplace-settings__ebay-actions">
                {editingBuyerAccountId === account.id ? (
                  <>
                    <button
                      type="button"
                      className="marketplace-settings__ebay-btn marketplace-settings__ebay-btn--connect"
                      onClick={() => saveBuyerAccountNickname(account)}
                      disabled={savingBuyerAccountId === account.id}
                    >
                      {savingBuyerAccountId === account.id ? <LuLoader className="spin-icon" /> : "Save"}
                    </button>
                    <button
                      type="button"
                      className="marketplace-settings__ebay-btn"
                      style={{ background: "#f3f4f6", color: "#374151" }}
                      onClick={() => setEditingBuyerAccountId("")}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="marketplace-settings__ebay-btn"
                    style={{ background: "#f3f4f6", color: "#374151" }}
                    onClick={() => startEditBuyerAccountNickname(account)}
                  >
                    <LuPencil />
                    <span>Rename</span>
                  </button>
                )}
                <button
                  type="button"
                  className="marketplace-settings__ebay-btn marketplace-settings__ebay-btn--disconnect"
                  onClick={() => removeBuyerAccount(account.id)}
                >
                  <LuTrash2 />
                  <span>Disconnect</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderPlansAddOnsTab = () => {
    const ebayConnected = ebayConnections.length > 0;
    const plan = currentSubscription?.current_plan;
    const usage = currentSubscription?.usage ?? {};
    const isOnFreeTrial = Boolean(currentSubscription?.is_on_free_trial);
    const planExpires = currentSubscription?.plan_expires_at || currentSubscription?.subscription?.current_period_end;
    const trialEndsAt = currentSubscription?.trial_ends_at || planExpires;
    const signFreeAvailable = Boolean(currentSubscription?.sign_free_available);
    const isSignFreePlan = Boolean(plan?.is_sign_free && !currentSubscription?.is_plan_paid);
    const isCustomPlan = Boolean(plan?.is_custom);
    const hasCustomOverrides = Boolean(
      currentSubscription?.custom_overrides?.has_overrides || plan?.has_custom_overrides
    );

    const listingsLimit = Number(
      usage.products_limit ?? plan?.products_limit ?? plan?.limits?.listings ?? plan?.listings_limit ?? 100
    );
    const listingsUsed = Number(usage.products_quota_used ?? usage.listings_count ?? 0);
    const listingsPct = listingsLimit > 0 ? Math.min(100, Math.round((listingsUsed / listingsLimit) * 100)) : 0;

    const ordersLimit = Number(
      usage.orders_limit ?? plan?.limits?.orders ?? plan?.orders_limit ?? 100
    );
    const ordersUsed = Number(usage.orders_count ?? 0);
    const ordersPct = ordersLimit > 0 ? Math.min(100, Math.round((ordersUsed / ordersLimit) * 100)) : 0;

    const storesLimit = Number(
      usage.stores_limit ?? plan?.limits?.stores ?? plan?.stores_limit ?? 1
    );
    const storesUsed = Number(usage.connections_count ?? (ebayConnections.length > 0 ? ebayConnections.length : 0));
    const storesPct = storesLimit > 0 ? Math.min(100, Math.round((storesUsed / storesLimit) * 100)) : 0;

    const aiCredits = user?.ai_credits ?? 0;

    return (
      <section className="plans-settings card-wrapper" style={{ padding: "24px" }}>
        {/* Hero / Subscription Overview */}
        <header
          className="plans-settings__hero"
          style={{
            background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
            borderRadius: "14px",
            padding: "24px 28px",
            color: "#ffffff",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "16px",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "6px" }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  background: isOnFreeTrial
                    ? "rgba(16, 185, 129, 0.2)"
                    : isSignFreePlan
                    ? "rgba(148, 163, 184, 0.2)"
                    : "rgba(59, 130, 246, 0.2)",
                  color: isOnFreeTrial ? "#6ee7b7" : isSignFreePlan ? "#e2e8f0" : "#60a5fa",
                  padding: "3px 10px",
                  borderRadius: "999px",
                  fontSize: "11px",
                  fontWeight: 700,
                  border: isOnFreeTrial
                    ? "1px solid rgba(52, 211, 153, 0.38)"
                    : isSignFreePlan
                    ? "1px solid rgba(148, 163, 184, 0.35)"
                    : "1px solid rgba(96, 165, 250, 0.3)",
                }}
              >
                {isOnFreeTrial ? <LuClock /> : <LuCrown />}{" "}
                {isOnFreeTrial ? "FREE TRIAL" : isSignFreePlan ? "FREE PLAN" : "ACTIVE PLAN"}
              </span>
              {isCustomPlan && (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    background: "rgba(168, 85, 247, 0.22)",
                    color: "#e9d5ff",
                    padding: "3px 10px",
                    borderRadius: "999px",
                    fontSize: "11px",
                    fontWeight: 700,
                    border: "1px solid rgba(192, 132, 252, 0.38)",
                  }}
                >
                  <LuLock /> CUSTOM PACKAGE
                </span>
              )}
              {hasCustomOverrides && (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    background: "rgba(16, 185, 129, 0.2)",
                    color: "#6ee7b7",
                    padding: "3px 10px",
                    borderRadius: "999px",
                    fontSize: "11px",
                    fontWeight: 700,
                    border: "1px solid rgba(52, 211, 153, 0.38)",
                  }}
                >
                  <LuSparkles /> CUSTOM QUOTAS / FEATURES
                </span>
              )}
              {isOnFreeTrial && trialEndsAt ? (
                <span style={{ fontSize: "12px", color: "#fde68a", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <LuClock /> Trial ends {formatBillingDate(trialEndsAt)}
                </span>
              ) : planExpires ? (
                <span style={{ fontSize: "12px", color: "#94a3b8", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <LuClock /> Renews {formatBillingDate(planExpires)}
                </span>
              ) : isSignFreePlan ? (
                <span style={{ fontSize: "12px", color: "#94a3b8", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <LuCheck /> No expiry · Upgrade anytime
                </span>
              ) : null}
            </div>
            <h2 style={{ fontSize: "24px", fontWeight: 800, margin: "0 0 4px 0", color: "#f8fafc" }}>
              {plan?.title ?? plan?.name ?? "Starter Plan"}
            </h2>
            <p style={{ margin: 0, color: "#94a3b8", fontSize: "13px", maxWidth: "560px" }}>
              {isOnFreeTrial
                ? signFreeAvailable
                  ? "You have full plan access during your free trial. After it ends, your account switches automatically to our Free plan unless you upgrade."
                  : "You have full plan access during your free trial. Upgrade before it ends to prevent automatic account deactivation."
                : "Manage your plan limits, connected marketplace channels, AI generation credits, and automation power-ups."}
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setAiCreditsModalOpen(true)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                background: "rgba(168, 85, 247, 0.15)",
                color: "#d8b4fe",
                border: "1px solid rgba(168, 85, 247, 0.35)",
                borderRadius: "8px",
                padding: "10px 16px",
                fontSize: "13px",
                fontWeight: 700,
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
            >
              <LuSparkles />
              <span>Buy AI Credits ({aiCredits.toLocaleString()})</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/plans")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                background: "linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)",
                color: "#ffffff",
                border: "none",
                borderRadius: "8px",
                padding: "10px 18px",
                fontSize: "13px",
                fontWeight: 700,
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(37, 99, 235, 0.3)",
              }}
            >
              <LuArrowUpRight />
              <span>Upgrade Plan</span>
            </button>
          </div>
        </header>

        {/* Live Usage & Quotas Dashboard */}
        <div className="settings-plan-usage" style={{ marginTop: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <div>
              <h3 style={{ fontSize: "16px", fontWeight: 800, margin: 0, color: "#1e293b" }}>
                Plan Usage &amp; Quotas
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                Real-time usage for your current subscription cycle.
              </p>
            </div>
            <button
              type="button"
              className="plans-settings__link-btn"
              onClick={() => navigate("/plans")}
              style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "#2563eb", background: "none", border: "none", cursor: "pointer", fontWeight: 700 }}
            >
              Compare all plans <LuArrowUpRight />
            </button>
          </div>

          <div className="settings-plan-quota-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px" }}>
            {/* Products / Listings Quota */}
            <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <LuPackage style={{ color: "#3b82f6" }} /> Products & Variations Quota
                </span>
                <span style={{ fontSize: "13px", fontWeight: 700, color: listingsPct > 90 ? "#ef4444" : "#1e293b" }}>
                  {listingsUsed} / {listingsLimit}
                </span>
              </div>
              <div style={{ width: "100%", height: "6px", background: "#f1f5f9", borderRadius: "999px", overflow: "hidden" }}>
                <div style={{ width: `${listingsPct}%`, height: "100%", background: listingsPct > 90 ? "#ef4444" : "var(--ap-purple, #6d28d9)", borderRadius: "999px" }} />
              </div>
              <span style={{ fontSize: "11px", color: "#64748b", marginTop: "6px", display: "block" }}>
                {listingsLimit - listingsUsed > 0 ? `${listingsLimit - listingsUsed} units available` : "Quota reached (Upgrade to list more)"}
              </span>
            </div>

            {/* Auto-Orders Quota */}
            <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <LuShoppingCart style={{ color: "#10b981" }} /> Auto-Orders
                </span>
                <span style={{ fontSize: "13px", fontWeight: 700, color: ordersPct > 90 ? "#ef4444" : "#1e293b" }}>
                  {ordersUsed} / {ordersLimit}
                </span>
              </div>
              <div style={{ width: "100%", height: "6px", background: "#f1f5f9", borderRadius: "999px", overflow: "hidden" }}>
                <div style={{ width: `${ordersPct}%`, height: "100%", background: ordersPct > 90 ? "#ef4444" : "var(--ap-purple, #6d28d9)", borderRadius: "999px" }} />
              </div>
              <span style={{ fontSize: "11px", color: "#64748b", marginTop: "6px", display: "block" }}>
                {ordersLimit - ordersUsed > 0 ? `${ordersLimit - ordersUsed} orders available` : "Quota reached"}
              </span>
            </div>

            {/* Connected Stores Quota */}
            <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <LuStore style={{ color: "#f59e0b" }} /> Stores / Channels
                </span>
                <span style={{ fontSize: "13px", fontWeight: 700, color: "#1e293b" }}>
                  {storesUsed} / {storesLimit}
                </span>
              </div>
              <div style={{ width: "100%", height: "6px", background: "#f1f5f9", borderRadius: "999px", overflow: "hidden" }}>
                <div style={{ width: `${storesPct}%`, height: "100%", background: "var(--ap-purple, #6d28d9)", borderRadius: "999px" }} />
              </div>
              <span style={{ fontSize: "11px", color: "#64748b", marginTop: "6px", display: "block" }}>
                {ebayConnected ? `${ebayConnections.length} eBay store linked` : "Connect an eBay store"}
              </span>
            </div>

            {/* AI Credits Balance Card */}
            <div style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px", boxShadow: "0 1px 3px rgba(0,0,0,0.04)", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <LuSparkles style={{ color: "#8b5cf6" }} /> AI Studio Credits
                </span>
                <button
                  type="button"
                  onClick={() => setAiCreditsModalOpen(true)}
                  style={{
                    background: "#f3e8ff",
                    color: "#7e22ce",
                    border: "none",
                    borderRadius: "4px",
                    padding: "2px 8px",
                    fontSize: "11px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  + Buy
                </button>
              </div>
              <div style={{ marginTop: "8px" }}>
                <div style={{ fontSize: "18px", fontWeight: 800, color: "#1e293b" }}>
                  {aiCredits.toLocaleString()} <span style={{ fontSize: "11px", fontWeight: 600, color: "#64748b" }}>Credits</span>
                </div>
                <span style={{ fontSize: "11px", color: "#64748b" }}>
                  {formatAiUsd(aiConfig.price_per_credit)}/credit · Img: {aiConfig.credits_per_image}⚡ ({formatAiUsd(aiConfig.image_cost_usd)}) · Title: {aiConfig.credits_per_title}⚡ ({formatAiUsd(aiConfig.title_cost_usd)})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Platform Add-ons & Automation Power-ups */}
        <div className="settings-plan-addons" style={{ marginTop: "28px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "8px" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    background: "#ecfdf5",
                    color: "#059669",
                    padding: "3px 9px",
                    borderRadius: "999px",
                    fontSize: "11px",
                    fontWeight: 700,
                  }}
                >
                  <LuZap /> POWER-UPS &amp; ADD-ONS
                </span>
                {addonPricingLoading && (
                  <span style={{ fontSize: "11px", color: "#64748b", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <LuLoader className="spin-icon" /> Syncing prices…
                  </span>
                )}
                {confirmingAddonReturn && (
                  <span style={{ fontSize: "11px", color: "#2563eb", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <LuLoader className="spin-icon" /> Confirming add-on payment…
                  </span>
                )}
              </div>
              <h3 style={{ fontSize: "18px", fontWeight: 800, margin: "6px 0 2px 0", color: "#0f172a" }}>
                Automation Add-ons &amp; Power-ups
              </h3>
              <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
                Extend your store automation with factory sourcing, 1-click order fulfillment, and AI vision tools. Live rates configured by platform settings.
              </p>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "16px" }}>
            {/* Featured Research Add-ons: Trending Products & Hand-Picked Products */}
            {[
              {
                key: "trending_products",
                title: "Trending Products",
                subtitle: "Curated Viral & Trending Feed",
                icon: <LuChartLine />,
                gradient: "linear-gradient(135deg, #f97316 0%, #ea580c 100%)",
                shadow: "0 4px 10px rgba(234, 88, 12, 0.25)",
                accent: "#ea580c",
                pillBg: "#ffedd5",
                bullets: [
                  "Daily viral & trending AliExpress winners updated by analysts",
                  "Market-filtered by your connected eBay marketplace region",
                  "Category & sub-niche filtering with 1-click Draft import",
                  "Includes supplier links and suggested pricing signals",
                ],
                curatedType: "trending",
              },
              {
                key: "hand_picked_products",
                title: "Hand-Picked Products",
                subtitle: "Vetted High-Margin Winners Vault",
                icon: <LuBadgeCheck />,
                gradient: "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)",
                shadow: "0 4px 10px rgba(79, 70, 229, 0.25)",
                accent: "#4f46e5",
                pillBg: "#e0e7ff",
                bullets: [
                  "Hand-selected products vetted for profitability & demand",
                  "Pre-verified AliExpress sellers & international shipping options",
                  "Localized product catalog matched to your eBay store country",
                  "1-click product import directly into your Drafts queue",
                ],
                curatedType: "hand_picked",
              },
            ].map((meta) => {
              const cfg = addonPricing?.[meta.key] ?? {};
              const enabled = cfg.enabled !== false;
              const price = Math.max(0, Number(cfg.price ?? 0));
              const billingMode = cfg.billing_mode === "one_time" ? "one_time" : "monthly";
              const isFree = enabled && price <= 0;
              const entitled = Boolean(cfg.entitled) || isFree || user?.role === "super_admin";
              const sub = cfg.subscription;
              const cancelPending = Boolean(sub?.cancel_at_period_end);
              const periodEnd = sub?.current_period_end;
              const isVaUser = user?.role === "va" || Boolean(user?.parent_id);

              let statusText = "Add-on";
              let statusStyle = {
                background: meta.pillBg,
                color: meta.accent,
                border: `1px solid ${meta.accent}33`,
              };

              if (!enabled && !entitled) {
                statusText = "Disabled";
                statusStyle = { background: "#f1f5f9", color: "#64748b", border: "1px solid #e2e8f0" };
              } else if (cfg.access_source === "super_admin") {
                statusText = "Admin Access";
                statusStyle = { background: "#ede9fe", color: "#5b21b6", border: "1px solid #ddd6fe" };
              } else if (cfg.access_source === "plan_override") {
                statusText = "Included in Plan";
                statusStyle = { background: "#ecfdf5", color: "#059669", border: "1px solid #a7f3d0" };
              } else if (isFree) {
                statusText = "Included Free";
                statusStyle = { background: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0" };
              } else if (entitled && cancelPending) {
                statusText = `Cancels ${formatBillingDate(periodEnd)}`;
                statusStyle = { background: "#fffbeb", color: "#b45309", border: "1px solid #fde68a" };
              } else if (entitled) {
                statusText = "Active";
                statusStyle = { background: "#ecfdf5", color: "#059669", border: "1px solid #a7f3d0" };
              }

              return (
                <article
                  key={meta.key}
                  style={{
                    padding: "20px",
                    borderRadius: "14px",
                    border: entitled ? `1px solid ${meta.accent}44` : "1px solid #e2e8f0",
                    background: "#ffffff",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                    transition: "all 0.2s ease",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px", gap: "8px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <div
                          style={{
                            width: "42px",
                            height: "42px",
                            borderRadius: "10px",
                            background: meta.gradient,
                            color: "#ffffff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "20px",
                            boxShadow: meta.shadow,
                            flexShrink: 0,
                          }}
                        >
                          {meta.icon}
                        </div>
                        <div>
                          <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                            {meta.title}
                          </h4>
                          <span style={{ fontSize: "12px", color: "#64748b" }}>
                            {meta.subtitle}
                          </span>
                        </div>
                      </div>
                      <span
                        style={{
                          ...statusStyle,
                          padding: "3px 10px",
                          borderRadius: "999px",
                          fontSize: "11px",
                          fontWeight: 700,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {statusText}
                      </span>
                    </div>

                    <div
                      style={{
                        background: "#f8fafc",
                        border: "1px solid #e2e8f0",
                        borderRadius: "8px",
                        padding: "10px 12px",
                        marginBottom: "14px",
                        display: "flex",
                        alignItems: "baseline",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: "6px",
                      }}
                    >
                      <div>
                        <span style={{ fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
                          {isFree ? "Free" : `$${price.toFixed(2)}`}
                        </span>
                        <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
                          {isFree
                            ? " included with plan"
                            : billingMode === "monthly"
                            ? " / month"
                            : " one-time unlock"}
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: "11px",
                          color: meta.accent,
                          fontWeight: 700,
                          background: meta.pillBg,
                          padding: "2px 8px",
                          borderRadius: "4px",
                        }}
                      >
                        {entitled && sub?.billing_type === "monthly" && periodEnd
                          ? cancelPending
                            ? `Ends ${formatBillingDate(periodEnd)}`
                            : `Renews ${formatBillingDate(periodEnd)}`
                          : billingMode === "monthly"
                          ? "Monthly Plan"
                          : "One-Time Unlock"}
                      </span>
                    </div>

                    <p style={{ fontSize: "12px", color: "#475569", margin: "0 0 14px 0", lineHeight: "1.5" }}>
                      {cfg.description || meta.description}
                    </p>

                    <ul style={{ margin: "0 0 16px 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" }}>
                      {meta.bullets.map((feat, idx) => (
                        <li key={idx} style={{ display: "flex", alignItems: "flex-start", gap: "8px", fontSize: "12px", color: "#334155" }}>
                          <span style={{ color: meta.accent, fontSize: "14px", lineHeight: "16px", flexShrink: 0 }}>✓</span>
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f1f5f9", paddingTop: "14px", gap: "10px", flexWrap: "wrap" }}>
                    {isVaUser ? (
                      entitled ? (
                        <button
                          type="button"
                          className="plans-settings__btn plans-settings__btn--primary"
                          onClick={() => navigate(`/marketplace?curated=${meta.curatedType}`)}
                          style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", padding: "8px 14px", marginLeft: "auto" }}
                        >
                          <span>Open Feed</span>
                          <LuArrowUpRight />
                        </button>
                      ) : (
                        <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
                          Managed by Store Owner
                        </span>
                      )
                    ) : !enabled && !entitled ? (
                      <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
                        Currently unavailable
                      </span>
                    ) : entitled ? (
                      <>
                        {sub?.status === "active" && sub?.billing_type === "monthly" && !cancelPending ? (
                          <button
                            type="button"
                            className="plans-settings__ghost-btn"
                            onClick={() => setCancelAddonTarget({ ...cfg, key: meta.key, title: meta.title })}
                            style={{ fontSize: "12px", padding: "8px 12px" }}
                          >
                            Cancel Renewal
                          </button>
                        ) : sub?.cancel_at_period_end && enabled && price > 0 ? (
                          <button
                            type="button"
                            className="plans-settings__ghost-btn"
                            onClick={() => setPurchaseAddonTarget({ ...cfg, key: meta.key, title: meta.title })}
                            style={{ fontSize: "12px", padding: "8px 12px" }}
                          >
                            Renew Add-on
                          </button>
                        ) : (
                          <span style={{ fontSize: "12px", color: "#059669", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            <LuCheck /> Unlocked
                          </span>
                        )}
                        <button
                          type="button"
                          className="plans-settings__btn plans-settings__btn--primary"
                          onClick={() => navigate(`/marketplace?curated=${meta.curatedType}`)}
                          style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", padding: "8px 14px" }}
                        >
                          <span>Open Feed</span>
                          <LuArrowUpRight />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="plans-settings__ghost-btn"
                          onClick={() => navigate(`/marketplace?curated=${meta.curatedType}`)}
                          style={{ fontSize: "12px", padding: "8px 12px" }}
                        >
                          View Feed
                        </button>
                        <button
                          type="button"
                          className="plans-settings__btn plans-settings__btn--primary"
                          disabled={confirmingAddonReturn}
                          onClick={() => setPurchaseAddonTarget({ ...cfg, key: meta.key, title: meta.title })}
                          style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", padding: "8px 14px" }}
                        >
                          <LuLock />
                          <span>Unlock (${price.toFixed(2)})</span>
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}

            {/* 1. Order Processing Automation Card */}
            <article
              style={{
                padding: "20px",
                borderRadius: "14px",
                border: "1px solid #e2e8f0",
                background: "#ffffff",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                transition: "all 0.2s ease",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div
                      style={{
                        width: "42px",
                        height: "42px",
                        borderRadius: "10px",
                        background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
                        color: "#ffffff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "20px",
                        boxShadow: "0 4px 10px rgba(2, 132, 199, 0.25)",
                      }}
                    >
                      <LuShoppingCart />
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                        Order Processing
                      </h4>
                      <span style={{ fontSize: "12px", color: "#64748b" }}>
                        Automated AliExpress Fulfillment
                      </span>
                    </div>
                  </div>
                  <span
                    style={{
                      background: "#ecfdf5",
                      color: "#059669",
                      padding: "3px 10px",
                      borderRadius: "999px",
                      fontSize: "11px",
                      fontWeight: 700,
                      border: "1px solid #a7f3d0",
                    }}
                  >
                    Active
                  </span>
                </div>

                {/* Pricing Banner */}
                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    padding: "10px 12px",
                    marginBottom: "14px",
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "6px",
                  }}
                >
                  <div>
                    <span style={{ fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
                      ${Number(addonPricing?.order_processing?.price_per_order ?? 0.30).toFixed(2)}
                    </span>
                    <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}> / processed order</span>
                  </div>
                  {addonPricing?.order_processing?.monthly_unlimited_price && (
                    <span style={{ fontSize: "11px", color: "#0284c7", fontWeight: 700, background: "#e0f2fe", padding: "2px 8px", borderRadius: "4px" }}>
                      Unlimited: ${Number(addonPricing.order_processing.monthly_unlimited_price).toFixed(2)}/mo
                    </span>
                  )}
                </div>

                <p style={{ fontSize: "12px", color: "#475569", margin: "0 0 14px 0", lineHeight: "1.5" }}>
                  {addonPricing?.order_processing?.description || "Automated 1-click & bulk AliExpress order fulfillment, address normalization, and tracking synchronization."}
                </p>

                {/* Feature Bullet Points */}
                <ul style={{ margin: "0 0 16px 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {[
                    "1-Click & bulk order placement directly to AliExpress",
                    "Intelligent address normalization & state code matching",
                    "Real-time stock & price sanity check prior to purchase",
                    "Deducted seamlessly from your Processing Wallet",
                  ].map((feat, idx) => (
                    <li key={idx} style={{ display: "flex", alignItems: "flex-start", gap: "8px", fontSize: "12px", color: "#334155" }}>
                      <span style={{ color: "#059669", fontSize: "14px", lineHeight: "16px", flexShrink: 0 }}>✓</span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f1f5f9", paddingTop: "14px", gap: "10px" }}>
                <button
                  type="button"
                  className="plans-settings__ghost-btn"
                  onClick={() => {
                    setActivePrimaryTab("Supplier Settings");
                    patchInnerTab("Orders");
                  }}
                  style={{ fontSize: "12px", padding: "8px 12px" }}
                >
                  Order Settings
                </button>
                <button
                  type="button"
                  className="plans-settings__btn plans-settings__btn--primary"
                  onClick={() => navigate("/orders")}
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", padding: "8px 14px" }}
                >
                  <span>Go to Orders</span>
                  <LuArrowUpRight />
                </button>
              </div>
            </article>

            {/* 2. VIP Product Sourcing Requests Card */}
            <article
              style={{
                padding: "20px",
                borderRadius: "14px",
                border: "1px solid #e2e8f0",
                background: "#ffffff",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                transition: "all 0.2s ease",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div
                      style={{
                        width: "42px",
                        height: "42px",
                        borderRadius: "10px",
                        background: "linear-gradient(135deg, #a855f7 0%, #7e22ce 100%)",
                        color: "#ffffff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "20px",
                        boxShadow: "0 4px 10px rgba(168, 85, 247, 0.25)",
                      }}
                    >
                      <LuSearch />
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                        VIP Sourcing Requests
                      </h4>
                      <span style={{ fontSize: "12px", color: "#64748b" }}>
                        Factory Negotiation &amp; Best Quotes
                      </span>
                    </div>
                  </div>
                  <span
                    style={{
                      background: "#f5f3ff",
                      color: "#7c3aed",
                      padding: "3px 10px",
                      borderRadius: "999px",
                      fontSize: "11px",
                      fontWeight: 700,
                      border: "1px solid #ddd6fe",
                    }}
                  >
                    {addonPricing?.sourcing_requests?.included_free_monthly ?? 5} Free / Mo
                  </span>
                </div>

                {/* Pricing Banner */}
                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    padding: "10px 12px",
                    marginBottom: "14px",
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "6px",
                  }}
                >
                  <div>
                    <span style={{ fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
                      ${Number(addonPricing?.sourcing_requests?.price_per_request ?? 1.50).toFixed(2)}
                    </span>
                    <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}> / extra request</span>
                  </div>
                  <span style={{ fontSize: "11px", color: "#7c3aed", fontWeight: 700, background: "#ede9fe", padding: "2px 8px", borderRadius: "4px" }}>
                    5-Pack: ${Number(addonPricing?.sourcing_requests?.bulk_pack_5_price ?? 6.00).toFixed(2)}
                  </span>
                </div>

                <p style={{ fontSize: "12px", color: "#475569", margin: "0 0 14px 0", lineHeight: "1.5" }}>
                  {addonPricing?.sourcing_requests?.description || "Get dedicated agent sourcing quotes from verified factory suppliers with guaranteed 24-48h turnaround."}
                </p>

                {/* Feature Bullet Points */}
                <ul style={{ margin: "0 0 16px 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {[
                    "Direct negotiation with verified AliExpress & factory suppliers",
                    "Guaranteed 24-48h turnaround with wholesale tier pricing",
                    "1-Click direct product import with pre-mapped variations",
                    "Sample quality confirmation & fast track shipping routes",
                  ].map((feat, idx) => (
                    <li key={idx} style={{ display: "flex", alignItems: "flex-start", gap: "8px", fontSize: "12px", color: "#334155" }}>
                      <span style={{ color: "#7c3aed", fontSize: "14px", lineHeight: "16px", flexShrink: 0 }}>✓</span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f1f5f9", paddingTop: "14px", gap: "10px" }}>
                <button
                  type="button"
                  className="plans-settings__ghost-btn"
                  onClick={() => navigate("/sourcing")}
                  style={{ fontSize: "12px", padding: "8px 12px" }}
                >
                  View Sourcing Quotes
                </button>
                <button
                  type="button"
                  className="plans-settings__btn plans-settings__btn--primary"
                  onClick={() => navigate("/sourcing")}
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", padding: "8px 14px" }}
                >
                  <LuPlus />
                  <span>New Request</span>
                </button>
              </div>
            </article>

            {/* 3. Auto-Tracking Synchronization Card */}
            <article
              style={{
                padding: "20px",
                borderRadius: "14px",
                border: "1px solid #e2e8f0",
                background: "#ffffff",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                transition: "all 0.2s ease",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div
                      style={{
                        width: "42px",
                        height: "42px",
                        borderRadius: "10px",
                        background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
                        color: "#ffffff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "20px",
                        boxShadow: "0 4px 10px rgba(16, 185, 129, 0.25)",
                      }}
                    >
                      <LuTruck />
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                        Auto-Tracking Sync
                      </h4>
                      <span style={{ fontSize: "12px", color: "#64748b" }}>
                        Carrier &amp; Tracking Auto-Upload
                      </span>
                    </div>
                  </div>
                  <span
                    style={{
                      background: "#f0fdf4",
                      color: "#16a34a",
                      padding: "3px 10px",
                      borderRadius: "999px",
                      fontSize: "11px",
                      fontWeight: 700,
                      border: "1px solid #bbf7d0",
                    }}
                  >
                    Included
                  </span>
                </div>

                {/* Pricing Banner */}
                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    padding: "10px 12px",
                    marginBottom: "14px",
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "6px",
                  }}
                >
                  <div>
                    <span style={{ fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
                      {Number(addonPricing?.auto_tracking?.price_per_order || 0) > 0
                        ? `$${Number(addonPricing.auto_tracking.price_per_order).toFixed(2)}`
                        : "Free"}
                    </span>
                    <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
                      {" "}{Number(addonPricing?.auto_tracking?.price_per_order || 0) > 0 ? "/ tracking sync" : "with your plan"}
                    </span>
                  </div>
                  <span style={{ fontSize: "11px", color: "#16a34a", fontWeight: 700, background: "#dcfce7", padding: "2px 8px", borderRadius: "4px" }}>
                    Multi-Carrier
                  </span>
                </div>

                <p style={{ fontSize: "12px", color: "#475569", margin: "0 0 14px 0", lineHeight: "1.5" }}>
                  {addonPricing?.auto_tracking?.description || "Automated tracking number retrieval and instant update to eBay buyers."}
                </p>

                {/* Feature Bullet Points */}
                <ul style={{ margin: "0 0 16px 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {[
                    "Continuous tracking number fetching from AliExpress",
                    "Automatic carrier detection: Cainiao, USPS, FedEx, DHL",
                    "Instant dispatch confirmation & tracking push to eBay buyers",
                    "Protects seller performance metrics against Late Shipment marks",
                  ].map((feat, idx) => (
                    <li key={idx} style={{ display: "flex", alignItems: "flex-start", gap: "8px", fontSize: "12px", color: "#334155" }}>
                      <span style={{ color: "#16a34a", fontSize: "14px", lineHeight: "16px", flexShrink: 0 }}>✓</span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f1f5f9", paddingTop: "14px", gap: "10px" }}>
                <button
                  type="button"
                  className="plans-settings__ghost-btn"
                  onClick={() => setActivePrimaryTab("Store Settings")}
                  style={{ fontSize: "12px", padding: "8px 12px" }}
                >
                  Store Settings
                </button>
                <button
                  type="button"
                  className="plans-settings__btn plans-settings__btn--primary"
                  onClick={() => navigate("/orders")}
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", padding: "8px 14px" }}
                >
                  <span>View Tracked Orders</span>
                  <LuArrowUpRight />
                </button>
              </div>
            </article>

            {/* 4. AI Studio Credits Power-Up Card */}
            <article
              style={{
                padding: "20px",
                borderRadius: "14px",
                border: "1px solid #e2e8f0",
                background: "#ffffff",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                transition: "all 0.2s ease",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div
                      style={{
                        width: "42px",
                        height: "42px",
                        borderRadius: "10px",
                        background: "linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)",
                        color: "#ffffff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "20px",
                        boxShadow: "0 4px 10px rgba(236, 72, 153, 0.25)",
                      }}
                    >
                      <LuSparkles />
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
                        AI Studio Credits
                      </h4>
                      <span style={{ fontSize: "12px", color: "#64748b" }}>
                        OpenAI DALL-E &amp; Vision Generation
                      </span>
                    </div>
                  </div>
                  <span
                    style={{
                      background: "#fdf2f8",
                      color: "#db2777",
                      padding: "3px 10px",
                      borderRadius: "999px",
                      fontSize: "11px",
                      fontWeight: 700,
                      border: "1px solid #fbcfe8",
                    }}
                  >
                    Active
                  </span>
                </div>

                {/* Pricing / Balance Banner */}
                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: "8px",
                    padding: "10px 12px",
                    marginBottom: "14px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                    <div>
                      <span style={{ fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
                        {aiCredits.toLocaleString()}
                      </span>
                      <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}> Available Credits</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAiCreditsModalOpen(true)}
                      style={{
                        background: "#fdf2f8",
                        color: "#db2777",
                        border: "1px solid #fbcfe8",
                        borderRadius: "4px",
                        padding: "2px 8px",
                        fontSize: "11px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      + Top Up
                    </button>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                      gap: "6px",
                      paddingTop: "8px",
                      borderTop: "1px solid #e2e8f0",
                      fontSize: "11px",
                    }}
                  >
                    <div>
                      <span style={{ color: "#64748b", display: "block" }}>Per Credit</span>
                      <strong style={{ color: "#059669" }}>{formatAiUsd(aiConfig.price_per_credit)}</strong>
                    </div>
                    <div>
                      <span style={{ color: "#64748b", display: "block" }}>Per Image</span>
                      <strong style={{ color: "#0f172a" }}>
                        {aiConfig.credits_per_image}⚡ ({formatAiUsd(aiConfig.image_cost_usd)})
                      </strong>
                    </div>
                    <div>
                      <span style={{ color: "#64748b", display: "block" }}>Per Title</span>
                      <strong style={{ color: "#0f172a" }}>
                        {aiConfig.credits_per_title}⚡ ({formatAiUsd(aiConfig.title_cost_usd)})
                      </strong>
                    </div>
                  </div>
                </div>

                <p style={{ fontSize: "12px", color: "#475569", margin: "0 0 14px 0", lineHeight: "1.5" }}>
                  Generate studio-grade product photos, lifestyle mockups, and high-converting marketing creatives powered by modern generative models.
                </p>

                {/* Feature Bullet Points */}
                <ul style={{ margin: "0 0 16px 0", padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "8px" }}>
                  {[
                    "Studio-grade product photo cleanups and background replacements",
                    "Custom lifestyle and infomercial scene generation",
                    "Vision enhancement model optimizes prompts automatically",
                    "Instant download & 1-click update to your active listings",
                  ].map((feat, idx) => (
                    <li key={idx} style={{ display: "flex", alignItems: "flex-start", gap: "8px", fontSize: "12px", color: "#334155" }}>
                      <span style={{ color: "#db2777", fontSize: "14px", lineHeight: "16px", flexShrink: 0 }}>✓</span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f1f5f9", paddingTop: "14px", gap: "10px" }}>
                <button
                  type="button"
                  className="plans-settings__ghost-btn"
                  onClick={() => navigate("/ai-video-generation")}
                  style={{ fontSize: "12px", padding: "8px 12px" }}
                >
                  Open AI Studio
                </button>
                <button
                  type="button"
                  className="plans-settings__btn plans-settings__btn--primary"
                  onClick={() => setAiCreditsModalOpen(true)}
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", padding: "8px 14px" }}
                >
                  <LuSparkles />
                  <span>Buy Credits</span>
                </button>
              </div>
            </article>
          </div>
        </div>

        {/* Marketplace Store Channels Grid */}
        <div style={{ marginTop: "28px" }}>
          <div style={{ marginBottom: "14px" }}>
            <h3 style={{ fontSize: "16px", fontWeight: 800, margin: "0 0 2px 0", color: "#0f172a" }}>
              Connected Marketplace Channels
            </h3>
            <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
              Manage integrated sales channels and store inventory sync.
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "16px" }}>
            {/* eBay Active Integration Card */}
            <article className="plans-settings__integration plans-settings__integration--connected" style={{ padding: "18px", borderRadius: "12px", border: "1px solid #e2e8f0", background: "#ffffff" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <PlanPlatformLogo logo="ebay" name="eBay" />
                  <div>
                    <h4 style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: "#1e293b" }}>eBay Store Integration</h4>
                    <span style={{ fontSize: "12px", color: "#64748b" }}>
                      {ebayConnected
                        ? (primaryEbayConnection?.ebay_username ? `@${primaryEbayConnection.ebay_username} (${primaryEbayConnection.site_id ?? "eBay US"})` : `${ebayConnections.length} accounts linked`)
                        : "Direct API Integration"}
                    </span>
                  </div>
                </div>
                <span className={`plans-settings__status ${ebayConnected ? "plans-settings__status--connected" : "plans-settings__status--idle"}`}>
                  {ebayConnected ? "Connected" : "Not connected"}
                </span>
              </div>

              <p style={{ fontSize: "12px", color: "#64748b", margin: "0 0 14px 0", lineHeight: "1.5" }}>
                Sync active listings, automate price &amp; stock monitoring, and push tracking numbers directly to eBay buyers.
              </p>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f1f5f9", paddingTop: "12px" }}>
                <button
                  type="button"
                  className="plans-settings__ghost-btn"
                  onClick={() => setActivePrimaryTab("Store Settings")}
                >
                  Manage in Store Settings
                </button>
                <button
                  type="button"
                  className={ebayConnected ? "plans-settings__btn plans-settings__btn--secondary" : "plans-settings__btn plans-settings__btn--primary"}
                  onClick={connectEbay}
                  disabled={ebayConnecting}
                >
                  {ebayConnecting ? "Opening eBay…" : ebayConnected ? "Add Another Account" : "Connect eBay"}
                </button>
              </div>
            </article>
          </div>
        </div>

        {/* Summarized Upcoming Marketplaces & Add-ons (Coming Soon) */}
        <div style={{ marginTop: "24px", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "18px 20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <div>
              <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#1e293b" }}>
                Upcoming Marketplace Channels &amp; Power-ups
              </h4>
              <p style={{ margin: "2px 0 0 0", fontSize: "12px", color: "#64748b" }}>
                Multi-channel expansion and additional research tools are in active development.
              </p>
            </div>
            <span style={{ background: "#ede9fe", color: "#6d28d9", fontSize: "11px", fontWeight: 700, padding: "3px 10px", borderRadius: "999px" }}>
              Coming Soon
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "10px" }}>
            {[
              { name: "Shopify", logo: "shop", note: "Direct store sync & automation" },
              { name: "Amazon", logo: "a", note: "FBA & merchant listing sync" },
              { name: "Facebook", logo: "f", note: "Marketplace listings & messages" },
              { name: "Wix", logo: "wix", note: "One-click product import" },
              { name: "WooCommerce", logo: "woo", note: "WordPress store automation" },
              { name: "Product Finding Hub", logo: "hub", note: "Best-seller research & analytics" },
            ].map((item) => (
              <div
                key={item.name}
                style={{
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  padding: "10px 12px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                  <PlanPlatformLogo logo={item.logo} name={item.name} />
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ fontSize: "12px", color: "#1e293b", display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {item.name}
                    </strong>
                    <span style={{ fontSize: "10px", color: "#64748b", display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {item.note}
                    </span>
                  </div>
                </div>
                <span
                  style={{
                    background: "#f1f5f9",
                    color: "#64748b",
                    fontSize: "10px",
                    fontWeight: 700,
                    padding: "2px 6px",
                    borderRadius: "4px",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  Soon
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Upgrade Callout Banner */}
        <article
          style={{
            marginTop: "20px",
            background: "linear-gradient(135deg, #eff6ff 0%, #f8fafc 100%)",
            border: "1px solid #bfdbfe",
            borderRadius: "12px",
            padding: "18px 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "14px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ width: "36px", height: "36px", borderRadius: "8px", background: "#dbeafe", color: "#2563eb", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "18px" }}>
              <LuCrown />
            </span>
            <div>
              <strong style={{ fontSize: "14px", color: "#1e293b", display: "block" }}>Ready to scale your store?</strong>
              <span style={{ fontSize: "12px", color: "#64748b" }}>Unlock higher listing limits, faster price/stock sync intervals, and multi-store automation.</span>
            </div>
          </div>
          <button
            type="button"
            className="plans-settings__btn plans-settings__btn--primary"
            onClick={() => navigate("/plans")}
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <span>Browse All Plans</span>
            <LuArrowUpRight />
          </button>
        </article>

        <ConfirmModal
          open={Boolean(addOnTermsTarget)}
          title={`Enable ${addOnTermsTarget?.title ?? "add-on"}?`}
          description={addOnTermsTarget?.copy}
          confirmLabel="Agree & Enable"
          danger={false}
          requireAgreement
          agreementLabel={
            <>
              I agree to the{" "}
              <a href="/terms-and-conditions" target="_blank" rel="noopener noreferrer">
                Terms &amp; Conditions
              </a>{" "}
              for this add-on.
            </>
          }
          onConfirm={confirmEnableAddOn}
          onClose={() => setAddOnTermsTarget(null)}
        />

        <BuyAiCreditsModal
          open={aiCreditsModalOpen}
          onClose={() => setAiCreditsModalOpen(false)}
        />

        <AddonPurchaseModal
          open={Boolean(purchaseAddonTarget)}
          addon={purchaseAddonTarget}
          onClose={() => setPurchaseAddonTarget(null)}
          onSuccess={() => {
            refreshAddonPricing();
            getPaymentHistory().then((h) => setPaymentHistory(h.data?.data ?? [])).catch(() => {});
            try { localStorage.setItem("autods_addon_updated_at", String(Date.now())); } catch { /* ignore storage errors */ }
          }}
        />

        <ConfirmModal
          open={Boolean(cancelAddonTarget)}
          title={`Cancel ${cancelAddonTarget?.title ?? "Add-on"} auto-renewal?`}
          description={`You will retain full access until the end of your current billing period${
            cancelAddonTarget?.subscription?.current_period_end
              ? ` (${formatBillingDate(cancelAddonTarget.subscription.current_period_end)})`
              : ""
          }, and you will not be billed again.`}
          confirmLabel="Cancel Auto-Renewal"
          cancelLabel="Keep Subscription"
          danger={true}
          saving={cancelingAddon}
          onConfirm={async () => {
            if (!cancelAddonTarget) return;
            setCancelingAddon(true);
            try {
              const res = await cancelAddonSubscription(cancelAddonTarget.key);
              toast.success(res.data?.message || `${cancelAddonTarget.title} renewal canceled.`);
              window.dispatchEvent(new CustomEvent("autods_refresh_addons"));
              try { localStorage.setItem("autods_addon_updated_at", String(Date.now())); } catch { /* ignore storage errors */ }
              await refreshAddonPricing();
              setCancelAddonTarget(null);
            } catch (err) {
              toast.error(err.response?.data?.error || err.response?.data?.message || "Failed to cancel subscription.");
            } finally {
              setCancelingAddon(false);
            }
          }}
          onClose={() => {
            if (!cancelingAddon) setCancelAddonTarget(null);
          }}
        />
      </section>
    );
  };

  const [profileName, setProfileName] = useState(user?.name ?? "");
  const [profileEmail, setProfileEmail] = useState(user?.email ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);

  useEffect(() => {
    if (user?.name) setProfileName(user.name);
    if (user?.email) setProfileEmail(user.email);
  }, [user?.name, user?.email]);

  const saveProfile = async () => {
    if (newPassword && newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    if (newPassword && newPassword.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    setProfileSaving(true);
    try {
      const payload = {};
      if (profileName !== user?.name)   payload.name  = profileName;
      if (profileEmail !== user?.email) payload.email = profileEmail;
      if (newPassword) {
        payload.current_password  = currentPassword;
        payload.password          = newPassword;
        payload.password_confirmation = confirmPassword;
      }
      if (!Object.keys(payload).length) {
        toast.info("No changes to save.");
        return;
      }
      await dispatch(updateProfileAction(payload));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } finally {
      setProfileSaving(false);
    }
  };

  const renderAccountBillingTab = () => {
    const activePlan = currentSubscription?.current_plan;
    const isOnFreeTrial = Boolean(currentSubscription?.is_on_free_trial);
    const isSignFreePlan = Boolean(activePlan?.is_sign_free && !currentSubscription?.is_plan_paid);
    const planExpires = currentSubscription?.plan_expires_at;
    const trialEndsAt = currentSubscription?.trial_ends_at || planExpires;
    const defaultMethod = paymentMethods.find((m) => m.is_default) ?? paymentMethods[0];
    const totalSpent = paymentHistory.reduce(
      (sum, tx) => sum + (tx.status === "completed" || !tx.status ? Number(tx.amount) : 0),
      0,
    );
    const userInitials = getUserInitials(profileName || user?.name, profileEmail || user?.email);
    const hasPasswordChange = Boolean(newPassword || confirmPassword || currentPassword);

    const handleSendInvoiceEmail = async (tx) => {
      if (!tx?.id || sendingInvoiceId) return;
      setSendingInvoiceId(tx.id);
      try {
        const res = await emailBillingInvoice(tx.id);
        toast.success(res.data?.message || "Invoice email sent.");
        if (res.data?.transaction) {
          setPaymentHistory((prev) =>
            prev.map((item) => (item.id === tx.id ? { ...item, ...res.data.transaction } : item)),
          );
        }
      } catch (err) {
        toast.error(err?.response?.data?.error || err?.message || "Failed to send invoice email.");
      } finally {
        setSendingInvoiceId(null);
      }
    };

    return (
      <section className="billing-settings card-wrapper">
        <header className="billing-settings__hero">
          <div className="billing-settings__hero-copy">
            <h2>Account &amp; Billing</h2>
            <p>Manage your profile, subscription, payment methods, and billing history in one place.</p>
          </div>
          <div className="billing-settings__hero-profile">
            <span className="billing-settings__avatar" aria-hidden="true">{userInitials}</span>
            <div>
              <strong>{profileName || user?.name || "Your Account"}</strong>
              <span>{profileEmail || user?.email || "—"}</span>
            </div>
          </div>
        </header>

        <div className="billing-settings__stats">
          <article className="billing-settings__stat">
            <span className="billing-settings__stat-icon billing-settings__stat-icon--plan"><LuCrown /></span>
            <div>
              <span className="billing-settings__stat-label">Current Plan</span>
              <strong>{activePlan?.title ?? "Free"}{isOnFreeTrial ? " (Trial)" : ""}</strong>
            </div>
          </article>
          <article className="billing-settings__stat">
            <span className="billing-settings__stat-icon billing-settings__stat-icon--renewal"><LuCalendar /></span>
            <div>
              <span className="billing-settings__stat-label">{isOnFreeTrial ? "Trial Ends" : "Renewal"}</span>
              <strong>
                {isOnFreeTrial && trialEndsAt
                  ? formatBillingDate(trialEndsAt)
                  : planExpires
                  ? formatBillingDate(planExpires)
                  : isSignFreePlan
                  ? "No expiry"
                  : activePlan
                  ? "Active"
                  : "—"}
              </strong>
            </div>
          </article>
          <article className="billing-settings__stat">
            <span className="billing-settings__stat-icon billing-settings__stat-icon--wallet"><LuWallet /></span>
            <div>
              <span className="billing-settings__stat-label">Payment Methods</span>
              <strong>{paymentMethods.length ? `${paymentMethods.length} saved` : "None"}</strong>
            </div>
          </article>
          <article className="billing-settings__stat">
            <span className="billing-settings__stat-icon billing-settings__stat-icon--spent"><LuReceipt /></span>
            <div>
              <span className="billing-settings__stat-label">Total Spent</span>
              <strong>${totalSpent.toFixed(2)}</strong>
            </div>
          </article>
        </div>

        <div className="billing-settings__layout">
          <div className="billing-settings__main">
            <article className="billing-settings__card">
              <div className="billing-settings__card-head">
                <div className="billing-settings__card-title">
                  <span className="billing-settings__card-icon"><LuUser /></span>
                  <div>
                    <h3>Profile Information</h3>
                    <p>Update your name and email address used across Auto DS.</p>
                  </div>
                </div>
              </div>
              <div className="billing-settings__fields billing-settings__fields--2">
                <label className="billing-settings__field">
                  <span>Full Name</span>
                  <input
                    className="marketplace-settings__control"
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder="Your name"
                  />
                </label>
                <label className="billing-settings__field">
                  <span>Email Address</span>
                  <input
                    className="marketplace-settings__control"
                    type="email"
                    value={profileEmail}
                    onChange={(e) => setProfileEmail(e.target.value)}
                    placeholder="your@email.com"
                  />
                </label>
              </div>
              {!hasPasswordChange ? (
                <div className="billing-settings__card-foot">
                  <button
                    type="button"
                    className="billing-settings__btn billing-settings__btn--primary"
                    onClick={saveProfile}
                    disabled={profileSaving}
                  >
                    {profileSaving ? <LuLoader className="spin-icon" /> : <LuCheck />}
                    <span>{profileSaving ? "Saving…" : "Save Profile"}</span>
                  </button>
                </div>
              ) : null}
            </article>

            <article className="billing-settings__card">
              <div className="billing-settings__card-head">
                <div className="billing-settings__card-title">
                  <span className="billing-settings__card-icon billing-settings__card-icon--security"><LuShield /></span>
                  <div>
                    <h3>Security</h3>
                    <p>Change your password to keep your account secure.</p>
                  </div>
                </div>
              </div>
              <div className="billing-settings__fields billing-settings__fields--2">
                <label className="billing-settings__field billing-settings__field--full">
                  <span>Current Password</span>
                  <input
                    className="marketplace-settings__control"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    autoComplete="current-password"
                  />
                </label>
                <label className="billing-settings__field">
                  <span>New Password</span>
                  <input
                    className="marketplace-settings__control"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                  />
                </label>
                <label className="billing-settings__field">
                  <span>Confirm New Password</span>
                  <input
                    className="marketplace-settings__control"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                  />
                </label>
              </div>
              {newPassword && newPassword.length < 8 ? (
                <p className="billing-settings__hint billing-settings__hint--warn">Password must be at least 8 characters.</p>
              ) : null}
              {newPassword && confirmPassword && newPassword !== confirmPassword ? (
                <p className="billing-settings__hint billing-settings__hint--warn">Passwords do not match.</p>
              ) : null}
              <div className="billing-settings__card-foot">
                <button
                  type="button"
                  className="billing-settings__btn billing-settings__btn--primary"
                  onClick={saveProfile}
                  disabled={profileSaving}
                >
                  {profileSaving ? <LuLoader className="spin-icon" /> : <LuShield />}
                  <span>{profileSaving ? "Saving…" : "Update Security"}</span>
                </button>
              </div>
            </article>
          </div>

          <aside className="billing-settings__sidebar">
            <article className={`billing-settings__plan-card ${activePlan ? "billing-settings__plan-card--active" : ""}`}>
              <div className="billing-settings__plan-card-top">
                <span className="billing-settings__plan-badge">{activePlan ? "Active Plan" : "No Plan"}</span>
                <LuCrown />
              </div>
              <h3>{activePlan?.title ?? "Start with a plan"}</h3>
              <p>
                {activePlan?.description
                  ?? "Unlock bulk imports, automated pricing, order sync, and more with a subscription."}
              </p>
              {activePlan ? (
                <ul className="billing-settings__plan-meta">
                  {activePlan.price != null ? (
                    <li>
                      <span>Price</span>
                      <strong>${Number(activePlan.price).toFixed(2)} {activePlan.currency ?? "USD"}</strong>
                    </li>
                  ) : null}
                  {planExpires ? (
                    <li>
                      <span>Renews</span>
                      <strong>{formatBillingDate(planExpires)}</strong>
                    </li>
                  ) : null}
                  {defaultMethod ? (
                    <li>
                      <span>Billing via</span>
                      <strong>{formatCardBrand(defaultMethod.brand ?? defaultMethod.provider)}</strong>
                    </li>
                  ) : null}
                </ul>
              ) : null}
              <div className="billing-settings__plan-actions">
                <button type="button" className="billing-settings__btn billing-settings__btn--primary" onClick={() => navigate("/plans")}>
                  <span>{activePlan ? "Upgrade Plan" : "View Plans"}</span>
                  <LuArrowUpRight />
                </button>
              </div>
            </article>

            <article className="billing-settings__card">
              <div className="billing-settings__card-head billing-settings__card-head--split">
                <div className="billing-settings__card-title">
                  <span className="billing-settings__card-icon billing-settings__card-icon--payment"><LuCreditCard /></span>
                  <div>
                    <h3>Payment Methods</h3>
                    <p>Cards and PayPal accounts used for subscriptions.</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="billing-settings__btn billing-settings__btn--ghost"
                  onClick={() => setShowAddPayment((cur) => !cur)}
                >
                  <LuPlus />
                  <span>{showAddPayment ? "Close" : "Add"}</span>
                </button>
              </div>

              <div className="billing-settings__methods">
                {paymentMethods.length ? (
                  paymentMethods.map((method) => (
                    <div
                      className={`billing-settings__method ${method.is_default ? "billing-settings__method--default" : ""}`}
                      key={method.id}
                    >
                      <div className="billing-settings__method-icon">
                        {method.provider === "paypal" ? "PP" : formatCardBrand(method.brand).slice(0, 2).toUpperCase()}
                      </div>
                      <div className="billing-settings__method-copy">
                        <strong>
                          {method.provider === "paypal"
                            ? "PayPal"
                            : `${formatCardBrand(method.brand)}${method.last4 ? ` •••• ${method.last4}` : ""}`}
                        </strong>
                        <span>
                          {method.provider === "paypal"
                            ? method.provider_method_id
                            : method.exp_month && method.exp_year
                              ? `Expires ${String(method.exp_month).padStart(2, "0")}/${String(method.exp_year).slice(-2)}`
                              : formatCardBrand(method.provider)}
                        </span>
                      </div>
                      <div className="billing-settings__method-actions">
                        {method.is_default ? <span className="billing-settings__pill">Default</span> : null}
                        <button
                          type="button"
                          className="billing-settings__icon-btn"
                          onClick={() => removePaymentMethod(method.id)}
                          aria-label="Remove payment method"
                        >
                          <LuTrash2 />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="billing-settings__empty billing-settings__empty--compact">
                    <LuCreditCard />
                    <strong>No payment method on file</strong>
                    <span>Add a card or PayPal account to purchase plans.</span>
                  </div>
                )}
              </div>

              {showAddPayment ? (
                <div className="billing-settings__add-panel">
                  <button
                    type="button"
                    className="billing-settings__add-option"
                    onClick={addStripePaymentMethod}
                    disabled={addingPayment}
                  >
                    <span className="billing-settings__add-option-icon"><LuCreditCard /></span>
                    <div>
                      <strong>Credit or Debit Card</strong>
                      <span>Secure checkout via Stripe</span>
                    </div>
                    {addingPayment ? <LuLoader className="spin-icon" /> : <LuArrowUpRight />}
                  </button>
                  <div className="billing-settings__add-paypal">
                    <label className="billing-settings__field">
                      <span>PayPal Email</span>
                      <div className="billing-settings__inline-input">
                        <LuMail />
                        <input
                          className="marketplace-settings__control"
                          type="email"
                          placeholder="you@paypal.com"
                          value={paypalEmail}
                          onChange={(e) => setPaypalEmail(e.target.value)}
                        />
                      </div>
                    </label>
                    <button
                      type="button"
                      className="billing-settings__btn billing-settings__btn--secondary"
                      onClick={addPayPalPaymentMethod}
                      disabled={addingPayment || !paypalEmail.trim()}
                    >
                      {addingPayment ? <LuLoader className="spin-icon" /> : null}
                      <span>{addingPayment ? "Saving…" : "Link PayPal"}</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </article>
          </aside>
        </div>

        <article className="billing-settings__card billing-settings__card--wide">
          <div className="billing-settings__card-head billing-settings__card-head--split">
            <div className="billing-settings__card-title">
              <span className="billing-settings__card-icon billing-settings__card-icon--history"><LuReceipt /></span>
              <div>
                <h3>Payment History</h3>
                <p>Recent charges and subscription payments.</p>
              </div>
            </div>
            {paymentHistory.length ? (
              <span className="billing-settings__pill billing-settings__pill--muted">{paymentHistory.length} transaction{paymentHistory.length === 1 ? "" : "s"}</span>
            ) : null}
          </div>

          {paymentHistory.length ? (
            <div className="billing-settings__history">
              <div className="billing-settings__history-head">
                <span>Date</span>
                <span>Description</span>
                <span>Provider</span>
                <span>Status</span>
                <span>Amount</span>
                <span>Invoice</span>
              </div>
              {paymentHistory.map((tx) => (
                <div className="billing-settings__history-row" key={tx.id}>
                  <span data-label="Date">{formatBillingDateTime(tx.created_at)}</span>
                  <span data-label="Description">
                    <strong>{tx.plan?.title ?? (tx.metadata?.addon_title ? `${tx.metadata.addon_title} Add-on` : "Plan purchase")}</strong>
                    <small>{tx.provider_payment_id ?? `#${tx.id}`}</small>
                  </span>
                  <span data-label="Provider" className="billing-settings__provider">{tx.provider ?? "—"}</span>
                  <span data-label="Status">
                    <span className={`billing-settings__status billing-settings__status--${(tx.status ?? "completed").toLowerCase()}`}>
                      {tx.status ?? "completed"}
                    </span>
                  </span>
                  <span data-label="Amount" className="billing-settings__amount">
                    ${Number(tx.amount).toFixed(2)} {tx.currency ?? "USD"}
                  </span>
                  <span data-label="Invoice">
                    {(tx.status ?? "completed").toLowerCase() === "completed" ? (
                      <button
                        type="button"
                        className="billing-settings__invoice-btn"
                        disabled={sendingInvoiceId === tx.id}
                        onClick={() => handleSendInvoiceEmail(tx)}
                      >
                        {sendingInvoiceId === tx.id ? <LuLoader className="spin-icon" /> : <LuMail />}
                        <span>{sendingInvoiceId === tx.id ? "Sending…" : "Email Invoice"}</span>
                      </button>
                    ) : (
                      <span style={{ color: "#9ca3af", fontSize: "11px" }}>—</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="billing-settings__empty">
              <LuReceipt />
              <strong>No payments yet</strong>
              <span>Your subscription charges and plan purchases will appear here.</span>
              <button type="button" className="billing-settings__btn billing-settings__btn--secondary" onClick={() => navigate("/plans")}>
                Browse Plans
              </button>
            </div>
          )}
        </article>
      </section>
    );
  };


  const renderVAsTab = () => {
    const activeVasCount = vas.filter((v) => v.is_active).length;

    return (
      <section className="vas-settings card-wrapper" style={{ padding: "28px" }}>
        {/* Header Hero */}
        <div className="settings-va-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "16px", marginBottom: "24px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  background: "#eff6ff",
                  color: "#2563eb",
                  padding: "3px 10px",
                  borderRadius: "999px",
                  fontSize: "11px",
                  fontWeight: 700,
                  border: "1px solid #bfdbfe",
                }}
              >
                <LuShieldCheck /> TEAM &amp; PERMISSIONS
              </span>
            </div>
            <h2 style={{ fontSize: "22px", fontWeight: 800, margin: "0 0 6px 0", color: "#0f172a" }}>
              Virtual Assistants (VAs)
            </h2>
            <p style={{ margin: 0, fontSize: "13px", color: "#64748b", maxWidth: "680px" }}>
              Add team members and assistants with role-based access. Grant permissions only to the specific modules each assistant needs to handle (e.g. Products, Orders, Customer Messages, or Sourcing).
            </p>
          </div>

          <button
            type="button"
            className="plans-settings__btn plans-settings__btn--primary"
            onClick={handleOpenAddVa}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 18px",
              fontSize: "13px",
              fontWeight: 700,
              borderRadius: "8px",
              boxShadow: "0 4px 12px rgba(37, 99, 235, 0.25)",
            }}
          >
            <LuUserPlus />
            <span>Add Virtual Assistant</span>
          </button>
        </div>

        {/* Stats Row */}
        <div className="settings-va-stats"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            background: "#f8fafc",
            border: "1px solid #e2e8f0",
            borderRadius: "10px",
            padding: "14px 18px",
            marginBottom: "24px",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#64748b" }}>Total Assistants:</span>
            <strong style={{ fontSize: "15px", color: "#0f172a" }}>{vas.length}</strong>
          </div>
          <div style={{ width: "1px", height: "18px", background: "#cbd5e1" }} />
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "13px", color: "#64748b" }}>Active:</span>
            <strong style={{ fontSize: "15px", color: "#059669" }}>{activeVasCount}</strong>
          </div>
          <div style={{ width: "1px", height: "18px", background: "#cbd5e1" }} />
          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#64748b", marginLeft: "auto" }}>
            <LuLock style={{ color: "#3b82f6" }} />
            <span>VAs log in with their own email &amp; only see store data matching assigned permissions.</span>
          </div>
        </div>

        {/* Main List / Table */}
        {vasLoading ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "60px 0", gap: "12px", color: "#64748b" }}>
            <LuLoader className="spin-icon" style={{ fontSize: "22px" }} />
            <span style={{ fontSize: "14px", fontWeight: 600 }}>Loading Virtual Assistants…</span>
          </div>
        ) : vas.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "50px 20px",
              background: "#ffffff",
              border: "1px dashed #cbd5e1",
              borderRadius: "14px",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                background: "#eff6ff",
                color: "#2563eb",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "24px",
                marginBottom: "14px",
              }}
            >
              <LuUsers />
            </div>
            <h3 style={{ fontSize: "17px", fontWeight: 700, margin: "0 0 6px 0", color: "#0f172a" }}>
              No Virtual Assistants Added Yet
            </h3>
            <p style={{ margin: "0 auto 20px auto", maxWidth: "520px", fontSize: "13px", color: "#64748b", lineHeight: "1.5" }}>
              Scale your e-commerce operations by inviting team members with role-based access. Grant permissions to Products, Orders, Customer Messages, or Sourcing without sharing your store owner credentials.
            </p>
            <button
              type="button"
              className="plans-settings__btn plans-settings__btn--primary"
              onClick={handleOpenAddVa}
              style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "10px 20px", fontSize: "13px" }}
            >
              <LuUserPlus />
              <span>Add Your First Virtual Assistant</span>
            </button>
          </div>
        ) : (
          <div className="settings-va-table-scroll" style={{ overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: "12px" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                  <th style={{ padding: "12px 18px", fontWeight: 700, color: "#475569", fontSize: "12px" }}>ASSISTANT</th>
                  <th style={{ padding: "12px 18px", fontWeight: 700, color: "#475569", fontSize: "12px" }}>MODULE PERMISSIONS</th>
                  <th style={{ padding: "12px 18px", fontWeight: 700, color: "#475569", fontSize: "12px" }}>STATUS</th>
                  <th style={{ padding: "12px 18px", fontWeight: 700, color: "#475569", fontSize: "12px" }}>CREATED</th>
                  <th style={{ padding: "12px 18px", fontWeight: 700, color: "#475569", fontSize: "12px", textAlign: "right" }}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {vas.map((va) => {
                  const allowedModules = Array.isArray(va.admin_modules) ? va.admin_modules : [];
                  const initials = getUserInitials(va.name, va.email);

                  return (
                    <tr
                      key={va.id}
                      style={{
                        borderBottom: "1px solid #f1f5f9",
                        transition: "background 0.15s ease",
                      }}
                    >
                      {/* Name & Email */}
                      <td style={{ padding: "14px 18px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                          <div
                            style={{
                              width: "36px",
                              height: "36px",
                              borderRadius: "50%",
                              background: "linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)",
                              color: "#ffffff",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: 700,
                              fontSize: "12px",
                              flexShrink: 0,
                            }}
                          >
                            {initials}
                          </div>
                          <div>
                            <strong style={{ fontSize: "14px", color: "#0f172a", display: "block" }}>
                              {va.name}
                            </strong>
                            <span style={{ fontSize: "12px", color: "#64748b" }}>
                              {va.email}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Module Permissions */}
                      <td style={{ padding: "14px 18px" }}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", maxWidth: "420px" }}>
                          {allowedModules.length === 0 ? (
                            <span style={{ fontSize: "12px", color: "#94a3b8" }}>No permissions assigned</span>
                          ) : (
                            allowedModules.map((modId) => {
                              const meta = VA_MODULES.find((m) => m.id === modId) || {
                                label: modId,
                                color: "#475569",
                                bg: "#f1f5f9",
                                border: "#e2e8f0",
                              };
                              return (
                                <span
                                  key={modId}
                                  style={{
                                    fontSize: "11px",
                                    fontWeight: 650,
                                    padding: "2px 8px",
                                    borderRadius: "6px",
                                    background: meta.bg,
                                    color: meta.color,
                                    border: `1px solid ${meta.border}`,
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {meta.label}
                                </span>
                              );
                            })
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td style={{ padding: "14px 18px" }}>
                        <button
                          type="button"
                          onClick={() => handleToggleVaStatus(va)}
                          title="Click to toggle active status"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            padding: "3px 9px",
                            borderRadius: "999px",
                            fontSize: "11px",
                            fontWeight: 700,
                            border: "none",
                            cursor: "pointer",
                            background: va.is_active ? "#ecfdf5" : "#f1f5f9",
                            color: va.is_active ? "#059669" : "#64748b",
                          }}
                        >
                          <span
                            style={{
                              width: "6px",
                              height: "6px",
                              borderRadius: "50%",
                              background: va.is_active ? "#10b981" : "#94a3b8",
                            }}
                          />
                          <span>{va.is_active ? "Active" : "Disabled"}</span>
                        </button>
                      </td>

                      {/* Created */}
                      <td style={{ padding: "14px 18px", color: "#64748b", fontSize: "12px", whiteSpace: "nowrap" }}>
                        {va.created_at ? new Date(va.created_at).toLocaleDateString() : "—"}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: "14px 18px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                          <button
                            type="button"
                            onClick={() => handleOpenEditVa(va)}
                            title="Edit permissions & details"
                            style={{
                              width: "32px",
                              height: "32px",
                              borderRadius: "6px",
                              border: "1px solid #e2e8f0",
                              background: "#ffffff",
                              color: "#334155",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              transition: "all 0.15s ease",
                            }}
                          >
                            <LuPencil style={{ fontSize: "14px" }} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteVa(va)}
                            disabled={vaDeletingId === va.id}
                            title="Remove Virtual Assistant"
                            style={{
                              width: "32px",
                              height: "32px",
                              borderRadius: "6px",
                              border: "1px solid #fee2e2",
                              background: "#fef2f2",
                              color: "#dc2626",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              cursor: "pointer",
                              transition: "all 0.15s ease",
                            }}
                          >
                            {vaDeletingId === va.id ? (
                              <LuLoader className="spin-icon" style={{ fontSize: "14px" }} />
                            ) : (
                              <LuTrash2 style={{ fontSize: "14px" }} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  };

  const renderVaModal = () => {
    return (
      <div
        className="marketplace-settings__modal"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 99999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
        }}
      >
        <button
          type="button"
          className="marketplace-settings__modal-backdrop"
          onClick={() => setVaModalOpen(false)}
          aria-label="Close modal"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(4px)",
            border: "none",
            cursor: "pointer",
          }}
        />

        <div
          className="marketplace-settings__modal-content"
          style={{
            position: "relative",
            zIndex: 1,
            background: "#ffffff",
            borderRadius: "16px",
            width: "100%",
            maxWidth: "600px",
            maxHeight: "92vh",
            display: "flex",
            flexDirection: "column",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.2)",
            overflow: "hidden",
          }}
        >
          {/* Modal Header */}
          <div
            style={{
              padding: "20px 24px",
              borderBottom: "1px solid #e2e8f0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: "17px", fontWeight: 700, color: "#0f172a" }}>
                {editingVa ? "Edit Virtual Assistant" : "Add Virtual Assistant"}
              </h3>
              <p style={{ margin: "2px 0 0 0", fontSize: "12px", color: "#64748b" }}>
                {editingVa
                  ? "Update login credentials and manage allowed module permissions."
                  : "Set up login credentials and choose which modules this assistant can access."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setVaModalOpen(false)}
              style={{
                background: "#f1f5f9",
                border: "none",
                borderRadius: "8px",
                width: "32px",
                height: "32px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#64748b",
                cursor: "pointer",
              }}
            >
              <LuX />
            </button>
          </div>

          {/* Modal Body Form */}
          <form onSubmit={handleSaveVa} style={{ display: "flex", flexDirection: "column", overflow: "hidden", flex: 1 }}>
            <div style={{ padding: "20px 24px", overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Name Field */}
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 650, color: "#334155", marginBottom: "6px" }}>
                  Assistant Full Name <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  value={vaFormData.name}
                  onChange={(e) => setVaFormData((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Alex Rivera"
                  className="marketplace-settings__control"
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                />
              </div>

              {/* Email Field */}
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 650, color: "#334155", marginBottom: "6px" }}>
                  Login Email Address <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <input
                  type="email"
                  required
                  value={vaFormData.email}
                  onChange={(e) => setVaFormData((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="e.g. alex@yourstore.com"
                  className="marketplace-settings__control"
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                />
              </div>

              {/* Password Field */}
              <div>
                <label style={{ display: "block", fontSize: "13px", fontWeight: 650, color: "#334155", marginBottom: "6px" }}>
                  Password {editingVa ? <span style={{ fontSize: "11px", fontWeight: 400, color: "#64748b" }}>(leave blank to keep unchanged)</span> : <span style={{ color: "#ef4444" }}>*</span>}
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    type={showVaPassword ? "text" : "password"}
                    required={!editingVa}
                    value={vaFormData.password}
                    onChange={(e) => setVaFormData((prev) => ({ ...prev, password: e.target.value }))}
                    placeholder={editingVa ? "••••••••" : "At least 6 characters"}
                    className="marketplace-settings__control"
                    style={{ width: "100%", padding: "10px 40px 10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowVaPassword(!showVaPassword)}
                    style={{
                      position: "absolute",
                      right: 10,
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      color: "#64748b",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {showVaPassword ? <LuEyeOff /> : <LuEye />}
                  </button>
                </div>
              </div>

              {/* Active Toggle */}
              <div style={{ display: "flex", alignItems: "center", gap: "8px", paddingTop: "2px" }}>
                <input
                  type="checkbox"
                  id="va-active-checkbox"
                  checked={vaFormData.is_active}
                  onChange={(e) => setVaFormData((prev) => ({ ...prev, is_active: e.target.checked }))}
                  style={{ width: "16px", height: "16px", accentColor: "#2563eb", cursor: "pointer" }}
                />
                <label htmlFor="va-active-checkbox" style={{ fontSize: "13px", fontWeight: 600, color: "#334155", cursor: "pointer" }}>
                  Account Active (allows VA to sign in)
                </label>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  background: "#f5f3ff",
                  border: "1px solid #ddd6fe",
                  color: "#4c1d95",
                  fontSize: "12px",
                  lineHeight: 1.45,
                }}
              >
                <LuMail style={{ fontSize: "15px", flexShrink: 0, marginTop: "2px", color: "#6d28d9" }} />
                <span>
                  {editingVa
                    ? "If you set a new password above, updated login credentials and module permissions will be emailed automatically to this Virtual Assistant."
                    : "Login credentials, portal URL, and assigned module permissions are automatically sent to this Virtual Assistant's email when created."}
                </span>
              </div>

              {/* Module Permissions Granular Selection */}
              <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "16px", marginTop: "4px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                      Module Permissions <span style={{ color: "#ef4444" }}>*</span>
                    </label>
                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                      Select which sections of your AutoDS store this assistant can view and operate.
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      onClick={handleSelectAllVaModules}
                      style={{ fontSize: "11px", color: "#2563eb", background: "none", border: "none", cursor: "pointer", fontWeight: 650 }}
                    >
                      Select All
                    </button>
                    <span style={{ color: "#cbd5e1" }}>•</span>
                    <button
                      type="button"
                      onClick={handleDeselectAllVaModules}
                      style={{ fontSize: "11px", color: "#64748b", background: "none", border: "none", cursor: "pointer", fontWeight: 650 }}
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {VA_MODULES.map((mod) => {
                    const isChecked = vaFormData.modules.includes(mod.id);

                    return (
                      <div
                        key={mod.id}
                        onClick={() => handleToggleVaModule(mod.id)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "12px",
                          padding: "10px 14px",
                          borderRadius: "10px",
                          border: `1px solid ${isChecked ? "#93c5fd" : "#e2e8f0"}`,
                          background: isChecked ? "#f0f7ff" : "#ffffff",
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}} // handled by div onClick
                          style={{ width: "16px", height: "16px", accentColor: "#2563eb", cursor: "pointer", flexShrink: 0 }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <strong style={{ fontSize: "13px", color: isChecked ? "#1e40af" : "#1e293b", display: "block" }}>
                            {mod.label}
                          </strong>
                          <span style={{ fontSize: "11px", color: "#64748b", display: "block" }}>
                            {mod.description}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div
              style={{
                padding: "16px 24px",
                borderTop: "1px solid #e2e8f0",
                background: "#f8fafc",
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
              }}
            >
              <button
                type="button"
                className="plans-settings__ghost-btn"
                onClick={() => setVaModalOpen(false)}
                disabled={vaSaving}
                style={{ padding: "8px 16px", fontSize: "13px" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="plans-settings__btn plans-settings__btn--primary"
                disabled={vaSaving}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "8px 20px", fontSize: "13px" }}
              >
                {vaSaving ? <LuLoader className="spin-icon" /> : editingVa ? <LuShieldCheck /> : <LuUserPlus />}
                <span>{vaSaving ? "Saving…" : editingVa ? "Save Changes" : "Create Assistant"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  const renderInnerTab = () => {
    if (activeInnerTab === "Pricing") {
      return renderPricingTab();
    }

    if (activeInnerTab === "Orders") {
      return renderOrdersTab();
    }

    if (activeInnerTab === "General") {
      return renderGeneralTab();
    }

    return renderListerTab();
  };

  return (
    <section className="marketplace-settings-page">
      <nav className="marketplace-settings__primary-tabs" aria-label="Settings sections">
        {visiblePrimaryTabs.map((tab) => (
          <button
            type="button"
            key={tab}
            className={`marketplace-settings__primary-tab ${activePrimaryTab === tab ? "marketplace-settings__primary-tab--active" : ""}`}
            aria-pressed={activePrimaryTab === tab}
            onClick={() => setActivePrimaryTab(tab)}
          >
            {tab}
          </button>
        ))}
      </nav>

      {activePrimaryTab === "Supplier Settings" ? (
        <div className="marketplace-settings__workspace">
          {renderSupplierSidebar()}
          <div className="marketplace-settings__panel card-wrapper">
            <div className="marketplace-settings__inner-tabs" role="tablist" aria-label="Supplier settings tabs">
              {settingsInnerTabs.map((tab) => {
                const isActiveTab = Boolean(activeSupplier) && activeInnerTab === tab;
                return (
                  <button
                    type="button"
                    key={tab}
                    className={`marketplace-settings__inner-tab ${isActiveTab ? "marketplace-settings__inner-tab--active" : ""} ${!activeSupplier ? "marketplace-settings__inner-tab--disabled" : ""}`.trim()}
                    role="tab"
                    aria-selected={isActiveTab}
                    aria-disabled={!activeSupplier}
                    disabled={!activeSupplier}
                    title={!activeSupplier ? "Import or add a supplier profile first to configure this tab." : undefined}
                    onClick={() => {
                      if (activeSupplier) {
                        setActiveInnerTab(tab);
                      }
                    }}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>

            <div className="marketplace-settings__panel-body">
              {activeSupplier ? (
                renderInnerTab()
              ) : (
                <div className="marketplace-settings__ebay-empty" style={{ margin: "12px 0" }}>
                  <span className="marketplace-settings__ebay-empty-icon"><LuStore /></span>
                  <strong>No supplier profiles yet</strong>
                  <span>Import a product from Add Product to auto-create a supplier profile and unlock Lister, Pricing, Orders, and General settings.</span>
                </div>
              )}
            </div>

            <div className="marketplace-settings__footer">
              <span className={`marketplace-settings__footer-copy ${saveNotice ? "marketplace-settings__footer-copy--saved" : ""}`}>
                {activeSupplier
                  ? (saveNotice || "Changes will be applied only for the new products")
                  : "Add or import a supplier profile first to configure supplier settings."}
              </span>

              <button
                type="button"
                className="marketplace-settings__save-btn"
                onClick={saveCurrentTab}
                disabled={!activeSupplier}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      ) : activePrimaryTab === "Plans & Add-ons" ? (
        renderPlansAddOnsTab()
      ) : activePrimaryTab === "Account & Billing" ? (
        renderAccountBillingTab()
      ) : activePrimaryTab === "Templates" ? (
        <SettingsTemplatesPanel
          initialCustomTemplates={templateCatalog.custom}
          initialDefaultId={templateCatalog.default_id}
          onTemplatesChange={setTemplateCatalog}
        />
      ) : activePrimaryTab === "Store Settings" ? (
        renderStoreSettingsTab()
      ) : activePrimaryTab === "Buyer Accounts" ? (
        renderBuyerAccountsTab()
      ) : activePrimaryTab === "VAs" ? (
        renderVAsTab()
      ) : (
        <SettingsPlaceholder title={activePrimaryTab} />
      )}

      {vaModalOpen && renderVaModal()}

      {editingMessage ? (
        <div className="marketplace-settings__modal">
          <button
            type="button"
            className="marketplace-settings__modal-backdrop"
            onClick={() => {
              setEditingMessageId("");
              setMessageDraft("");
            }}
            aria-label="Close message editor"
          />

          <div className="marketplace-settings__modal-card">
            <button
              type="button"
              className="marketplace-settings__modal-close"
              onClick={() => {
                setEditingMessageId("");
                setMessageDraft("");
              }}
              aria-label="Close"
            >
              <LuX />
            </button>

            <h3>Edit {editingMessage.title}</h3>
            <p>Customize the automatic message before it is sent to your customers.</p>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "12px" }}>
              {[
                { label: "Buyer First Name", tag: "{{ buyer_first_name }}" },
                { label: "Buyer Name", tag: "{{ buyer_name }}" },
                { label: "Carrier", tag: "{{ shipping_carrier }}" },
                { label: "Tracking #", tag: "{{ tracking_number }}" },
                { label: "Item Title", tag: "{{ item_title }}" },
                { label: "Order ID", tag: "{{ order_id }}" },
              ].map((v) => (
                <button
                  type="button"
                  key={v.tag}
                  style={{
                    background: "#f1f5f9",
                    border: "1px solid #cbd5e1",
                    borderRadius: "4px",
                    padding: "3px 8px",
                    fontSize: "11px",
                    cursor: "pointer",
                    color: "#0f172a",
                    fontWeight: 600,
                  }}
                  onClick={() => setMessageDraft((prev) => `${prev} ${v.tag}`.trim())}
                  title={`Click to insert ${v.tag}`}
                >
                  + {v.label}
                </button>
              ))}
            </div>

            <textarea
              className="marketplace-settings__textarea"
              rows="6"
              value={messageDraft}
              onChange={(event) => setMessageDraft(event.target.value)}
              placeholder="Enter message template..."
            />

            <div
              style={{
                marginTop: "12px",
                padding: "10px 12px",
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "6px",
                fontSize: "12px",
                color: "#334155",
                lineHeight: "1.5",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.5px", color: "#64748b", marginBottom: "4px" }}>
                Preview (Sample Data)
              </div>
              <div style={{ whiteSpace: "pre-wrap" }}>
                {messageDraft
                  ? messageDraft
                      .replaceAll("{{ buyer_first_name }}", "John")
                      .replaceAll("{{buyer_first_name}}", "John")
                      .replaceAll("{{ buyer_name }}", "John Doe")
                      .replaceAll("{{buyer_name}}", "John Doe")
                      .replaceAll("{{ shipping_carrier }}", "USPS")
                      .replaceAll("{{shipping_carrier}}", "USPS")
                      .replaceAll("{{ tracking_number }}", "9400111899562537621124")
                      .replaceAll("{{tracking_number}}", "9400111899562537621124")
                      .replaceAll("{{ item_title }}", "Wireless Bluetooth Noise-Cancelling Earbuds")
                      .replaceAll("{{item_title}}", "Wireless Bluetooth Noise-Cancelling Earbuds")
                      .replaceAll("{{ order_id }}", "14-09823-74521")
                      .replaceAll("{{order_id}}", "14-09823-74521")
                  : "Message preview will appear here..."}
              </div>
            </div>

            <div className="marketplace-settings__modal-actions">
              <button
                type="button"
                className="marketplace-settings__modal-btn marketplace-settings__modal-btn--secondary"
                onClick={() => {
                  setEditingMessageId("");
                  setMessageDraft("");
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="marketplace-settings__modal-btn marketplace-settings__modal-btn--primary"
                onClick={saveMessageDraft}
              >
                Save message
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ConnectEbayModal
        open={connectEbayModalOpen}
        onClose={() => setConnectEbayModalOpen(false)}
        onConnect={() => startEbayOAuthFlow(ebaySiteId)}
        connecting={ebayConnecting}
        siteId={ebaySiteId}
        onSiteChange={setEbaySiteId}
        storesLimit={ebayStoresLimit}
        storesCount={ebayStoresCount}
        linkedStoresCount={ebayLinkedStoresCount}
        linkedStores={ebayLinkedStores}
        quotaBreached={ebayQuotaBreached}
        canConnectNew={ebayCanConnectNew}
        onUpgrade={() => {
          setConnectEbayModalOpen(false);
          setActivePrimaryTab("Plans & Add-ons");
        }}
      />
    </section>
  );
}
