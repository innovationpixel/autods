import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  LuArrowDownRight,
  LuBadgeCheck,
  LuCalendarDays,
  LuChevronDown,
  LuCircleCheck,
  LuClipboardList,
  LuCrown,
  LuHeadphones,
  LuLoader,
  LuPackage2,
  LuPackageSearch,
  LuRefreshCw,
  LuSettings2,
  LuShield,
  LuTrendingUp,
  LuUserRound,
  LuUsers,
  LuWalletCards,
  LuX,
} from "react-icons/lu";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { selectUserRole } from "../../../store/selectors/AuthSelectors";
import { toast } from "../../../utils/toast";
import { getAdminDashboard, syncAdminStripeInvoices } from "../../../services/AdminService";

const DATE_PRESETS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
  { value: "1y", label: "Last 1 Year" },
  { value: "all", label: "All Time" },
  { value: "custom", label: "Custom Range…" },
];

function formatMoney(value, currency = "USD") {
  const amount = Number(value ?? 0);
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function trendPercent(current, previous) {
  const cur = Number(current ?? 0);
  const prev = Number(previous ?? 0);
  if (prev === 0) {
    return cur > 0 ? 100 : 0;
  }
  return Math.round(((cur - prev) / prev) * 100);
}

function EbayTrend({ current, previous }) {
  const change = trendPercent(current, previous);
  const positive = change >= 0;
  const Icon = positive ? LuTrendingUp : LuArrowDownRight;

  return (
    <span
      className="ebay-kpi-card__trend"
      style={!positive ? { color: "#e5484d" } : undefined}
    >
      <Icon />
      {Math.abs(change)}%
    </span>
  );
}

function ChartTooltip({ active, payload, label, valuePrefix = "" }) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="admin-dash__tooltip">
      <strong>{label}</strong>
      <span>{valuePrefix}{payload[0]?.value}</span>
    </div>
  );
}

