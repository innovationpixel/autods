import { useEffect, useState, useCallback, useRef } from "react";
import { LuRefreshCw, LuSparkles, LuX } from "react-icons/lu";
import "../assets/css/version-update-banner.css";

// Build version injected at compile time by Vite define (__APP_BUILD_VERSION__)
const CURRENT_BUILD_VERSION =
  typeof __APP_BUILD_VERSION__ !== "undefined" ? String(__APP_BUILD_VERSION__) : null;

// How often to check for a new build on prod (every 45 seconds)
const CHECK_INTERVAL_MS = 45000;

export default function VersionUpdateBanner() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const checkingRef = useRef(false);

  const checkForUpdate = useCallback(async () => {
    // Prevent overlapping requests
    if (checkingRef.current) return;
    checkingRef.current = true;

    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
        },
      });

      if (!res.ok) return;

      const data = await res.json();
      const remoteVersion = data?.version ? String(data.version) : null;

      // If we know both versions and they differ, a new build has landed on prod!
      if (
        remoteVersion &&
        CURRENT_BUILD_VERSION &&
        remoteVersion !== CURRENT_BUILD_VERSION
      ) {
        setUpdateAvailable(true);
      }
    } catch {
      // Offline or network error; non-blocking
    } finally {
      checkingRef.current = false;
    }
  }, []);

  useEffect(() => {
    // Initial check after mounting
    const initialTimer = setTimeout(() => {
      checkForUpdate();
    }, 5000);

    // Periodic background polling
    const intervalId = setInterval(checkForUpdate, CHECK_INTERVAL_MS);

    // Check when user switches back to this browser tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkForUpdate();
      }
    };
    const handleFocus = () => {
      checkForUpdate();
    };

    // Vite chunk preload error listener (happens when old chunk hash 404s after deploy)
    const handlePreloadError = () => {
      setUpdateAvailable(true);
      setDismissed(false);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("vite:preloadError", handlePreloadError);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("vite:preloadError", handlePreloadError);
    };
  }, [checkForUpdate]);

  const handleReload = () => {
    try {
      // Clear Cache API if available
      if ("caches" in window) {
        window.caches.keys().then((names) => {
          names.forEach((name) => window.caches.delete(name));
        });
      }
    } catch {
      // Ignore
    }
    // Hard reload
    window.location.reload();
  };

  const handleDismiss = () => {
    setDismissed(true);
  };

  if (!updateAvailable || dismissed) {
    return null;
  }

  return (
    <div
      className="version-update-banner"
      role="alert"
      aria-live="polite"
    >
      <div className="version-update-banner__inner">
        <div className="version-update-banner__content">
          <span className="version-update-banner__icon">
            <LuSparkles size={16} />
          </span>
          <span>
            Please reload the page to apply the latest changes and features.
          </span>
        </div>
        <div className="version-update-banner__actions">
          <button
            type="button"
            className="version-update-banner__btn-reload"
            onClick={handleReload}
            title="Reload the page to load latest version"
          >
            <LuRefreshCw size={14} />
            <span>Reload Page</span>
          </button>
          <button
            type="button"
            className="version-update-banner__btn-close"
            onClick={handleDismiss}
            aria-label="Close update notification"
            title="Dismiss notification"
          >
            <LuX size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
