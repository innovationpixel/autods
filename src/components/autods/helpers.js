import { categoryFilters } from "./constants";

export function buildItem(item) {
  return {
    shipsTo: "United States",
    currency: "USD",
    shippingTag: "Best Sellers",
    gallery: item.gallery?.length ? item.gallery : [item.image],
    ...item,
  };
}

export function parsePriceValue(price) {
  const match = String(price).match(/(\d+(\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

/**
 * Deterministic per-day integer — same value all day (UTC calendar date) for
 * every visitor, then changes the next day. Used to pick which page/category
 * "Best Sellers" and "New Arrivals" pull from, so the marketplace's daily picks
 * rotate like AliExpress's own homepage does without needing a cron job.
 */
export function getDailySeed(salt = "") {
  const day = new Date().toISOString().slice(0, 10);
  const str = day + salt;
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function mapAliItemToCard(item, extra = {}) {
  const soldCount = item.sold_count ? Number(item.sold_count) : 0;
  const isChoice = item.is_choice !== undefined
    ? Boolean(item.is_choice)
    : (item.isChoice !== undefined ? Boolean(item.isChoice) : (item.choice !== undefined ? Boolean(item.choice) : true));

  const currency = extra.currency || item.currency || "USD";
  const currencySymbol = extra.currencySymbol || getCurrencySymbol(currency);

  const formatCardPrice = (val) => {
    if (val === undefined || val === null || val === "") {
      return null;
    }
    const str = String(val).trim();
    if (
      str.startsWith("$") ||
      str.startsWith("£") ||
      str.startsWith("€") ||
      str.startsWith("AU$") ||
      str.startsWith("CA$") ||
      str.includes(" - ")
    ) {
      return str;
    }
    const num = parseFloat(str.replace(/[^0-9.-]/g, ""));
    return Number.isNaN(num) ? str : `${currencySymbol}${num.toFixed(2)}`;
  };

  return {
    id: item.id,
    vendor: item.seller || null,
    shopUrl: item.shop_url || null,
    title: item.title,
    price: formatCardPrice(item.price ?? 0),
    originalPrice: formatCardPrice(item.original_price),
    currency,
    currencySymbol,
    discount: item.discount || null,
    rating: item.rating ?? item.evaluate_rate ?? null,
    reviews: item.review_count ?? item.reviews_count ?? item.reviews ?? null,
    reviewsCount: item.review_count ?? item.reviews_count ?? item.reviews ?? null,
    stock: item.stock ?? item.quantity ?? null,
    soldCount,
    isChoice,
    shipping:
      soldCount > 0
        ? `${Number(soldCount).toLocaleString()} sold`
        : "Ships internationally",
    shippingDays: item.shipping_days ?? 10,
    image_url: item.image_url,
    images: item.images,
    shippingTag: "AliExpress",
    listingUrl: item.listing_url,
    marketplace: "aliexpress",
    ...extra,
  };
}

const categoryLabels = categoryFilters
  .filter((category) => category.key !== "all")
  .map((category) => category.label);

export function getSectionCategory(section) {
  if (categoryLabels.includes(section.title)) {
    return section.title;
  }

  const categories = new Set(section.items.map((item) => item.category).filter(Boolean));

  if (categories.size === 1) {
    return [...categories][0];
  }

  return "All Categories";
}

export function formatDisplayDate(value) {
  if (!value) {
    return "—";
  }

  const raw = String(value).trim();
  const date = raw.includes("T") || raw.includes(" ")
    ? new Date(raw.replace(" ", "T"))
    : new Date(`${raw}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDisplayDateTime(value) {
  if (!value) {
    return "—";
  }

  const raw = String(value).trim();
  const date = raw.includes("T") || raw.includes(" ")
    ? new Date(raw.replace(" ", "T"))
    : new Date(`${raw}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function normalizeImageUrl(url) {
  if (!url || typeof url !== "string") {
    return null;
  }

  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed.replace(/^\/+/, "")}`;
  }

  if (/^http:\/\/[^/]*alicdn\.com/i.test(trimmed)) {
    return trimmed.replace(/^http:/i, "https:");
  }

  return trimmed;
}

export function getListingImageUrl(item) {
  if (!item) {
    return null;
  }

  const candidates = [
    item.resolved_image_url,
    item.image_url,
    item.images?.[0]?.url,
    typeof item.images?.[0] === "string" ? item.images[0] : null,
    item.raw_source_data?.image_url,
    item.raw_source_data?.images?.[0],
  ];

  for (const candidate of candidates) {
    const url = normalizeImageUrl(typeof candidate === "object" ? candidate?.url : candidate);
    if (url) {
      return url;
    }
  }

  for (const sku of item.raw_source_data?.skus ?? []) {
    for (const prop of sku.properties ?? []) {
      const url = normalizeImageUrl(prop.image);
      if (url) {
        return url;
      }
    }
  }

  return null;
}

export function getMarketplaceProductImages(item) {
  if (!item) {
    return [];
  }

  const urls = [];
  const seen = new Set();

  const push = (candidate) => {
    const url = normalizeImageUrl(typeof candidate === "object" ? candidate?.url : candidate);
    if (url && !seen.has(url)) {
      seen.add(url);
      urls.push(url);
    }
  };

  if (Array.isArray(item.gallery)) {
    item.gallery.forEach(push);
  }

  if (Array.isArray(item.images)) {
    item.images.forEach(push);
  }

  push(item.image);
  push(item.image_url);

  const listingUrl = getListingImageUrl(item);
  if (listingUrl) {
    push(listingUrl);
  }

  return urls;
}

export function getCurrencySymbol(currencyOrSymbol = "$") {
  if (!currencyOrSymbol) {
    return "$";
  }
  const str = String(currencyOrSymbol).trim();
  const upper = str.toUpperCase();
  if (upper === "GBP" || upper === "EBAY_GB" || upper === "EBAY_UK" || str === "£") {
    return "£";
  }
  if (
    upper === "EUR" ||
    str === "€" ||
    ["EBAY_DE", "EBAY_FR", "EBAY_IT", "EBAY_ES", "EBAY_NL", "EBAY_IE", "EBAY_AT", "EBAY_BE", "EBAY_PL"].includes(upper)
  ) {
    return "€";
  }
  if (upper === "AUD" || upper === "EBAY_AU" || str === "AU$") {
    return "AU$";
  }
  if (upper === "CAD" || upper === "EBAY_CA" || str === "CA$") {
    return "CA$";
  }
  if (upper === "USD" || upper === "EBAY_US" || str === "$") {
    return "$";
  }
  if (upper === "JPY" || str === "¥") {
    return "¥";
  }
  if (str.length <= 3 && !/^[A-Z]{3}$/.test(str)) {
    return str;
  }
  try {
    const parts = new Intl.NumberFormat("en-US", { style: "currency", currency: upper }).formatToParts(0);
    const sym = parts.find((p) => p.type === "currency")?.value;
    if (sym) {
      return sym;
    }
  } catch {}
  return str;
}

export function formatCalculationAmount(value, currencyOrSymbol = "$") {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  const sym = getCurrencySymbol(currencyOrSymbol);
  const num = typeof value === "number" ? value : parseFloat(String(value).replace(/[^0-9.-]/g, ""));
  if (Number.isNaN(num)) {
    return String(value);
  }
  const formatted = Math.abs(num).toFixed(2);
  return num < 0 ? `-${sym}${formatted}` : `${sym}${formatted}`;
}

export function formatCalculationRoi(value) {
  return `${Number(value).toFixed(1)}%`;
}

const EBAY_ORDER_SITE_HOSTS = {
  EBAY_US: "www.ebay.com",
  EBAY_GB: "www.ebay.co.uk",
  EBAY_AU: "www.ebay.com.au",
  EBAY_CA: "www.ebay.ca",
  EBAY_DE: "www.ebay.de",
  EBAY_FR: "www.ebay.fr",
  EBAY_IT: "www.ebay.it",
  EBAY_ES: "www.ebay.es",
};

export function getEbayOrderDetailUrl(orderId, siteId) {
  const normalized = String(orderId ?? "").trim();
  if (!normalized || normalized === "—") {
    return null;
  }

  const host = EBAY_ORDER_SITE_HOSTS[siteId] ?? "www.ebay.com";

  return `https://${host}/sh/ord/details?orderid=${encodeURIComponent(normalized)}`;
}

export function getEbayShippingLabelUrl(orderId, siteId, isGenerated = false) {
  const normalized = String(orderId ?? "").trim();
  if (!normalized || normalized === "—") {
    return null;
  }

  const host = EBAY_ORDER_SITE_HOSTS[siteId] ?? "www.ebay.com";

  if (isGenerated) {
    return `https://${host}/ship/labels/seller/labels?orderId=${encodeURIComponent(normalized)}`;
  }

  return `https://${host}/ship/labels/seller/purchase?orderId=${encodeURIComponent(normalized)}`;
}

export function isShippingLabelGenerated(order) {
  if (!order) return false;

  // Direct label URL (e.g., PDF or label URL in order or raw)
  if (
    order.shippingLabelUrl ||
    order.shipping_label_url ||
    order.raw?.shipping_label_url ||
    order.raw?.shippingLabelUrl
  ) {
    return true;
  }

  // Explicit label generated boolean / status flag
  if (order.shippingLabelGenerated || order.shipping_label_generated || order.raw?.shipping_label_generated) {
    return true;
  }

  // Local storage cache if generated in this browser session
  const orderKey = order.orderId || order.id;
  if (orderKey && typeof window !== "undefined" && window.localStorage) {
    try {
      if (
        window.localStorage.getItem(`autods_label_generated_${orderKey}`) === "true" ||
        (order.id && window.localStorage.getItem(`autods_label_generated_${order.id}`) === "true")
      ) {
        return true;
      }
    } catch {
      // Ignore localStorage read errors
    }
  }

  // Tracking already pushed to eBay with confirmation
  if (order.trackingPushed || order.trackingPushedAt) {
    return true;
  }

  // eBay fulfillment record created via eBay shipping
  const raw = order.raw ?? {};
  if (Array.isArray(raw.fulfillmentHrefs) && raw.fulfillmentHrefs.length > 0) {
    return true;
  }

  const fulfillmentStatus = String(raw.orderFulfillmentStatus ?? order.shippingStatus ?? "").toUpperCase();
  if (fulfillmentStatus === "FULFILLED") {
    return true;
  }

  return false;
}

export function buildSourceProductUrl(platform, productId, sourceUrl) {
  const url = String(sourceUrl ?? "").trim();
  if (/^https?:\/\//i.test(url)) {
    return url;
  }

  const id = String(productId ?? "").trim();
  if (!id || id === "—") {
    return url || null;
  }

  switch (String(platform ?? "").toLowerCase()) {
    case "aliexpress":
    case "appmarketplace":
      return `https://www.aliexpress.com/item/${id}.html`;
    case "amazon":
      return `https://www.amazon.com/dp/${id}`;
    case "walmart":
      return `https://www.walmart.com/ip/${id}`;
    case "etsy":
      return `https://www.etsy.com/listing/${id}`;
    case "ebay":
      return /^\d+$/.test(id) ? `https://www.ebay.com/itm/${id}` : null;
    default:
      return url || null;
  }
}

export function platformLabel(platform) {
  if (!platform) return "—";
  const map = {
    appmarketplace: "APP",
    aliexpress: "AE",
    amazon: "AMZ",
    walmart: "WMT",
    etsy: "ETSY",
    ebay: "eBay",
  };
  return map[platform] ?? platform.slice(0, 3).toUpperCase();
}

export function ebayHostForMarketplace(siteId = null, currency = null, country = null) {
  const site = String(siteId ?? "").trim().toUpperCase();
  const curr = String(currency ?? "").trim().toUpperCase();
  const cntry = String(country ?? "").trim().toUpperCase();

  // 1. Check Site ID / Global ID first
  if (site === "EBAY_AU" || site === "15") {
    return "www.ebay.com.au";
  }
  if (site === "EBAY_GB" || site === "EBAY_UK" || site === "3") {
    return "www.ebay.co.uk";
  }
  if (site === "EBAY_DE" || site === "77") {
    return "www.ebay.de";
  }
  if (site === "EBAY_FR" || site === "71") {
    return "www.ebay.fr";
  }
  if (site === "EBAY_IT" || site === "101") {
    return "www.ebay.it";
  }
  if (site === "EBAY_ES" || site === "186") {
    return "www.ebay.es";
  }
  if (site === "EBAY_NL" || site === "146") {
    return "www.ebay.nl";
  }
  if (site === "EBAY_IE" || site === "205") {
    return "www.ebay.ie";
  }
  if (site === "EBAY_AT" || site === "16") {
    return "www.ebay.at";
  }
  if (site === "EBAY_PL" || site === "212") {
    return "www.ebay.pl";
  }
  if (site === "EBAY_CH" || site === "193") {
    return "www.ebay.ch";
  }
  if (site === "EBAY_CA" || site === "EBAY_FRCA" || site === "2" || site === "210") {
    return "www.ebay.ca";
  }

  // 2. Check Currency
  if (curr === "AUD") {
    return "www.ebay.com.au";
  }
  if (curr === "GBP") {
    return "www.ebay.co.uk";
  }
  if (curr === "EUR") {
    switch (cntry) {
      case "FR":
        return "www.ebay.fr";
      case "IT":
        return "www.ebay.it";
      case "ES":
        return "www.ebay.es";
      case "NL":
        return "www.ebay.nl";
      case "IE":
        return "www.ebay.ie";
      case "AT":
        return "www.ebay.at";
      case "BE":
        return "www.benl.ebay.be";
      default:
        return "www.ebay.de";
    }
  }
  if (curr === "CAD") {
    return "www.ebay.ca";
  }

  // 3. Check Country
  if (cntry === "AU") {
    return "www.ebay.com.au";
  }
  if (cntry === "UK" || cntry === "GB") {
    return "www.ebay.co.uk";
  }
  if (cntry === "DE") {
    return "www.ebay.de";
  }
  if (cntry === "FR") {
    return "www.ebay.fr";
  }
  if (cntry === "IT") {
    return "www.ebay.it";
  }
  if (cntry === "ES") {
    return "www.ebay.es";
  }
  if (cntry === "NL") {
    return "www.ebay.nl";
  }
  if (cntry === "IE") {
    return "www.ebay.ie";
  }
  if (cntry === "CA") {
    return "www.ebay.ca";
  }

  return "www.ebay.com";
}

export function buildEbayListingProductUrl(listing, fallbackContext = null) {
  if (!listing) return null;

  let itemId = String(
    listing?.ebay_item_id ??
    listing?.item_id ??
    listing?.itemSell ??
    listing?.legacyItemId ??
    ""
  ).trim();

  const rawUrl = String(listing?.listing_url ?? "").trim();
  if (!itemId && rawUrl) {
    const match = rawUrl.match(/\/itm\/(\d+)/i);
    if (match) {
      itemId = match[1];
    }
  }

  const siteId =
    listing?.connection?.site_id ??
    listing?.site_id ??
    fallbackContext?.site_id ??
    fallbackContext?.connection?.site_id ??
    null;

  const currency =
    listing?.currency ??
    listing?.connection?.currency ??
    fallbackContext?.currency ??
    null;

  const country =
    listing?.warehouse_country ??
    listing?.warehouse ??
    fallbackContext?.warehouse_country ??
    null;

  const host = ebayHostForMarketplace(siteId, currency, country);

  if (itemId && itemId !== "—") {
    return `https://${host}/itm/${encodeURIComponent(itemId)}`;
  }

  if (/^https?:\/\//i.test(rawUrl)) {
    if (host !== "www.ebay.com" && rawUrl.includes("www.ebay.com/")) {
      return rawUrl.replace("www.ebay.com", host);
    }
    return rawUrl;
  }

  return null;
}

function parseSourceProductId(input, platform) {
  const trimmed = String(input ?? "").trim();
  if (!trimmed) {
    return null;
  }

  if (/^\d{8,20}$/.test(trimmed)) {
    return trimmed;
  }

  const patterns = [
    /\/item\/(\d+)\.html/i,
    /productId=(\d+)/i,
    /\/dp\/([A-Z0-9]{10})/i,
    /\/ip\/(\d+)/i,
    /\/listing\/(\d+)/i,
    /\/itm\/(\d+)/i,
    /(\d{8,20})/,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match?.[1]) {
      return match[1];
    }
  }

  if (platform === "amazon" && /^[A-Z0-9]{10}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  return /^https?:\/\//i.test(trimmed) ? null : trimmed;
}

export function detectSourcePlatform(input) {
  const value = String(input ?? "").trim().toLowerCase();
  if (!value) {
    return null;
  }

  if (value.includes("amazon.") || value.includes("amzn.to/") || value.includes("a.co/")) {
    return "amazon";
  }

  if (value.includes("walmart.com") || value.includes("walmart.ca")) {
    return "walmart";
  }

  if (value.includes("aliexpress.com") || value.includes("aliexpress.us")) {
    return "aliexpress";
  }

  if (value.includes("etsy.com") || value.includes("etsy.me/")) {
    return "etsy";
  }

  if (value.includes("ebay.") || value.includes("/itm/")) {
    return "ebay";
  }

  return null;
}

export function normalizeListingSourceInput(input, fallbackPlatform = "aliexpress") {
  const trimmed = String(input ?? "").trim();

  if (!trimmed) {
    return {
      source_url: null,
      source_product_id: null,
      source_platform: fallbackPlatform,
      source_input: "",
    };
  }

  const platform = detectSourcePlatform(trimmed) ?? fallbackPlatform ?? "aliexpress";
  const productId = parseSourceProductId(trimmed, platform);
  const sourceUrl = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : buildSourceProductUrl(platform, productId, null);

  return {
    source_url: sourceUrl,
    source_product_id: productId,
    source_platform: platform,
    source_input: trimmed,
  };
}

export const TRACKING_CARRIER_OPTIONS = [
  { value: "USPS", label: "USPS" },
  { value: "UPS", label: "UPS" },
  { value: "FedEx", label: "FedEx" },
  { value: "FedExSmartPost", label: "FedEx SmartPost" },
  { value: "DHL", label: "DHL" },
  { value: "China Post", label: "China Post" },
  { value: "AliExpress Standard Shipping", label: "AliExpress Standard Shipping" },
  { value: "Cainiao", label: "Cainiao" },
  { value: "Yanwen", label: "Yanwen" },
  { value: "YunExpress", label: "YunExpress" },
  { value: "4PX", label: "4PX" },
  { value: "SunYou", label: "SunYou" },
  { value: "SpeedPAK", label: "SpeedPAK" },
  { value: "Royal Mail", label: "Royal Mail" },
  { value: "OnTrac", label: "OnTrac" },
  { value: "LASERSHIP", label: "LaserShip" },
  { value: "Other", label: "Other" },
];

export function detectTrackingCarrier(trackingNumber) {
  const value = String(trackingNumber ?? "").trim().replace(/\s+/g, "").toUpperCase();

  if (!value) {
    return null;
  }

  // UPS: 1Z...
  if (/^1Z[0-9A-Z]{16}$/.test(value)) {
    return "UPS";
  }

  // USPS: 20-22 digits starting with 9, 92, 93, 94, 95, 96 or 420xxxxx prefix
  if (/^(94|93|92|95|96)\d{20}$/.test(value) || /^9\d{21}$/.test(value)) {
    return "USPS";
  }
  if (/^[A-Z]{2}\d{9}US$/.test(value)) {
    return "USPS";
  }
  if (/^420\d{5}(9[1-6]\d{20,22})$/.test(value)) {
    return "USPS";
  }

  // FedEx: 12 or 15 digits
  if (/^\d{12}$/.test(value) || /^\d{15}$/.test(value)) {
    return "FedEx";
  }

  // DHL: 10 or 11 digits, JD/JJD, GM (eCommerce)
  if (/^\d{10}$/.test(value) || /^\d{11}$/.test(value) || /^JD\d+/i.test(value) || /^JJD/i.test(value) || /^GM\d{16,18}$/i.test(value)) {
    return "DHL";
  }

  // China Post: 2 letters, 9 digits, CN
  if (/^[A-Z]{2}\d{9}CN$/i.test(value)) {
    return "China Post";
  }

  // Cainiao: LP + 14-18 digits, or CNA...
  if (/^LP\d{14,18}$/i.test(value) || /^CNA\d+/i.test(value)) {
    return "Cainiao";
  }

  // Yanwen: YT + 16 digits, or ends with YP
  if (/^YT\d{16}$/i.test(value) || /^[A-Z]{2}\d{9}YP$/i.test(value)) {
    return "Yanwen";
  }

  // 4PX: starts with 4PX
  if (/^4PX\w+$/i.test(value)) {
    return "4PX";
  }

  // SunYou: starts with SY, SYBA, SYAE
  if (/^SY[A-Z0-9]+$/i.test(value)) {
    return "SunYou";
  }

  // SpeedPAK: starts with EE or ES + digits
  if (/^(EE|ES)\d{18,24}$/i.test(value)) {
    return "SpeedPAK";
  }

  // Royal Mail: ends with GB
  if (/^[A-Z]{2}\d{9}GB$/i.test(value)) {
    return "Royal Mail";
  }

  // YunExpress
  if (/^YT\w+$/i.test(value)) {
    return "YunExpress";
  }

  return null;
}

export function normalizeTrackingCarrier(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) {
    return "";
  }

  const upper = trimmed.toUpperCase();
  const aliases = {
    USPS: "USPS",
    "U.S. POSTAL SERVICE": "USPS",
    "UNITED STATES POSTAL SERVICE": "USPS",
    UPS: "UPS",
    "UNITED PARCEL SERVICE": "UPS",
    FEDEX: "FedEx",
    "FED EX": "FedEx",
    FEDEXSMARTPOST: "FedExSmartPost",
    "FEDEX SMARTPOST": "FedExSmartPost",
    DHL: "DHL",
    "DHL EXPRESS": "DHL",
    "DHL ECOMMERCE": "DHL",
    "CHINA POST": "China Post",
    CHINAPOST: "China Post",
    "ALIEXPRESS STANDARD SHIPPING": "AliExpress Standard Shipping",
    "ALIEXPRESS SHIPPING": "AliExpress Standard Shipping",
    CAINIAO: "Cainiao",
    YANWEN: "Yanwen",
    YUNEXPRESS: "YunExpress",
    "4PX": "4PX",
    SUNYOU: "SunYou",
    SPEEDPAK: "SpeedPAK",
    "ROYAL MAIL": "Royal Mail",
    ROYALMAIL: "Royal Mail",
    ONTRAC: "OnTrac",
    LASERSHIP: "LASERSHIP",
    OTHER: "Other",
  };

  return aliases[upper] ?? trimmed;
}

export function formatTrackingDisplay(rawTracking) {
  const trimmed = String(rawTracking ?? "").trim();
  if (!trimmed) {
    return { trackingNumber: "", url: null };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsedUrl = new URL(trimmed);
      // Check query params for common tracking keys
      for (const param of ["tracknum", "tracknumbers", "tracking_number", "trackingnumber", "nums", "tlabels", "id", "trackId"]) {
        const val = parsedUrl.searchParams.get(param);
        if (val && val.trim()) {
          return { trackingNumber: val.trim(), url: trimmed };
        }
      }
      // Check last path segment
      const segments = parsedUrl.pathname.split("/").filter(Boolean);
      const last = segments[segments.length - 1];
      if (last && /^[A-Za-z0-9_-]{4,}$/.test(last)) {
        return { trackingNumber: last, url: trimmed };
      }
    } catch {
      // ignore
    }
  }

  return { trackingNumber: trimmed, url: null };
}

export function buildCarrierTrackingUrl(trackingNumber, carrier) {
  const tracking = String(trackingNumber ?? "").trim();
  if (!tracking) return null;

  const normalizedCarrier = normalizeTrackingCarrier(carrier) || detectTrackingCarrier(tracking) || "";
  const upper = normalizedCarrier.toUpperCase();

  if (upper === "UPS") {
    return `https://www.ups.com/track?tracknum=${encodeURIComponent(tracking)}`;
  }
  if (upper === "USPS") {
    return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(tracking)}`;
  }
  if (upper === "FEDEX" || upper === "FEDEXSMARTPOST") {
    return `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(tracking)}`;
  }
  if (upper === "DHL") {
    return `https://www.dhl.com/en/express/tracking.html?AWB=${encodeURIComponent(tracking)}`;
  }
  if (upper === "ONTRAC") {
    return `https://www.ontrac.com/tracking/?number=${encodeURIComponent(tracking)}`;
  }
  if (upper === "LASERSHIP") {
    return `https://www.lasership.com/track/${encodeURIComponent(tracking)}`;
  }

  return `https://www.google.com/search?q=${encodeURIComponent(`${normalizedCarrier || ""} ${tracking}`.trim())}`;
}

function titleCaseEbayStatus(value) {
  if (!value) {
    return "—";
  }

  return String(value)
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function getEbayOrderStatusLabel(raw = {}) {
  const payment = String(raw.orderPaymentStatus ?? "").toUpperCase();

  if (payment && payment !== "PAID" && payment !== "PENDING") {
    return titleCaseEbayStatus(raw.orderPaymentStatus);
  }

  return titleCaseEbayStatus(raw.orderFulfillmentStatus);
}

export function getEbayOrderStatusMeta(raw = {}) {
  const fulfillment = String(raw.orderFulfillmentStatus ?? "").toUpperCase();
  const payment = String(raw.orderPaymentStatus ?? "").toUpperCase();

  let className = "pending";

  if (payment.includes("REFUND") || payment === "FAILED") {
    className = "canceled";
  } else if (fulfillment === "FULFILLED") {
    className = "delivered";
  } else if (fulfillment === "IN_PROGRESS") {
    className = "shipped";
  }

  return {
    className,
    label: getEbayOrderStatusLabel(raw),
  };
}

function normalizeCalculationTracking(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed || /^https?:\/\//i.test(trimmed)) {
    return "";
  }

  return trimmed;
}

function buildCalculationAddress(raw) {
  const buyer = raw.buyer ?? {};
  const fulfillment = raw.fulfillmentStartInstructions?.[0] ?? {};
  const shipTo = fulfillment.shippingStep?.shipTo ?? buyer.buyerRegistrationAddress ?? {};
  const contact = shipTo.contactAddress ?? shipTo;

  return [
    contact.addressLine1 ?? shipTo.addressLine1,
    contact.city ?? shipTo.city,
    contact.stateOrProvince ?? shipTo.stateOrProvince,
    contact.postalCode ?? shipTo.postalCode,
    contact.countryCode ?? shipTo.countryCode,
  ]
    .filter(Boolean)
    .join(", ") || "—";
}

export function mapApiOrderToCalculationRow(order, fallbackCurrency = "$") {
  const raw = order.raw_data ?? {};
  const lineItems = raw.lineItems ?? [];
  const firstItem = lineItems[0] ?? {};
  const pricing = raw.pricingSummary ?? {};
  const delivery = raw.deliveryCost ?? {};
  const ebayStatus = getEbayOrderStatusMeta(raw);
  const shippingStep = raw.fulfillmentStartInstructions?.[0]?.shippingStep ?? {};

  const sourceProductId = order.source_product_id ?? order.item_buy_id ?? null;
  const sourcePlatform = order.source_platform ?? "aliexpress";
  const sourceUrl = order.source_url ?? null;
  const sourceVariation = Array.isArray(order.source_variation) ? order.source_variation : null;
  const sourceVariationText = sourceVariation?.length
    ? sourceVariation.map((entry) => [entry.name, entry.value].filter(Boolean).join(": ")).join(", ")
    : "";

  const hasBackendCalc = Boolean(order.calculations && typeof order.calculations === "object");

  let tax = 0;
  let sellPrice = 0;
  let earn = 0;
  let afterTaxEbay = 0;
  let cost = 0;
  let shipping = 0;
  let prep = 0;
  let profit = 0;
  let roi = 0;
  let qty = 1;

  if (hasBackendCalc) {
    const calc = order.calculations;
    sellPrice = Number(Number(calc.sell_price ?? order.sell_price ?? 0).toFixed(2));
    cost = Number(Number(calc.cost ?? order.buy_price ?? 0).toFixed(2));
    tax = Number(Number(calc.tax ?? order.tax_amount ?? 0).toFixed(2));
    afterTaxEbay = Number(Number(calc.after_tax_ebay ?? Math.max(0, sellPrice)).toFixed(2));
    prep = Number(Number(calc.prep ?? order.prep_cost ?? 0).toFixed(2));
    shipping = Number(Number(calc.shipping ?? order.shipping_cost ?? 0).toFixed(2));
    earn = Number(Number(calc.earn ?? sellPrice + tax).toFixed(2));
    profit = Number(Number(calc.profit ?? afterTaxEbay - cost - shipping - prep).toFixed(2));
    roi = Number(Number(calc.roi ?? (cost > 0 ? (profit / cost) * 100 : 0)).toFixed(1));
    qty = Math.max(1, Number(calc.qty ?? 1));
  } else {
    const hasEbayBreakdown = Boolean(
      (raw.pricingSummary && typeof raw.pricingSummary === "object") ||
      (Array.isArray(raw.lineItems) && raw.lineItems.length > 0)
    );

    const lineItemsTax = lineItems.reduce((sum, item) => {
      let itemTax = 0;
      if (Array.isArray(item.ebayCollectAndRemitTaxes)) {
        itemTax += item.ebayCollectAndRemitTaxes.reduce(
          (s, t) => s + Number(t.amount?.value ?? 0),
          0
        );
      }
      if (Array.isArray(item.taxes)) {
        itemTax += item.taxes.reduce(
          (s, t) => s + Number(t.amount?.value ?? 0),
          0
        );
      }
      return sum + itemTax;
    }, 0);

    const priceSubtotal = pricing.priceSubtotal?.value != null ? Number(pricing.priceSubtotal.value) : null;
    const priceDiscount = Math.abs(Number(pricing.priceDiscount?.value ?? 0));
    const buyerTotal = pricing.total?.value != null ? Number(pricing.total.value) : 0;
    const deliveryRaw = Number(
      pricing.deliveryCost?.value ??
      delivery.shippingCost?.value ??
      delivery.amount?.value ??
      0
    );
    const buyerDelivery = Math.max(0, deliveryRaw - Math.abs(Number(pricing.deliveryDiscount?.value ?? 0)));
    const feeComponent = pricing.fee?.value != null ? Number(pricing.fee.value) : 0;
    const adjustment = pricing.adjustment?.value != null ? Number(pricing.adjustment.value) : 0;

    if (pricing.tax?.value != null && Number(pricing.tax.value) > 0) {
      tax = Number(Number(pricing.tax.value).toFixed(2));
    } else if (raw.totalTaxAmount?.value != null && Number(raw.totalTaxAmount.value) > 0) {
      tax = Number(Number(raw.totalTaxAmount.value).toFixed(2));
    } else if (lineItemsTax > 0) {
      tax = Number(lineItemsTax.toFixed(2));
    } else if (raw.finances?.tax_amount != null && Number(raw.finances.tax_amount) > 0) {
      tax = Number(Number(raw.finances.tax_amount).toFixed(2));
    } else if (buyerTotal > 0 && priceSubtotal != null) {
      const inferredTax = Number(
        (buyerTotal - ((priceSubtotal - priceDiscount) + buyerDelivery + feeComponent + adjustment)).toFixed(2)
      );
      tax = inferredTax > 0 ? inferredTax : Number(order.tax_amount ?? pricing.tax?.value ?? 0);
    } else {
      tax = Number(Number(order.tax_amount ?? pricing.tax?.value ?? 0).toFixed(2));
    }

    // eBay Fulfillment API lineItemCost.value is already the extended amount for quantity units.
    const lineItemsCostSum = lineItems.reduce(
      (sum, item) => sum + Number(item.lineItemCost?.value ?? 0),
      0
    );

    if (hasEbayBreakdown) {
      sellPrice = priceSubtotal != null && priceSubtotal > 0
        ? Number(Math.max(0, priceSubtotal - priceDiscount).toFixed(2))
        : lineItemsCostSum > 0
        ? Number(Math.max(0, lineItemsCostSum - priceDiscount).toFixed(2))
        : buyerTotal > 0
        ? Number(Math.max(0, buyerTotal - tax - buyerDelivery).toFixed(2))
        : Number(Number(order.sell_price ?? 0).toFixed(2));

      earn = buyerTotal > 0
        ? Number(buyerTotal.toFixed(2))
        : Number((sellPrice + buyerDelivery + tax).toFixed(2));
      afterTaxEbay = Number(Math.max(0, earn - tax).toFixed(2));
    } else {
      sellPrice = Number(Number(order.sell_price ?? 0).toFixed(2));
      earn = Number((sellPrice + tax).toFixed(2));
      afterTaxEbay = Number(Math.max(0, sellPrice).toFixed(2));
    }

    cost = order.buy_price != null ? Number(Number(order.buy_price).toFixed(2)) : 0;
    shipping = order.shipping_cost != null ? Number(Number(order.shipping_cost).toFixed(2)) : 0;
    prep = Number(Number(order.prep_cost ?? 0).toFixed(2));
    profit = Number((afterTaxEbay - cost - shipping - prep).toFixed(2));
    roi = cost > 0 ? Number(((profit / cost) * 100).toFixed(1)) : 0;
    qty = Math.max(
      lineItems.reduce((sum, item) => sum + Number(item.quantity ?? 1), 0),
      1,
    );
  }
  const itemSellUrl = buildEbayListingProductUrl(
    {
      ...order,
      ebay_item_id: order.item_sell_id ?? firstItem.legacyItemId,
      currency: order.currency ?? pricing.total?.currency ?? fallbackCurrency,
    },
    order.connection ?? order
  );

  const rawBuyTracking =
    normalizeCalculationTracking(order.buy_tracking_number) ||
    normalizeCalculationTracking(raw.buy_tracking_number) ||
    normalizeCalculationTracking(raw.source_tracking_number) ||
    "";

  const rawSellTracking =
    normalizeCalculationTracking(order.tracking_number) ||
    normalizeCalculationTracking(shippingStep.shipmentTrackingNumber) ||
    rawBuyTracking;

  const buyCarrier =
    normalizeTrackingCarrier(order.buy_carrier) ||
    normalizeTrackingCarrier(raw.buy_carrier) ||
    detectTrackingCarrier(rawBuyTracking) ||
    "";

  const sellCarrier =
    normalizeTrackingCarrier(order.carrier) ||
    normalizeTrackingCarrier(shippingStep.shippingCarrierCode) ||
    buyCarrier ||
    detectTrackingCarrier(rawSellTracking) ||
    "";

  const sellTrackingUrl = buildCarrierTrackingUrl(rawSellTracking, sellCarrier);
  const buyTrackingUrl = rawBuyTracking
    ? (buildCarrierTrackingUrl(rawBuyTracking, buyCarrier) || `https://www.17track.net/en/track?nums=${encodeURIComponent(rawBuyTracking)}`)
    : null;

  const variationAspects = firstItem.lineItemFulfillmentInstructions?.variations
    ?? firstItem.variationAspects
    ?? [];
  const variationText = Array.isArray(variationAspects)
    ? variationAspects
        .map((aspect) => {
          if (typeof aspect === "string") {
            return aspect;
          }

          const name = aspect.name ?? aspect.localizedName ?? "";
          const value = aspect.value ?? aspect.localizedValue ?? "";
          return [name, value].filter(Boolean).join(": ");
        })
        .filter(Boolean)
        .join(", ")
    : "";

  return {
    id: String(order.id),
    orderId: order.ebay_order_id ?? raw.orderId ?? String(order.id),
    title: order.item_title ?? firstItem.title ?? "Order item",
    image: order.image_url ?? order.listing_image_url ?? firstItem.image?.imageUrl ?? null,
    description: variationText || order.item_title || firstItem.title || "—",
    date: typeof order.order_date === "string" ? order.order_date.slice(0, 10) : order.order_date,
    ebayStatus: ebayStatus.label,
    ebayStatusClass: ebayStatus.className,
    status: order.status,
    storeName: order.store_name ?? "eBay",
    buyer: raw.buyer?.username ?? order.buyer_name ?? "—",
    sellPrice,
    cost,
    shipping,
    earn,
    profit,
    roi,
    itemSell: order.item_sell_id ?? "—",
    itemSellUrl,
    itemBuy: sourceProductId ?? "—",
    itemBuyUrl: buildSourceProductUrl(sourcePlatform, sourceProductId, sourceUrl),
    sourceUrl,
    sourcePlatform,
    sourceSkuId: order.source_sku_id ?? null,
    sourceVariationText,
    hasSource: Boolean(sourceProductId || sourceUrl),
    sku: firstItem.sku ?? "—",
    trackingNumber: rawSellTracking || rawBuyTracking || "—",
    trackingNumberRaw: rawSellTracking || rawBuyTracking || "",
    sellTrackingNumber: rawSellTracking || "—",
    sellTrackingNumberRaw: rawSellTracking,
    sellCarrier,
    sellTrackingUrl,
    buyTrackingNumber: rawBuyTracking || "—",
    buyTrackingNumberRaw: rawBuyTracking,
    buyCarrier,
    buyTrackingUrl,
    qty,
    address: buildCalculationAddress(raw),
    tax,
    afterTaxEbay,
    prep,
    currency: order.currency ?? raw.pricingSummary?.total?.currency ?? raw.pricingSummary?.priceSubtotal?.currency ?? fallbackCurrency,
    aliexpressOrderId: order.aliexpress_order_id ?? "—",
    aliexpressStatus: order.aliexpress_order_status ?? "—",
  };
}

export function buildOrderCalculation(order, index = 0) {
  const earn = parsePriceValue(order.price);
  const cost = Number((earn * (0.42 + (index % 7) * 0.03)).toFixed(2));
  const shipping = Number((1.2 + (index % 4) * 0.65).toFixed(2));
  const profit = Number((earn - cost - shipping).toFixed(2));
  const roi = cost > 0 ? Number(((profit / cost) * 100).toFixed(1)) : 0;

  return {
    ...order,
    orderId: order.orderSellId || order.id,
    description: order.color,
    sellPrice: earn,
    cost,
    shipping,
    tax: 0,
    afterTaxEbay: earn,
    prep: 0,
    earn,
    profit,
    roi,
  };
}

export function summarizeCalculations(rows) {
  const totals = rows.reduce(
    (acc, row) => {
      acc.sellPrice += row.sellPrice ?? 0;
      acc.cost += row.cost;
      acc.shipping += row.shipping;
      acc.earn += row.earn;
      acc.profit += row.profit;
      acc.qty += row.qty ?? 0;
      acc.tax += row.tax ?? 0;
      acc.afterTaxEbay += row.afterTaxEbay ?? 0;
      acc.prep += row.prep ?? 0;
      return acc;
    },
    { sellPrice: 0, cost: 0, shipping: 0, earn: 0, profit: 0, qty: 0, tax: 0, afterTaxEbay: 0, prep: 0 },
  );

  const roi = totals.cost > 0 ? Number(((totals.profit / totals.cost) * 100).toFixed(1)) : 0;

  return { ...totals, roi };
}

export function buildSparklinePoints(values) {
  return values
    .map((value, index) => {
      const x = (index / Math.max(values.length - 1, 1)) * 96 + 2;
      const y = 26 - ((value - 1) / 5) * 18;

      return `${x},${y}`;
    })
    .join(" ");
}

export const PAGE_SIZE_OPTIONS = [20, 40, 60, 120, 240];

export function buildPaginationItems(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, "...", totalPages];
  }

  if (currentPage >= totalPages - 3) {
    return [1, "...", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }

  return [1, "...", currentPage - 1, currentPage, currentPage + 1, "...", totalPages];
}

export function rewriteProductTitle(title) {
  return title
    .replace(/\.\.\.$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(^\w)/, (match) => match.toUpperCase())
    .concat(" | AI Optimized");
}

const ORDERS_CSV_COLUMNS = [
  { key: "orderId", label: "Order ID" },
  { key: "title", label: "Item" },
  { key: "sku", label: "SKU" },
  { key: "buyerName", label: "Buyer" },
  { key: "username", label: "Buyer Username" },
  { key: "email", label: "Buyer Email" },
  { key: "date", label: "Order Date" },
  { key: "status", label: "Status" },
  { key: "total", label: "Total" },
  { key: "totalQuantity", label: "Qty" },
  { key: "trackingNumber", label: "Tracking Number" },
  { key: "carrier", label: "Carrier" },
  { key: "shippingAddress", label: "Shipping Address" },
  { key: "itemBuy", label: "Source Item ID" },
  { key: "itemSell", label: "eBay Item ID" },
  { key: "aliexpressOrderId", label: "AliExpress Order ID" },
  { key: "aliexpressStatus", label: "AliExpress Status" },
];

function escapeCsvValue(value) {
  const str = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

/** Builds a CSV string (with header row) from order rows shaped like mapApiOrder()'s output. */
export function buildOrdersCsv(rows) {
  const header = ORDERS_CSV_COLUMNS.map((col) => escapeCsvValue(col.label)).join(",");
  const lines = rows.map((row) =>
    ORDERS_CSV_COLUMNS.map((col) => escapeCsvValue(row[col.key])).join(","),
  );

  return [header, ...lines].join("\r\n");
}

/** Triggers a browser download of the given text content as a file. */
export function downloadTextFile(filename, content, mimeType = "text/csv;charset=utf-8;") {
  const blob = new Blob(["﻿", content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Universal comparator for grid column sorting.
 * Supports numbers, currencies, dates, and natural string sorting.
 */
export function compareGridValues(leftVal, rightVal, direction = "asc") {
  if (leftVal === rightVal) return 0;
  if (leftVal == null || leftVal === "" || leftVal === "—") return 1;
  if (rightVal == null || rightVal === "" || rightVal === "—") return -1;

  const cleanLeft = typeof leftVal === "string" ? leftVal.replace(/[$,€£¥\s%]/g, "").trim() : leftVal;
  const cleanRight = typeof rightVal === "string" ? rightVal.replace(/[$,€£¥\s%]/g, "").trim() : rightVal;

  const numLeft = Number(cleanLeft);
  const numRight = Number(cleanRight);

  let res = 0;
  if (
    !Number.isNaN(numLeft) &&
    !Number.isNaN(numRight) &&
    cleanLeft !== "" &&
    cleanRight !== ""
  ) {
    res = numLeft - numRight;
  } else {
    res = String(leftVal).localeCompare(String(rightVal), undefined, {
      numeric: true,
      sensitivity: "base",
    });
  }

  return direction === "desc" ? -res : res;
}

