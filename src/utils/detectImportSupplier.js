import { importSuppliers } from "../components/autods/constants";

/**
 * Safely extracts hostname from a URL or domain string.
 */
export function extractHostname(input) {
  const value = (input ?? "").trim();
  if (!value) return "";
  try {
    const withProto = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    const parsed = new URL(withProto);
    return (parsed.hostname || "").toLowerCase();
  } catch {
    return value.toLowerCase();
  }
}

/**
 * Detect buy-side supplier from a pasted URL or product ID.
 * Returns null when the input is empty or ambiguous (e.g. bare numeric ID).
 */
export function detectImportSupplier(input) {
  const value = (input ?? "").trim();
  if (!value) return null;

  const lower = value.toLowerCase();

  if (
    lower.includes("amazon.") ||
    lower.includes("amzn.to/") ||
    lower.includes("a.co/") ||
    /^[a-z0-9]{10}$/i.test(value)
  ) {
    return "amazon";
  }

  if (lower.includes("walmart.com") || lower.includes("walmart.ca")) {
    return "walmart";
  }

  if (
    lower.includes("aliexpress.") ||
    lower.includes("aliexpress.com") ||
    lower.includes("aliexpress.us")
  ) {
    return "aliexpress";
  }

  if (lower.includes("etsy.com") || lower.includes("etsy.me/")) {
    return "etsy";
  }

  if (lower.includes("ebay.") || lower.includes("/itm/")) {
    return "ebay";
  }

  return null;
}

export function isImportSupplierEnabled(supplierId) {
  const supplier = importSuppliers.find((item) => item.id === supplierId);
  return supplier?.enabled !== false;
}

export function defaultWarehouseForSupplier(supplierId) {
  if (supplierId === "amazon" || supplierId === "walmart" || supplierId === "etsy" || supplierId === "ebay") {
    return "US";
  }

  return "CN";
}

/**
 * Detect relevant ship-from warehouse/country code from a product URL or domain.
 * Supports country-specific domains like aliexpress.com.au, au.aliexpress.com,
 * amazon.com.au, ebay.com.au, aliexpress.co.uk, amazon.de, etc.
 */
export function detectImportWarehouse(input, supplierId = null) {
  const value = (input ?? "").trim();
  if (!value) {
    return supplierId ? defaultWarehouseForSupplier(supplierId) : "CN";
  }

  const hostname = extractHostname(value);
  const lower = value.toLowerCase();

  // 1. Australia (AU) — aliexpress.com.au, au.aliexpress.com, amazon.com.au, ebay.com.au
  if (
    hostname.endsWith(".com.au") ||
    hostname.endsWith(".net.au") ||
    hostname.endsWith(".au") ||
    hostname.includes("aliexpress.com.au") ||
    hostname.includes("au.aliexpress.com") ||
    lower.includes("aliexpress.com.au") ||
    lower.includes("au.aliexpress.com") ||
    lower.includes("amazon.com.au") ||
    lower.includes("ebay.com.au")
  ) {
    return "AU";
  }

  // 2. United Kingdom (UK) — aliexpress.co.uk, uk.aliexpress.com, amazon.co.uk, ebay.co.uk
  if (
    hostname.endsWith(".co.uk") ||
    hostname.endsWith(".uk") ||
    hostname.includes("uk.aliexpress.com") ||
    lower.includes("aliexpress.co.uk") ||
    lower.includes("uk.aliexpress.com") ||
    lower.includes("amazon.co.uk") ||
    lower.includes("ebay.co.uk")
  ) {
    return "UK";
  }

  // 3. Germany (DE) — aliexpress.de, de.aliexpress.com, amazon.de, ebay.de
  if (
    hostname.endsWith(".de") ||
    hostname.includes("de.aliexpress.com") ||
    lower.includes("aliexpress.de") ||
    lower.includes("de.aliexpress.com") ||
    lower.includes("amazon.de") ||
    lower.includes("ebay.de")
  ) {
    return "DE";
  }

  // 4. France (FR) — aliexpress.fr, fr.aliexpress.com, amazon.fr, ebay.fr
  if (
    hostname.endsWith(".fr") ||
    hostname.includes("fr.aliexpress.com") ||
    lower.includes("aliexpress.fr") ||
    lower.includes("fr.aliexpress.com") ||
    lower.includes("amazon.fr") ||
    lower.includes("ebay.fr")
  ) {
    return "FR";
  }

  // 5. United States (US) — aliexpress.us, us.aliexpress.com, walmart.com, amazon.com, ebay.com
  if (
    hostname.endsWith(".us") ||
    hostname.includes("us.aliexpress.com") ||
    lower.includes("aliexpress.us") ||
    lower.includes("us.aliexpress.com") ||
    lower.includes("walmart.com") ||
    lower.includes("amazon.com") ||
    lower.includes("ebay.com") ||
    lower.includes("etsy.com")
  ) {
    return "US";
  }

  // Default to supplier's primary default (e.g. "CN" for general AliExpress, "US" for Amazon/Walmart)
  const resolvedSupplier = supplierId || detectImportSupplier(input);
  return defaultWarehouseForSupplier(resolvedSupplier);
}

export function importSupplierHint(supplierId) {
  switch (supplierId) {
    case "amazon":
      return "Paste an Amazon product URL or ASIN (e.g. B08N5WRWNW)";
    case "walmart":
      return "Paste a Walmart product URL or item ID (e.g. 123456789)";
    case "etsy":
      return "Paste an Etsy listing URL or listing ID (e.g. 1234567890)";
    case "ebay":
      return "Paste an eBay listing URL or item ID (e.g. 123456789012)";
    case "aliexpress":
      return "Paste an AliExpress product URL or item ID (e.g. 1005005760033715)";
    default:
      return "This supplier is not connected yet.";
  }
}

export function applyDetectedImportSupplier(input, { onSupplierChange, onWarehouseChange }) {
  const detectedSupplier = detectImportSupplier(input);
  if (detectedSupplier && isImportSupplierEnabled(detectedSupplier)) {
    onSupplierChange?.(detectedSupplier);
  }

  const detectedWarehouse = detectImportWarehouse(input, detectedSupplier);
  if (detectedWarehouse) {
    onWarehouseChange?.(detectedWarehouse);
  }
}
