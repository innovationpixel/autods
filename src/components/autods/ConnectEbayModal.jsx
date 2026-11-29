import { LuChevronDown, LuLoader, LuX } from "react-icons/lu";

export const EBAY_MARKETPLACES = [
  { value: "EBAY_US", label: "United States — ebay.com" },
  { value: "EBAY_GB", label: "United Kingdom — ebay.co.uk" },
  { value: "EBAY_AU", label: "Australia — ebay.com.au" },
  { value: "EBAY_CA", label: "Canada — ebay.ca" },
  { value: "EBAY_DE", label: "Germany — ebay.de" },
  { value: "EBAY_FR", label: "France — ebay.fr" },
  { value: "EBAY_IT", label: "Italy — ebay.it" },
  { value: "EBAY_ES", label: "Spain — ebay.es" },
];

function ConnectEbayModal({
  open,
  onClose,
  onConnect,
  connecting = false,
  siteId = "EBAY_US",
  onSiteChange,
  storesLimit = 1,
  storesCount = 0,
  linkedStoresCount = 0,
  linkedStores = [],
  quotaBreached = false,
  canConnectNew = true,
  onUpgrade,
}) {
  if (!open) {
    return null;
  }

  const isLimitReached = Boolean(storesLimit > 0 && storesCount >= storesLimit);
  const isSlotBound = !isLimitReached && linkedStoresCount >= storesLimit && linkedStoresCount > 0;

  return (
    <div className="connect-ebay-modal-layer" role="presentation">
      <button
        type="button"
        className="connect-ebay-modal-layer__backdrop"
        aria-label="Close connect eBay dialog"
        onClick={onClose}
      />

      <section
        className="connect-ebay-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Connect eBay"
      >
        <button type="button" className="connect-ebay-modal__close" aria-label="Close" onClick={onClose}>
          <LuX />
        </button>

        <div className="connect-ebay-modal__logo" aria-hidden="true">
          <span className="connect-ebay-modal__logo-e">e</span>
          <span className="connect-ebay-modal__logo-b">b</span>
          <span className="connect-ebay-modal__logo-a">a</span>
          <span className="connect-ebay-modal__logo-y">y</span>
        </div>

        <h2 className="connect-ebay-modal__title">Connect eBay</h2>
        <p className="connect-ebay-modal__copy">
          Add your eBay seller account to import products, sync listings, and automate orders.
        </p>

        {isLimitReached ? (
          <div style={{
            background: "#fff1f2",
            border: "1px solid #fecdd3",
            borderRadius: 8,
            padding: "12px 14px",
            marginBottom: 16,
            color: "#9f1239",
            fontSize: 13,
            lineHeight: 1.4,
          }}>
            <strong style={{ display: "block", marginBottom: 4 }}>
              Store Connection Limit Reached ({storesCount} / {storesLimit})
            </strong>
            <span>
              Your current plan allows up to {storesLimit} connected store{storesLimit === 1 ? "" : "s"}. Upgrade your plan to connect additional stores.
            </span>
          </div>
        ) : (
          <>
            {isSlotBound ? (
              <div style={{
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
                borderRadius: 8,
                padding: "11px 14px",
                marginBottom: 14,
                color: "#1e40af",
                fontSize: 12.5,
                lineHeight: 1.45,
              }}>
                <strong style={{ display: "block", marginBottom: 2, color: "#1e3a8a" }}>
                  Store Quota Registered
                </strong>
                <span>
                  Your plan quota ({storesLimit} store) is registered to your previously linked eBay account{linkedStores.length > 0 && linkedStores[0]?.ebay_username ? ` (${linkedStores[0].ebay_username})` : ""}. Reconnecting that account is allowed. Connecting a different eBay store requires upgrading your plan.
                </span>
              </div>
            ) : null}
          </>
        )}

        <label className="connect-ebay-modal__field">
          <span className="connect-ebay-modal__label">eBay marketplace (Country)</span>
          <div className="connect-ebay-modal__select-wrap">
            <select
              value={siteId}
              onChange={(event) => onSiteChange?.(event.target.value)}
              disabled={connecting || isLimitReached}
            >
              {EBAY_MARKETPLACES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <LuChevronDown />
          </div>
          <span style={{ fontSize: 12, color: "#6b7280", marginTop: 4, display: "block" }}>
            Select your eBay store's country before connecting. This cannot be changed once connected.
          </span>
        </label>

        {isLimitReached ? (
          <button
            type="button"
            className="connect-ebay-modal__submit"
            style={{ background: "#4f46e5", cursor: "pointer" }}
            onClick={() => {
              onClose?.();
              if (onUpgrade) {
                onUpgrade();
              } else {
                window.location.hash = "#plans";
              }
            }}
          >
            <span>Upgrade Plan to Connect More Stores</span>
          </button>
        ) : (
          <button
            type="button"
            className="connect-ebay-modal__submit"
            onClick={onConnect}
            disabled={connecting}
          >
            {connecting ? (
              <>
                <LuLoader className="spin-icon" />
                <span>Opening eBay…</span>
              </>
            ) : (
              <span>Authorize on eBay</span>
            )}
          </button>
        )}

        <p className="connect-ebay-modal__footnote">
          You&apos;ll be redirected to eBay to sign in and approve Auto DS access.
        </p>
      </section>
    </div>
  );
}

export default ConnectEbayModal;