function AdminDashboardPage() {
  const role = useSelector(selectUserRole);
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [datePreset, setDatePreset] = useState("30d");
  const [dateDropdownOpen, setDateDropdownOpen] = useState(false);
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [customRangeOpen, setCustomRangeOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const customRangeDialogRef = useRef(null);
  const dateFilterButtonRef = useRef(null);
  const requestIdRef = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [stripeSyncOpen, setStripeSyncOpen] = useState(false);
  const [stripeInvoiceInput, setStripeInvoiceInput] = useState("");
  const [syncingStripe, setSyncingStripe] = useState(false);
  const stripeSyncDialogRef = useRef(null);
  const [showAllSignups, setShowAllSignups] = useState(false);
  const [showAllTopClients, setShowAllTopClients] = useState(false);

  useEffect(() => {
    if (role && role !== "super_admin") {
      navigate("/");
    }
  }, [role, navigate]);

  const loadDashboard = useCallback(
    (preset = "30d", from = "", to = "") => {
      const requestId = ++requestIdRef.current;
      setRefreshing(true);
      const params = { preset };
      if (preset === "custom") {
        if (from) params.from_date = from;
        if (to) params.to_date = to;
      }

      getAdminDashboard(params)
        .then((res) => {
          if (requestId === requestIdRef.current) setDashboard(res.data);
        })
        .catch(() => {
          if (requestId === requestIdRef.current) toast.error("Failed to load admin dashboard.");
        })
        .finally(() => {
          if (requestId === requestIdRef.current) {
            setLoading(false);
            setRefreshing(false);
          }
        });
    },
    [],
  );

  useEffect(() => {
    if (role !== "super_admin") return;
    loadDashboard("30d");
  }, [role, loadDashboard]);

  useEffect(() => {
    const dialog = customRangeDialogRef.current;
    if (!dialog) return;
    if (customRangeOpen && !dialog.open) {
      dialog.showModal();
    } else if (!customRangeOpen && dialog.open) {
      dialog.close();
      dateFilterButtonRef.current?.focus();
    }
  }, [customRangeOpen]);

  useEffect(() => {
    const dialog = stripeSyncDialogRef.current;
    if (!dialog) return;
    if (stripeSyncOpen && !dialog.open) {
      dialog.showModal();
    } else if (!stripeSyncOpen && dialog.open) {
      dialog.close();
    }
  }, [stripeSyncOpen]);

  const handleSyncStripe = async (event) => {
    event.preventDefault();
    setSyncingStripe(true);
    try {
      const payload = {};
      const trimmedInvoice = stripeInvoiceInput.trim();
      if (trimmedInvoice) {
        payload.invoice = trimmedInvoice;
      }
      const res = await syncAdminStripeInvoices(payload);
      toast.success(res.data?.message || "Stripe invoices synced.");
      setStripeSyncOpen(false);
      setStripeInvoiceInput("");
      loadDashboard(datePreset, customFrom, customTo);
    } catch (err) {
      toast.error(
        err?.response?.data?.error ??
          err?.response?.data?.message ??
          "Failed to sync Stripe invoices."
      );
    } finally {
      setSyncingStripe(false);
    }
  };

  const handleSelectPreset = (presetVal) => {
    setDateDropdownOpen(false);
    if (presetVal === "custom") {
      setDraftFrom(customFrom);
      setDraftTo(customTo);
      setCustomRangeOpen(true);
      return;
    }
    setDatePreset(presetVal);
    loadDashboard(presetVal);
  };

  const handleApplyCustom = (event) => {
    event.preventDefault();
    if (!draftFrom || !draftTo) {
      toast.error("Please specify both a start and end date.");
      return;
    }
    if (draftFrom > draftTo) {
      toast.error("End date must be on or after the start date.");
      return;
    }
    setCustomFrom(draftFrom);
    setCustomTo(draftTo);
    setDatePreset("custom");
    setCustomRangeOpen(false);
    loadDashboard("custom", draftFrom, draftTo);
  };

  const activePreset = DATE_PRESETS.find((p) => p.value === datePreset) || DATE_PRESETS[2];
  const activeLabel =
    datePreset === "custom" && customFrom && customTo
      ? `${customFrom} to ${customTo}`
      : activePreset.label;

  const stats = dashboard?.stats ?? {};
  const trends = dashboard?.trends ?? {};
  const charts = dashboard?.charts ?? {};
  const activityMix = dashboard?.activity_mix ?? [];
  const recentUsers = dashboard?.recent_users ?? [];
  const topClients = dashboard?.top_clients ?? [];
  const platform = dashboard?.platform ?? {};

  const filteredRevenue = stats.revenue_filtered ?? trends.revenue ?? trends.revenue_30d ?? 0;
  const revenueBreakdown = dashboard?.revenue_breakdown ?? [
    { label: "Subscription Plans", amount: stats.revenue_subscriptions ?? 0, percentage: 0, color: "#6366f1" },
    { label: "Wallet Deposits", amount: stats.revenue_wallet_deposits ?? 0, percentage: 0, color: "#10b981" },
    { label: "Direct / Order Payments", amount: stats.revenue_other ?? 0, percentage: 0, color: "#f59e0b" },
  ];

  const kpiCards = useMemo(
    () => [
      {
        id: "clients",
        label: "Active Clients",
        value: stats.clients_active ?? 0,
        sub: `${stats.clients_total ?? 0} total · ${stats.clients_inactive ?? 0} inactive`,
        icon: LuUsers,
        trend: {
          current: trends.new_clients ?? trends.new_clients_30d,
          previous: trends.new_clients_prev ?? trends.new_clients_prev_30d,
        },
      },
      {
        id: "revenue",
        label: "Total Revenue",
        value: formatMoney(filteredRevenue),
        sub: `${formatMoney(stats.revenue_total)} all time · ${activeLabel}`,
        icon: LuCrown,
        trend: {
          current: trends.revenue ?? trends.revenue_30d,
          previous: trends.revenue_prev ?? trends.revenue_prev_30d,
        },
      },
      {
        id: "orders",
        label: "Total Orders",
        value: trends.orders ?? trends.orders_30d ?? 0,
        sub: `${stats.orders_total ?? 0} total synced`,
        icon: LuClipboardList,
        trend: {
          current: trends.orders ?? trends.orders_30d,
          previous: trends.orders_prev ?? trends.orders_prev_30d,
        },
      },
      {
        id: "listings",
        label: "Active Listings",
        value: stats.listings_total ?? 0,
        sub: `${stats.subscriptions_active ?? 0} active subscriptions`,
        icon: LuPackage2,
      },
      {
        id: "users",
        label: "Total Users",
        value: stats.users_total ?? 0,
        sub: "Across all client accounts",
        icon: LuUserRound,
      },
    ],
    [stats, trends, filteredRevenue, activeLabel],
  );

  const activityTotal = useMemo(
    () => activityMix.reduce((sum, item) => sum + Number(item.value ?? 0), 0),
    [activityMix],
  );

  const topClientsMax = topClients[0]?.orders_count || 1;

  if (role !== "super_admin") {
    return null;
  }

  if (loading) {
    return (
      <section className="admin-page__loading card-wrapper">
        <LuLoader className="spin-icon" />
        <span>Loading dashboard…</span>
      </section>
    );
  }

  return (
    <section className="ebay-dashboard">
      {/* ===================================================
          HEADER
          =================================================== */}

      <header className="ebay-dashboard__header">
        <div className="ebay-dashboard__welcome">
          <h1>Admin Dashboard</h1>

          <p>Live counts, growth trends, and activity across all client accounts.</p>
        </div>

        <div className="ebay-dashboard__header-right" style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {/* DATE FILTER DROPDOWN */}
          <div className="ebay-date-filter" style={{ position: "relative" }}>
            <button
              type="button"
              className="ebay-date-button"
              ref={dateFilterButtonRef}
              onClick={() => setDateDropdownOpen((prev) => !prev)}
              aria-expanded={dateDropdownOpen}
              title="Filter statistics by date range"
            >
              <LuCalendarDays />
              <span>{activeLabel}</span>
              <LuChevronDown className={dateDropdownOpen ? "ebay-chevron--open" : ""} />
            </button>

            {dateDropdownOpen && (
              <div className="ebay-date-dropdown" style={{ minWidth: "190px", zIndex: 100 }}>
                {DATE_PRESETS.map((preset) => (
                  <button
                    type="button"
                    key={preset.value}
                    className={`ebay-date-option ${datePreset === preset.value ? "ebay-date-option--active" : ""}`}
                    onClick={() => handleSelectPreset(preset.value)}
                  >
                    <span>{preset.label}</span>
                    {datePreset === preset.value && <LuCircleCheck />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className="ebay-date-button"
            onClick={() => loadDashboard(datePreset, customFrom, customTo)}
            title="Refresh statistics"
            disabled={refreshing}
          >
            <LuRefreshCw className={refreshing ? "spin-icon" : ""} />
            <span>{refreshing ? "Syncing…" : "Refresh"}</span>
          </button>

          <button
            type="button"
            className="ebay-date-button"
            onClick={() => setStripeSyncOpen(true)}
            title="Sync missing paid Stripe invoices into revenue"
          >
            <LuWalletCards />
            <span>Sync Stripe</span>
          </button>

          <button
            type="button"
            className="ebay-date-button"
            onClick={() => navigate("/admin/clients")}
          >
            <LuUsers />
            <span>Clients</span>
          </button>

          <button
            type="button"
            className="ebay-date-button"
            onClick={() => navigate("/admin/settings")}
          >
            <LuSettings2 />
            <span>Settings</span>
          </button>
        </div>
      </header>

      <dialog
        ref={customRangeDialogRef}
        className="admin-date-range-dialog"
        aria-labelledby="admin-date-range-title"
        onCancel={(event) => {
          event.preventDefault();
          setCustomRangeOpen(false);
        }}
      >
        <form onSubmit={handleApplyCustom}>
          <div className="admin-date-range-dialog__head">
            <span className="admin-date-range-dialog__icon"><LuCalendarDays aria-hidden="true" /></span>
            <div>
              <h2 id="admin-date-range-title">Custom Date Range</h2>
              <p>Select the start and end dates for your dashboard.</p>
            </div>
            <button
              type="button"
              className="admin-date-range-dialog__close"
              aria-label="Close date range"
              onClick={() => setCustomRangeOpen(false)}
            >
              <LuX aria-hidden="true" />
            </button>
          </div>
          <div className="admin-date-range-dialog__fields">
            <label>
              <span>Start date</span>
              <input type="date" required value={draftFrom} onChange={(event) => setDraftFrom(event.target.value)} />
            </label>
            <label>
              <span>End date</span>
              <input type="date" required min={draftFrom || undefined} value={draftTo} onChange={(event) => setDraftTo(event.target.value)} />
            </label>
          </div>
          <div className="admin-date-range-dialog__actions">
            <button type="button" className="admin-date-range-dialog__cancel" onClick={() => setCustomRangeOpen(false)}>Cancel</button>
            <button type="submit" className="admin-date-range-dialog__apply">Apply</button>
          </div>
        </form>
      </dialog>

      <dialog
        ref={stripeSyncDialogRef}
        className="admin-date-range-dialog"
        aria-labelledby="admin-stripe-sync-title"
        onCancel={(event) => {
          event.preventDefault();
          if (!syncingStripe) setStripeSyncOpen(false);
        }}
      >
        <form onSubmit={handleSyncStripe}>
          <div className="admin-date-range-dialog__head">
            <span className="admin-date-range-dialog__icon"><LuWalletCards aria-hidden="true" /></span>
            <div>
              <h2 id="admin-stripe-sync-title">Sync Stripe Invoices</h2>
              <p>Import paid Stripe invoices missing from portal revenue (leave blank to sync recent paid invoices).</p>
            </div>
            <button
              type="button"
              className="admin-date-range-dialog__close"
              aria-label="Close Stripe sync"
              disabled={syncingStripe}
              onClick={() => setStripeSyncOpen(false)}
            >
              <LuX aria-hidden="true" />
            </button>
          </div>
          <div className="admin-date-range-dialog__fields">
            <label style={{ gridColumn: "1 / -1" }}>
              <span>Stripe Invoice # or ID (optional)</span>
              <input
                type="text"
                placeholder="e.g. IP6UUBRN-0001 or in_... (optional)"
                value={stripeInvoiceInput}
                onChange={(event) => setStripeInvoiceInput(event.target.value)}
                disabled={syncingStripe}
              />
            </label>
          </div>
          <div className="admin-date-range-dialog__actions">
            <button
              type="button"
              className="admin-date-range-dialog__cancel"
              disabled={syncingStripe}
              onClick={() => setStripeSyncOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="admin-date-range-dialog__apply" disabled={syncingStripe}>
              {syncingStripe ? "Syncing…" : (stripeInvoiceInput.trim() ? "Sync Invoice" : "Sync All Paid")}
            </button>
          </div>
        </form>
      </dialog>

      {/* ===================================================
          KPI CARDS
          =================================================== */}

      <section className="ebay-kpi-grid">
        {kpiCards.map((card) => {
          const Icon = card.icon;

          return (
            <article className="ebay-kpi-card" key={card.id}>
              <div className="ebay-kpi-card__top">
                <span className="ebay-kpi-card__icon">
                  <Icon />
                </span>

                {card.trend ? (
                  <EbayTrend current={card.trend.current} previous={card.trend.previous} />
                ) : null}
              </div>

              <div className="ebay-kpi-card__label">{card.label}</div>

              <div className="ebay-kpi-card__value">{card.value}</div>

              <span className="ebay-kpi-card__period">{card.sub}</span>
            </article>
          );
        })}

      </section>

      {/* ===================================================
          MAIN GRID
          =================================================== */}

      <section className="ebay-main-grid">
        {/* =================================================
            REVENUE & GROWTH
            ================================================= */}

        <article className="ebay-card ebay-sales-card">
          <div className="ebay-card__header">
            <div>
              <div className="ebay-card__title-row">
                <span className="ebay-purple-icon">
                  <LuTrendingUp />
                </span>

                <h2>Revenue &amp; Client Growth</h2>
              </div>

              <p>Track platform revenue and new client signups.</p>
            </div>
          </div>

          {/* VALUES */}

          <div className="ebay-sales-values">
            <div>
              <span>Revenue ({activeLabel})</span>

              <strong>{formatMoney(filteredRevenue)}</strong>
            </div>

            <div>
              <span>New Clients</span>

              <strong>{trends.new_clients ?? trends.new_clients_30d ?? 0}</strong>
            </div>

            <div>
              <span>Orders Synced</span>

              <strong>{trends.orders ?? trends.orders_30d ?? 0}</strong>
            </div>
          </div>

          {/* REVENUE BREAKDOWN BARS & PILLS (ITEM 16) */}
          <div style={{ padding: "0 18px 16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--muted-color, #475569)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                Revenue Breakdown by Stream
              </span>
              <span style={{ fontSize: "12px", fontWeight: 700, color: "#10b981" }}>
                {formatMoney(filteredRevenue)} total in period
              </span>
            </div>

            {/* Proportion Bar */}
            <div style={{ display: "flex", height: "8px", borderRadius: "999px", overflow: "hidden", background: "rgba(226, 232, 240, 0.6)", gap: "2px" }}>
              {revenueBreakdown.map((item) => (
                <div
                  key={item.label}
                  style={{
                    width: `${item.percentage > 0 ? item.percentage : 0}%`,
                    backgroundColor: item.color,
                    borderRadius: "999px",
                    transition: "width 0.4s ease",
                  }}
                  title={`${item.label}: ${formatMoney(item.amount)} (${item.percentage}%)`}
                />
              ))}
            </div>

            {/* Stream Tiles */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px", marginTop: "12px" }}>
              {revenueBreakdown.map((item) => (
                <div
                  key={item.label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    background: "rgba(248, 250, 252, 0.8)",
                    border: "1px solid rgba(226, 232, 240, 0.9)",
                  }}
                >
                  <span style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: item.color, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "11px", color: "var(--muted-color, #64748b)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {item.label}
                    </div>
                    <div style={{ fontSize: "13px", fontWeight: 700, color: "#1e293b", marginTop: "1px" }}>
                      {formatMoney(item.amount)}{" "}
                      <small style={{ fontWeight: 500, color: "#64748b", fontSize: "11px" }}>({item.percentage}%)</small>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* CHART */}

          <div style={{ padding: "0 15px 10px" }}>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={charts.revenue ?? []}>
                <defs>
                  <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8c3df4" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#8c3df4" stopOpacity={0.02} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="rgba(148,163,184,0.25)" />

                <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />

                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} width={44} />

                <Tooltip content={<ChartTooltip valuePrefix="$" />} />

                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#8c3df4"
                  strokeWidth={2.4}
                  fill="url(#revenueGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* =================================================
            PLATFORM HEALTH
            ================================================= */}

        <article className="ebay-card ebay-performance-card">
          <div className="ebay-card__header">
            <div className="ebay-card__title-row">
              <span className="ebay-purple-icon">
                <LuShield />
              </span>

              <h2>Platform Health</h2>
            </div>

            <button
              type="button"
              className="ebay-view-all"
              onClick={() => navigate("/admin/settings")}
            >
              Manage
            </button>
          </div>

          <div className="ebay-status-list">
            {[
              ["AliExpress", platform.connected ? "Connected" : "Not connected", LuBadgeCheck],
              ["Active Subscriptions", stats.subscriptions_active ?? 0, LuShield],
              ["Active Plans", stats.plans_active ?? 0, LuClipboardList],
              ["Wallet Float", formatMoney(stats.wallet_balance_total), LuWalletCards],
              ["Support Tickets", stats.support_conversations_total ?? 0, LuHeadphones],
              ["Sourcing Requests", stats.sourcing_requests_total ?? 0, LuPackageSearch],
              ["Super Admins", stats.super_admins_total ?? 0, LuUserRound],
            ].map(([label, value, Icon]) => (
              <div className="ebay-status-row" key={label}>
                <div className="ebay-status-row__label">
                  <span>
                    <Icon />
                  </span>

                  {label}
                </div>

                <div className="ebay-status-row__value">
                  <i />

                  {value}
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>

      {/* ===================================================
          LOWER GRID
          =================================================== */}

      <section className="ebay-lower-grid">
        {/* =================================================
            RECENT SIGNUPS
            ================================================= */}

        <article className="ebay-card ebay-orders-card admin-recent-signups">
          <div className="ebay-card__header">
            <div className="ebay-card__title-row">
              <span className="ebay-purple-icon">
                <LuUsers />
              </span>

              <h2>Recent Signups</h2>
            </div>

            <button
              type="button"
              className="ebay-view-all"
              onClick={() => navigate("/admin/clients")}
            >
              View All
            </button>
          </div>

          <div className="ebay-activity-list" id="admin-recent-signups-list">
            {recentUsers.length ? (
              (showAllSignups ? recentUsers : recentUsers.slice(0, 3)).map((user) => (
                <div className="ebay-activity-row" key={user.id}>
                  <span className="ebay-activity-icon">
                    {user.name?.slice(0, 1)?.toUpperCase() || "?"}
                  </span>

                  <div>
                    <strong>{user.name}</strong>

                    <span>{user.email}</span>

                    <small>
                      {user.current_plan?.title ?? "No plan"} · {formatDate(user.created_at)}
                    </small>
                  </div>
                </div>
              ))
            ) : (
              <p className="admin-page__muted">No users yet.</p>
            )}
          </div>
          {recentUsers.length > 3 ? (
            <div className="admin-recent-signups__footer">
              <button
                type="button"
                className="admin-recent-signups__toggle"
                aria-expanded={showAllSignups}
                aria-controls="admin-recent-signups-list"
                onClick={() => setShowAllSignups((current) => !current)}
              >
                {showAllSignups ? "See Less" : "See More"}
                <LuChevronDown aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </article>

        {/* =================================================
            TOP CLIENTS
            ================================================= */}

        <article className="ebay-card ebay-products-card admin-top-clients">
          <div className="ebay-card__header">
            <div className="ebay-card__title-row">
              <span className="ebay-purple-icon">
                <LuTrendingUp />
              </span>

              <h2>Top Clients by Orders</h2>
            </div>
          </div>

          <div className="ebay-products-list" id="admin-top-clients-list">
            {topClients.length ? (
              (showAllTopClients ? topClients : topClients.slice(0, 3)).map((client, index) => (
                <div className="ebay-product-row" key={client.id}>
                  <span className="ebay-product-rank">{index + 1}</span>

                  <span
                    className="ebay-activity-icon"
                    style={{ width: 31, height: 31, flex: "0 0 31px", borderRadius: 5 }}
                  >
                    {client.name?.slice(0, 1)?.toUpperCase() || "?"}
                  </span>

                  <div className="ebay-product-info">
                    <strong>{client.name}</strong>

                    <span>{client.orders_count} orders</span>
                  </div>

                  <div className="ebay-product-bar">
                    <i
                      style={{
                        width: `${Math.max(8, Math.round((client.orders_count / topClientsMax) * 100))}%`,
                      }}
                    />
                  </div>

                  <strong className="ebay-product-price">{client.listings_count} lst</strong>
                </div>
              ))
            ) : (
              <p className="admin-page__muted">No client activity yet.</p>
            )}
          </div>
          {topClients.length > 3 ? (
            <div className="admin-top-clients__footer">
              <button
                type="button"
                className="admin-top-clients__toggle"
                aria-expanded={showAllTopClients}
                aria-controls="admin-top-clients-list"
                onClick={() => setShowAllTopClients((current) => !current)}
              >
                {showAllTopClients ? "See Less" : "See More"}
                <LuChevronDown aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </article>

        {/* =================================================
            ACTIVITY MIX
            ================================================= */}

        <article className="ebay-card ebay-activity-card admin-activity-mix">
          <div className="ebay-card__header">
            <div className="ebay-card__title-row">
              <span className="ebay-purple-icon">
                <LuRefreshCw />
              </span>
              <div>
                <h2>Activity Mix</h2>
                <p>Activity breakdown · {activeLabel}</p>
              </div>
            </div>
          </div>

          <div className="admin-activity-mix__body">
            <div className="admin-activity-mix__chart" role="img" aria-label={`${activityTotal.toLocaleString()} total activities`}>
              {activityTotal > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activityMix}
                      dataKey="value"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius="71%"
                      outerRadius="94%"
                      paddingAngle={3}
                      stroke="none"
                      cornerRadius={3}
                    >
                      {activityMix.map((entry) => (
                        <Cell key={entry.label} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="admin-activity-mix__empty-ring" aria-hidden="true" />
              )}
              <div className="admin-activity-mix__total">
                <strong>{activityTotal.toLocaleString()}</strong>
                <span>Total activity</span>
              </div>
            </div>

            <ul className="admin-activity-mix__legend" aria-label="Activity breakdown">
              {activityMix.map((item) => {
                const value = Number(item.value ?? 0);
                const share = activityTotal > 0 ? (value / activityTotal) * 100 : 0;
                return (
                  <li key={item.label}>
                    <div className="admin-activity-mix__row">
                      <span className="admin-activity-mix__dot" style={{ backgroundColor: item.color }} aria-hidden="true" />
                      <span className="admin-activity-mix__label">{item.label}</span>
                      <strong>{value.toLocaleString()}</strong>
                      <span className="admin-activity-mix__share">{share.toFixed(1)}%</span>
                    </div>
                    <div className="admin-activity-mix__track" aria-hidden="true">
                      <span style={{ width: `${Math.max(0, Math.min(100, share))}%`, backgroundColor: item.color }} />
                    </div>
                  </li>
                );
              })}
              {!activityMix.length ? (
                <li className="admin-activity-mix__empty">No activity in this period.</li>
              ) : null}
            </ul>
          </div>
        </article>
      </section>
    </section>
  );
}

export default AdminDashboardPage;
