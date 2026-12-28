import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "../../../utils/toast";
import { getOrders, getOrdersGoogleSheetStatus, inviteOrdersGoogleSheetMembers, pushOrderTracking, syncOrderCalculations, syncOrdersGoogleSheet, updateOrderCost, updateOrderFulfillment, updateOrderSource, updateOrderTracking } from "../../../services/OrderService";
import {
  LuBadgeCheck,
  LuChartLine,
  LuChevronLeft,
  LuCheck,
  LuChevronRight,
  LuClipboardList,
  LuClock3,
  LuCopy,
  LuExternalLink,
  LuFileSpreadsheet,
  LuLoader,
  LuPencil,
  LuRefreshCcw,
  LuSearch,
  LuSlidersHorizontal,
  LuStore,
  LuTruck,
  LuUpload,
  LuUserPlus,
  LuWalletCards,
  LuX,
} from "react-icons/lu";
import {
  buildPaginationItems,
  detectTrackingCarrier,
  formatCalculationAmount,
  formatCalculationRoi,
  formatDisplayDate,
  mapApiOrderToCalculationRow,
  normalizeTrackingCarrier,
  platformLabel,
  summarizeCalculations,
  compareGridValues,
} from "../helpers";
import GridSortHeader from "../GridSortHeader";
import { getApiErrorMessage } from "../../../utils/apiErrors";
import InviteSheetMembersModal from "../InviteSheetMembersModal";
import QuickEditModal from "../QuickEditModal";
import OrderSourceModal from "../OrderSourceModal";
import ProductItemIdCell from "../ProductItemIdCell";
import PageFilterPanel from "../PageFilterPanel";
import { FilterCheckbox, FilterInput, FilterSelect } from "../FilterField";
import { orderStatusOptions } from "../constants";
import CalculationColumnManager from "../CalculationColumnManager";
import {
  getVisibleCalculationTableMinWidth,
  loadVisibleCalculationColumnIds,
  resolveVisibleCalculationColumns,
  saveVisibleCalculationColumnIds,
} from "../calculationColumns";
import {
  DEFAULT_DATE_PRESET,
  ORDER_DATE_PRESETS,
  ORDER_SORT_OPTIONS,
  getDateRangeForPreset,
  getDefaultOrderFilters,
} from "../orderFilters";

const ebayStatusIcons = {
  pending: LuClock3,
  ordered: LuClipboardList,
  shipped: LuTruck,
  delivered: LuBadgeCheck,
  canceled: LuX,
};

const summaryCards = [
  { key: "sellPrice", label: "Total Sales", tone: "mint", icon: LuChartLine },
  { key: "cost", label: "Total Cost", tone: "peach", icon: LuWalletCards },
  { key: "tax", label: "Total Tax", tone: "amber", icon: LuWalletCards },
  { key: "shipping", label: "Total Shipping", tone: "amber", icon: LuTruck },
  { key: "earn", label: "Total Earn", tone: "mint", icon: LuChartLine },
  { key: "profit", label: "Total Profit", tone: "green", icon: LuBadgeCheck },
  { key: "roi", label: "Total ROI", tone: "amber", icon: LuChartLine },
];

const editableFieldMeta = {
  cost: {
    title: "Edit Cost",
    description: "The AliExpress (or other supplier) cost for this order.",
    label: "Cost",
  },
  prep: {
    title: "Edit Prep Cost",
    description: "The prep/handling cost for this order.",
    label: "Prep Cost",
  },
  shipping: {
    title: "Edit Shipping Cost",
    description: "The shipping cost for this order.",
    label: "Shipping Cost",
  },
};

function copyTextToClipboard(text) {
  const legacyCopy = () => {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(field);
    return ok;
  };

  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).catch(() => {
      if (!legacyCopy()) throw new Error("copy failed");
    });
  }

  return legacyCopy() ? Promise.resolve() : Promise.reject(new Error("copy failed"));
}

function CopyIdButton({ value }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (event) => {
    event.stopPropagation();
    try {
      await copyTextToClipboard(value);
      setCopied(true);
      toast.success("Order ID copied.");
      setTimeout(() => setCopied(false), 1400);
    } catch {
      toast.error("Couldn't copy the order ID.");
    }
  };

  return (
    <button
      type="button"
      className={`calculations-copy-btn ${copied ? "calculations-copy-btn--copied" : ""}`}
      onClick={handleCopy}
      title="Copy order ID"
      aria-label={`Copy order ID ${value}`}
    >
      {copied ? <LuCheck /> : <LuCopy />}
    </button>
  );
}

function CalculationsContent({
  searchQuery = "",
  selectedStoreName = undefined,
  selectedConnectionId = undefined,
  activeCurrencySymbol = "$",
}) {
  const defaultFilters = useMemo(() => getDefaultOrderFilters(), []);
  const tableScrollRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [localSearch, setLocalSearch] = useState("");
  const [pageSize, setPageSize] = useState(20);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [syncingCalculations, setSyncingCalculations] = useState(false);
  const [sheetSyncing, setSheetSyncing] = useState(false);
  const [sheetInviting, setSheetInviting] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [sheetStatus, setSheetStatus] = useState({
    configured: false,
    spreadsheet_url: "",
    last_synced_at: null,
  });
  const [editingField, setEditingField] = useState(null);
  const [fieldDraft, setFieldDraft] = useState("");
  const [savingField, setSavingField] = useState(null);
  const [editingBuySourceOrder, setEditingBuySourceOrder] = useState(null);
  const [savingBuySourceId, setSavingBuySourceId] = useState("");
  const [editingTracking, setEditingTracking] = useState(null);
  const [trackingDraft, setTrackingDraft] = useState("");
  const [savingTracking, setSavingTracking] = useState(false);
  const [pushingTrackingId, setPushingTrackingId] = useState("");
  const [visibleColumnIds, setVisibleColumnIds] = useState(loadVisibleCalculationColumnIds);

  const [showFilters, setShowFilters] = useState(false);
  const [showOnlyActive, setShowOnlyActive] = useState(defaultFilters.showOnlyActive);
  const [statusFilter, setStatusFilter] = useState(defaultFilters.statusFilter);
  const [buyerFilter, setBuyerFilter] = useState(defaultFilters.buyerFilter);
  const [orderIdFilter, setOrderIdFilter] = useState(defaultFilters.orderIdFilter);
  const [storeFilter, setStoreFilter] = useState(defaultFilters.storeFilter);

  useEffect(() => {
    if (selectedStoreName) {
      setStoreFilter(selectedStoreName);
      setCurrentPage(1);
    } else if (selectedStoreName === null) {
      setStoreFilter("All Stores");
      setCurrentPage(1);
    }
  }, [selectedStoreName]);
  const [dateRangePreset, setDateRangePreset] = useState(defaultFilters.dateRangePreset);
  const [fromDate, setFromDate] = useState(defaultFilters.fromDate);
  const [toDate, setToDate] = useState(defaultFilters.toDate);
  const [sortBy, setSortBy] = useState(defaultFilters.sortBy);
  const [sortDirection, setSortDirection] = useState(defaultFilters.sortDirection);

  const applyDatePreset = (preset) => {
    setDateRangePreset(preset);
    const range = getDateRangeForPreset(preset);
    if (range) {
      setFromDate(range.from);
      setToDate(range.to);
    }
  };

  const handleFromDateChange = (value) => {
    setFromDate(value);
    setDateRangePreset("custom");
  };

  const handleToDateChange = (value) => {
    setToDate(value);
    setDateRangePreset("custom");
  };

  const loadSheetStatus = async () => {
    try {
      const res = await getOrdersGoogleSheetStatus();
      setSheetStatus({
        configured: Boolean(res.data?.configured),
        spreadsheet_url: res.data?.spreadsheet_url ?? "",
        last_synced_at: res.data?.last_synced_at ?? null,
      });
    } catch {
      setSheetStatus({ configured: false, spreadsheet_url: "", last_synced_at: null });
    }
  };

  useEffect(() => {
    loadSheetStatus();
  }, []);

  const loadOrders = async () => {
    setOrdersLoading(true);
    try {
      const params = {
        status: statusFilter,
        buyer: buyerFilter,
        hide_canceled: showOnlyActive ? 1 : 0,
        sort: sortDirection,
        limit: 100,
      };

      if (fromDate) {
        params.from_date = fromDate;
      }

      if (toDate) {
        params.to_date = toDate;
      }

      if (selectedConnectionId) {
        params.connection_id = selectedConnectionId;
      }

      const res = await getOrders(params);
      setOrders(res.data?.data ?? []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load orders."));
      setOrders([]);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [statusFilter, buyerFilter, fromDate, toDate, showOnlyActive, sortDirection, selectedConnectionId]);

  const handleSyncFromEbay = async () => {
    setSyncingCalculations(true);
    try {
      const payload = selectedConnectionId ? { connection_id: selectedConnectionId } : {};
      const res = await syncOrderCalculations(payload);
      toast.success(res.data?.message ?? "Calculations synced from eBay.");
      await loadOrders();
      await loadSheetStatus();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to sync calculations from eBay."));
    } finally {
      setSyncingCalculations(false);
    }
  };

  const handleOpenSheet = () => {
    if (!sheetStatus.spreadsheet_url) {
      toast.warn("Your Google Sheet is not ready yet. Click Sync to Sheet first.");
      return;
    }

    window.open(sheetStatus.spreadsheet_url, "_blank", "noopener,noreferrer");
  };

  const handleSyncToSheet = async () => {
    setSheetSyncing(true);
    try {
      const res = await syncOrdersGoogleSheet();
      toast.success(res.data?.message ?? "Orders synced to Google Sheets.");
      setSheetStatus((current) => ({
        ...current,
        configured: true,
        spreadsheet_url: res.data?.sheet?.spreadsheet_url ?? current.spreadsheet_url,
        last_synced_at: res.data?.sheet?.last_synced_at ?? current.last_synced_at,
      }));
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Google Sheets sync failed."));
    } finally {
      setSheetSyncing(false);
    }
  };

  const handleInviteMembers = async (emails, role) => {
    setSheetInviting(true);
    try {
      const res = await inviteOrdersGoogleSheetMembers({ emails, role });
      toast.success(res.data?.message ?? "Team members invited.");
      setInviteModalOpen(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not invite team members."));
    } finally {
      setSheetInviting(false);
    }
  };

  const handleStartFieldEdit = (row, field) => {
    setEditingField({ id: row.id, field });
    setFieldDraft(row[field] ? String(row[field]) : "");
  };

  const handleCancelFieldEdit = () => {
    setEditingField(null);
    setFieldDraft("");
  };

  const handleSaveField = async () => {
    if (!editingField) {
      return;
    }

    const { id, field } = editingField;
    const meta = editableFieldMeta[field];
    const parsed = Number.parseFloat(fieldDraft);

    if (fieldDraft.trim() !== "" && (!Number.isFinite(parsed) || parsed < 0)) {
      toast.warn(`Enter a valid ${meta.label.toLowerCase()} amount.`);
      return;
    }

    const isEmpty = fieldDraft.trim() === "";

    setSavingField({ id, field });
    try {
      if (field === "cost") {
        const cost = isEmpty ? null : Number(parsed.toFixed(2));
        const res = await updateOrderCost(id, { cost });
        const updatedOrder = res.data?.order ?? {};

        setOrders((current) =>
          current.map((order) =>
            String(order.id) === id
              ? { ...order, ...updatedOrder, buy_price: updatedOrder.buy_price ?? cost }
              : order,
          ),
        );
      } else {
        const amount = isEmpty ? 0 : Number(parsed.toFixed(2));
        const payload = field === "prep" ? { prep_cost: amount } : { shipping_cost: amount };
        const res = await updateOrderFulfillment(id, payload);
        const updatedOrder = res.data?.order ?? {};

        setOrders((current) =>
          current.map((order) =>
            String(order.id) === id
              ? {
                  ...order,
                  ...updatedOrder,
                  prep_cost: field === "prep" ? updatedOrder.prep_cost ?? amount : order.prep_cost,
                  shipping_cost: field === "shipping" ? updatedOrder.shipping_cost ?? amount : order.shipping_cost,
                }
              : order,
          ),
        );
      }

      toast.success(`${meta.label} updated.`);
      setEditingField(null);
      setFieldDraft("");
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to update ${meta.label.toLowerCase()}.`));
    } finally {
      setSavingField(null);
    }
  };

  const handleStartTrackingEdit = (row, side) => {
    setEditingTracking({ id: row.id, side, orderId: row.orderId });
    setTrackingDraft(side === "buy" ? (row.buyTrackingNumberRaw || "") : (row.sellTrackingNumberRaw || ""));
  };

  const handleCancelTrackingEdit = () => {
    setEditingTracking(null);
    setTrackingDraft("");
  };

  const handleSaveTracking = async () => {
    if (!editingTracking) {
      return;
    }

    const { id, side } = editingTracking;
    const trimmed = trackingDraft.trim();
    setSavingTracking(true);
    try {
      if (side === "buy") {
        const res = await updateOrderFulfillment(id, { buy_tracking_number: trimmed || null });
        const updatedOrder = res.data?.order ?? {};
        setOrders((current) =>
          current.map((order) =>
            String(order.id) === id
              ? {
                  ...order,
                  buy_tracking_number: updatedOrder.buy_tracking_number ?? (trimmed || null),
                  raw_data: {
                    ...(order.raw_data || {}),
                    buy_tracking_number: trimmed || null,
                  },
                }
              : order,
          ),
        );
        toast.success("Buy tracking ID updated.");
      } else {
        const res = await updateOrderTracking(id, { tracking_number: trimmed || null });
        const updatedOrder = res.data?.order ?? {};
        setOrders((current) =>
          current.map((order) =>
            String(order.id) === id
              ? {
                  ...order,
                  tracking_number: updatedOrder.tracking_number ?? (trimmed || null),
                  carrier: updatedOrder.carrier ?? order.carrier,
                }
              : order,
          ),
        );
        toast.success("Sell tracking ID updated.");
      }
      handleCancelTrackingEdit();
    } catch (err) {
      toast.error(getApiErrorMessage(err, `Failed to update ${side} tracking ID.`));
    } finally {
      setSavingTracking(false);
    }
  };

  const handlePushTrackingToEbay = async (row) => {
    const tracking = (row.sellTrackingNumberRaw || row.trackingNumberRaw || "").trim();
    let carrier = normalizeTrackingCarrier(row.sellCarrier || row.carrier || detectTrackingCarrier(tracking) || "");

    if (!tracking) {
      handleStartTrackingEdit(row, "sell");
      toast.info("Please enter a tracking number first.");
      return;
    }

    if (!carrier) {
      carrier = detectTrackingCarrier(tracking) || "";
    }

    if (!carrier) {
      handleStartTrackingEdit(row, "sell");
      toast.info("Please select or enter a carrier before pushing to eBay.");
      return;
    }

    setPushingTrackingId(row.id);
    try {
      await updateOrderTracking(row.id, { tracking_number: tracking, carrier });
      const res = await pushOrderTracking(row.id);
      toast.success(res.data?.message ?? "Tracking pushed to eBay.");
      await loadOrders();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not push tracking to eBay."));
    } finally {
      setPushingTrackingId("");
    }
  };

  const handleVisibleColumnsChange = (nextIds) => {
    setVisibleColumnIds(nextIds);
    saveVisibleCalculationColumnIds(nextIds);
  };

  const startEditBuySource = (row) => {
    setEditingBuySourceOrder(row);
  };

  const cancelEditBuySource = () => {
    setEditingBuySourceOrder(null);
  };

  const saveBuySource = async (payload) => {
    const row = editingBuySourceOrder;
    if (!row) {
      return;
    }

    setSavingBuySourceId(row.id);
    try {
      const res = await updateOrderSource(row.id, payload);
      const updatedOrder = res.data?.order ?? {};
      setOrders((current) =>
        current.map((order) => (String(order.id) === row.id ? { ...order, ...updatedOrder } : order)),
      );
      toast.success(res.data?.message ?? "Source link updated.");
      setEditingBuySourceOrder(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not update source link."));
    } finally {
      setSavingBuySourceId("");
    }
  };

  const calculationRows = useMemo(
    () => orders.map((order) => mapApiOrderToCalculationRow(order, activeCurrencySymbol)),
    [orders, activeCurrencySymbol],
  );

  const visibleColumns = useMemo(
    () => resolveVisibleCalculationColumns(visibleColumnIds),
    [visibleColumnIds],
  );

  const tableMinWidth = useMemo(
    () => getVisibleCalculationTableMinWidth(visibleColumnIds),
    [visibleColumnIds],
  );

  const storeOptions = useMemo(() => {
    const stores = new Set(
      calculationRows.map((row) => row.storeName).filter((name) => name && name !== "—"),
    );

    return ["All Stores", ...Array.from(stores).sort((left, right) => left.localeCompare(right))];
  }, [calculationRows]);

  const filteredRows = useMemo(() => {
    const query = (localSearch.trim() || searchQuery.trim()).toLowerCase();

    const nextRows = calculationRows.filter((row) => {
      if (statusFilter !== "All Statuses" && row.status !== statusFilter) {
        return false;
      }

      if (buyerFilter.trim() && !row.buyer.toLowerCase().includes(buyerFilter.trim().toLowerCase())) {
        return false;
      }

      if (orderIdFilter.trim() && !row.orderId.toLowerCase().includes(orderIdFilter.trim().toLowerCase())) {
        return false;
      }

      if (storeFilter !== "All Stores" && row.storeName !== storeFilter) {
        return false;
      }

      if (fromDate && row.date < fromDate) {
        return false;
      }

      if (toDate && row.date > toDate) {
        return false;
      }

      if (!query) {
        return true;
      }

      return [
        row.orderId,
        row.title,
        row.description,
        row.ebayStatus,
        row.status,
        row.buyer,
        row.storeName,
        row.sku,
        row.itemBuy,
        row.itemSell,
        row.aliexpressOrderId,
        row.address,
        row.date,
        row.buyTrackingNumberRaw,
        row.sellTrackingNumberRaw,
        row.trackingNumber,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query);
    });

    return nextRows.sort((left, right) => {
      let leftVal = left[sortBy];
      let rightVal = right[sortBy];

      if (sortBy === "total" || sortBy === "earn") {
        leftVal = left.earn;
        rightVal = right.earn;
      } else if (sortBy === "sellPrice") {
        leftVal = left.sellPrice;
        rightVal = right.sellPrice;
      } else if (sortBy === "afterTaxEbay") {
        leftVal = left.afterTaxEbay;
        rightVal = right.afterTaxEbay;
      } else if (sortBy === "orderDate") {
        leftVal = left.date;
        rightVal = right.date;
      } else if (sortBy === "name" || sortBy === "title") {
        leftVal = left.title;
        rightVal = right.title;
      } else if (
        sortBy === "trackingNumber" ||
        sortBy === "itemTracking" ||
        sortBy === "trackingBuy" ||
        sortBy === "trackingSell"
      ) {
        if (sortBy === "trackingBuy") {
          leftVal = left.buyTrackingNumberRaw || "";
          rightVal = right.buyTrackingNumberRaw || "";
        } else if (sortBy === "trackingSell") {
          leftVal = left.sellTrackingNumberRaw || "";
          rightVal = right.sellTrackingNumberRaw || "";
        } else {
          leftVal = left.sellTrackingNumberRaw || left.buyTrackingNumberRaw || left.trackingNumber || "";
          rightVal = right.sellTrackingNumberRaw || right.buyTrackingNumberRaw || right.trackingNumber || "";
        }
      }

      return compareGridValues(leftVal, rightVal, sortDirection);
    });
  }, [
    buyerFilter,
    calculationRows,
    fromDate,
    localSearch,
    orderIdFilter,
    searchQuery,
    sortBy,
    sortDirection,
    statusFilter,
    storeFilter,
    toDate,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const visibleRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const paginationItems = buildPaginationItems(currentPage, totalPages);
  const totals = useMemo(() => summarizeCalculations(filteredRows), [filteredRows]);
  const pageTotals = useMemo(() => summarizeCalculations(visibleRows), [visibleRows]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filteredRows.length, pageSize, searchQuery, localSearch]);

  const activeFilterChips = [
    dateRangePreset !== DEFAULT_DATE_PRESET && dateRangePreset !== "custom"
      ? {
          key: "date-preset",
          label: ORDER_DATE_PRESETS.find((preset) => preset.id === dateRangePreset)?.label ?? "Date range",
          onRemove: () => applyDatePreset(DEFAULT_DATE_PRESET),
        }
      : null,
    dateRangePreset === "custom" && (fromDate || toDate)
      ? {
          key: "date-custom",
          label: fromDate && toDate ? `${fromDate} – ${toDate}` : fromDate || toDate,
          onRemove: () => applyDatePreset(DEFAULT_DATE_PRESET),
        }
      : null,
    sortBy !== defaultFilters.sortBy || sortDirection !== defaultFilters.sortDirection
      ? {
          key: "sort",
          label: `${ORDER_SORT_OPTIONS.find((option) => option.id === sortBy)?.label ?? "Sort"} · ${sortDirection === "desc" ? "Desc" : "Asc"}`,
          onRemove: () => {
            setSortBy(defaultFilters.sortBy);
            setSortDirection(defaultFilters.sortDirection);
          },
        }
      : null,
    showOnlyActive
      ? null
      : {
          key: "active",
          label: "Including canceled",
          onRemove: () => setShowOnlyActive(true),
        },
    statusFilter !== "All Statuses"
      ? {
          key: "status",
          label: statusFilter,
          onRemove: () => setStatusFilter("All Statuses"),
        }
      : null,
    buyerFilter.trim()
      ? {
          key: "buyer",
          label: buyerFilter.trim(),
          onRemove: () => setBuyerFilter(""),
        }
      : null,
    orderIdFilter.trim()
      ? {
          key: "order-id",
          label: `Order ${orderIdFilter.trim()}`,
          onRemove: () => setOrderIdFilter(""),
        }
      : null,
  ].filter(Boolean);

  const clearCalculationFilters = () => {
    setShowOnlyActive(defaultFilters.showOnlyActive);
    setStatusFilter(defaultFilters.statusFilter);
    setBuyerFilter(defaultFilters.buyerFilter);
    setOrderIdFilter(defaultFilters.orderIdFilter);
    setStoreFilter(defaultFilters.storeFilter);
    setSortBy(defaultFilters.sortBy);
    setSortDirection(defaultFilters.sortDirection);
    applyDatePreset(defaultFilters.dateRangePreset);
  };

  const hasCalculationFilters =
    dateRangePreset !== DEFAULT_DATE_PRESET ||
    sortBy !== defaultFilters.sortBy ||
    sortDirection !== defaultFilters.sortDirection ||
    !showOnlyActive ||
    statusFilter !== defaultFilters.statusFilter ||
    buyerFilter.trim() !== "" ||
    orderIdFilter.trim() !== "";

  const scrollTable = (direction) => {
    const element = tableScrollRef.current;

    if (!element) {
      return;
    }

    if (direction === "start") {
      element.scrollTo({ left: 0, behavior: "smooth" });
    } else if (direction === "end") {
      element.scrollTo({ left: element.scrollWidth, behavior: "smooth" });
    } else if (direction === "left" || direction === -1) {
      element.scrollBy({ left: -360, behavior: "smooth" });
    } else {
      element.scrollBy({ left: 360, behavior: "smooth" });
    }
  };

  const formatSummaryValue = (key) => {
    if (key === "roi") {
      return formatCalculationRoi(totals.roi);
    }

    return formatCalculationAmount(totals[key], activeCurrencySymbol);
  };

  const getCalculationCellClassName = (columnId) => {
    switch (columnId) {
      case "orderId":
        return "calculations-table__order-id";
      case "date":
        return "orders-table__date";
      case "ebayStatus":
        return "orders-table__status-cell";
      case "address":
        return "calculations-table__address";
      case "cost":
        return "calculations-table__money calculations-table__money--cost";
      case "profit":
        return "calculations-table__money calculations-table__money--profit";
      case "roi":
        return "calculations-table__money calculations-table__money--roi";
      case "aliexpressOrderId":
        return "calculations-table__mono";
      case "sellPrice":
      case "qty":
      case "tax":
      case "afterTaxEbay":
      case "prep":
      case "shipping":
      case "earn":
        return "calculations-table__money";
      default:
        return "";
    }
  };

  const renderTotalsCellValue = (columnId) => {
    switch (columnId) {
      case "qty":
        return pageTotals.qty;
      case "sellPrice":
      case "cost":
      case "tax":
      case "afterTaxEbay":
      case "prep":
      case "shipping":
      case "earn":
      case "profit":
        return formatCalculationAmount(pageTotals[columnId], activeCurrencySymbol);
      case "roi":
        return formatCalculationRoi(pageTotals.roi);
      default:
        return null;
    }
  };

  const renderCalculationCell = (row, columnId, StatusIcon) => {
    switch (columnId) {
      case "itemId":
        return (
          <div className="orders-paired-values">
            <div>
              <span className="orders-paired-values__type orders-paired-values__type--buy">BUY</span>
              <span className="orders-paired-values__platform">{platformLabel(row.sourcePlatform)}</span>
              <div className="products-source-cell">
                {row.hasSource ? (
                  <ProductItemIdCell itemId={row.itemBuy} url={row.itemBuyUrl} />
                ) : (
                  <span className="products-source-btn__placeholder">Add source</span>
                )}
                <button
                  type="button"
                  className="products-source-cell__edit"
                  onClick={() => startEditBuySource(row)}
                  title="Edit source link"
                  aria-label="Edit source link"
                >
                  <LuPencil />
                </button>
              </div>
              {row.sourceVariationText ? (
                <span className="orders-source-cell__variation">{row.sourceVariationText}</span>
              ) : null}
            </div>
            <div>
              <span className="orders-paired-values__type orders-paired-values__type--sell">SELL</span>
              <span className="orders-paired-values__platform">eBay</span>
              <ProductItemIdCell itemId={row.itemSell} sku={row.sku} url={row.itemSellUrl} />
            </div>
          </div>
        );
      case "itemTracking":
        return (
          <div className="orders-paired-values calculations-paired-tracking">
            <div>
              <span className="orders-paired-values__type orders-paired-values__type--buy">BUY</span>
              <span className="orders-paired-values__platform">{platformLabel(row.sourcePlatform)}</span>
              <div className="calculations-tracking-val">
                {row.buyTrackingNumberRaw ? (
                  row.buyTrackingUrl ? (
                    <a
                      href={row.buyTrackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="products-item-id-link calculations-table__mono"
                      title="Open buy shipment tracking"
                    >
                      <strong>{row.buyTrackingNumberRaw}</strong>
                    </a>
                  ) : (
                    <strong className="calculations-table__mono">{row.buyTrackingNumberRaw}</strong>
                  )
                ) : (
                  <span className="products-source-btn__placeholder">Add tracking</span>
                )}
                <button
                  type="button"
                  className="products-source-cell__edit"
                  onClick={() => handleStartTrackingEdit(row, "buy")}
                  title="Edit Buy tracking ID"
                  aria-label="Edit Buy tracking ID"
                >
                  <LuPencil />
                </button>
              </div>
            </div>
            <div>
              <span className="orders-paired-values__type orders-paired-values__type--sell">SELL</span>
              <span className="orders-paired-values__platform">eBay</span>
              <div className="calculations-tracking-val">
                {row.sellTrackingNumberRaw ? (
                  row.sellTrackingUrl ? (
                    <a
                      href={row.sellTrackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="products-item-id-link calculations-table__mono"
                      title="Open sell shipment tracking"
                    >
                      <strong>{row.sellTrackingNumberRaw}</strong>
                    </a>
                  ) : (
                    <strong className="calculations-table__mono">{row.sellTrackingNumberRaw}</strong>
                  )
                ) : (
                  <span className="products-source-btn__placeholder">Add tracking</span>
                )}
                {row.sellCarrier ? (
                  <span className="orders-table__carrier">{row.sellCarrier}</span>
                ) : null}
                <button
                  type="button"
                  className="products-source-cell__edit"
                  onClick={() => handleStartTrackingEdit(row, "sell")}
                  title="Edit Sell tracking ID"
                  aria-label="Edit Sell tracking ID"
                >
                  <LuPencil />
                </button>
                <button
                  type="button"
                  className="orders-tracking-display__push"
                  style={{ fontSize: 10, padding: "2px 6px" }}
                  onClick={(event) => {
                    event.stopPropagation();
                    handlePushTrackingToEbay(row);
                  }}
                  disabled={pushingTrackingId === row.id}
                  title={row.sellTrackingNumberRaw ? "Push tracking to eBay" : "Add tracking number and push to eBay"}
                >
                  {pushingTrackingId === row.id ? <LuLoader className="orders-tracking-panel__spin" /> : <LuUpload />}
                  <span>Push to eBay</span>
                </button>
              </div>
            </div>
          </div>
        );
      case "trackingBuy":
        return (
          <div className="calculations-tracking-val">
            {row.buyTrackingNumberRaw ? (
              row.buyTrackingUrl ? (
                <a
                  href={row.buyTrackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="products-item-id-link calculations-table__mono"
                  title="Open buy shipment tracking"
                >
                  <strong>{row.buyTrackingNumberRaw}</strong>
                </a>
              ) : (
                <strong className="calculations-table__mono">{row.buyTrackingNumberRaw}</strong>
              )
            ) : (
              <span className="products-source-btn__placeholder">Add tracking</span>
            )}
            <button
              type="button"
              className="products-source-cell__edit"
              onClick={() => handleStartTrackingEdit(row, "buy")}
              title="Edit Buy tracking ID"
              aria-label="Edit Buy tracking ID"
            >
              <LuPencil />
            </button>
          </div>
        );
      case "trackingSell":
        return (
          <div className="calculations-tracking-val">
            {row.sellTrackingNumberRaw ? (
              row.sellTrackingUrl ? (
                <a
                  href={row.sellTrackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="products-item-id-link calculations-table__mono"
                  title="Open sell shipment tracking"
                >
                  <strong>{row.sellTrackingNumberRaw}</strong>
                </a>
              ) : (
                <strong className="calculations-table__mono">{row.sellTrackingNumberRaw}</strong>
              )
            ) : (
              <span className="products-source-btn__placeholder">Add tracking</span>
            )}
            {row.sellCarrier ? (
              <span className="orders-table__carrier">{row.sellCarrier}</span>
            ) : null}
            <button
              type="button"
              className="products-source-cell__edit"
              onClick={() => handleStartTrackingEdit(row, "sell")}
              title="Edit Sell tracking ID"
              aria-label="Edit Sell tracking ID"
            >
              <LuPencil />
            </button>
            <button
              type="button"
              className="orders-tracking-display__push"
              style={{ fontSize: 10, padding: "2px 6px" }}
              onClick={(event) => {
                event.stopPropagation();
                handlePushTrackingToEbay(row);
              }}
              disabled={pushingTrackingId === row.id}
              title={row.sellTrackingNumberRaw ? "Push tracking to eBay" : "Add tracking number and push to eBay"}
            >
              {pushingTrackingId === row.id ? <LuLoader className="orders-tracking-panel__spin" /> : <LuUpload />}
              <span>Push to eBay</span>
            </button>
          </div>
        );
      case "name":
        return (
          <div className="orders-product calculations-product">
            {row.image ? (
              <div className="orders-product__thumb">
                <img
                  src={row.image}
                  alt={row.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const parent = e.currentTarget.parentElement;
                    if (parent) {
                      parent.classList.add("orders-product__thumb--empty");
                    }
                    e.currentTarget.style.display = "none";
                  }}
                />
              </div>
            ) : (
              <div className="orders-product__thumb orders-product__thumb--empty">
                <LuStore />
              </div>
            )}
            <div className="orders-product__copy calculations-product__copy">
              <h3>{row.title}</h3>
              <p className="calculations-product__description">{row.description}</p>
            </div>
          </div>
        );
      case "orderId":
        return (
          <span className="calculations-order-id">
            <span className="calculations-order-id__text">{row.orderId}</span>
            <CopyIdButton value={row.orderId} />
          </span>
        );
      case "date":
        return formatDisplayDate(row.date);
      case "ebayStatus":
        return (
          <span
            className={`orders-status-badge orders-status-badge--${row.ebayStatusClass} calculations-status-badge`}
          >
            <span className="orders-status-badge__left">
              <StatusIcon />
              <span>{row.ebayStatus}</span>
            </span>
          </span>
        );
      case "cost":
      case "prep":
      case "shipping": {
        const titles = { cost: "Edit cost", prep: "Edit prep cost", shipping: "Edit shipping cost" };
        return (
          <button
            type="button"
            className="products-tracking-btn"
            onClick={() => handleStartFieldEdit(row, columnId)}
            title={titles[columnId]}
          >
            <span>{formatCalculationAmount(row[columnId], row.currency || activeCurrencySymbol)}</span>
            <LuPencil className="products-tracking-btn__icon" />
          </button>
        );
      }
      case "sellPrice":
      case "tax":
      case "afterTaxEbay":
      case "earn":
      case "profit":
        return formatCalculationAmount(row[columnId], row.currency || activeCurrencySymbol);
      case "roi":
        return formatCalculationRoi(row.roi);
      default:
        return row[columnId] ?? "—";
    }
  };

  const handleSort = (columnId) => {
    if (sortBy === columnId) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(columnId);
      const isDescDefault = ["date", "earn", "cost", "profit", "roi", "tax", "fee", "shipping", "sellPrice"].some((k) =>
        columnId.toLowerCase().includes(k)
      );
      setSortDirection(isDescDefault ? "desc" : "asc");
    }
  };

  return (
    <section className="calculations-page-content">
      <section className="calculations-summary card-wrapper">
        <div className="calculations-summary__stats">
          {summaryCards.map((item) => {
            const Icon = item.icon;

            return (
              <article className="calculations-stat" key={item.key}>
                <span className={`calculations-stat__icon calculations-stat__icon--${item.tone}`}>
                  <Icon />
                </span>

                <div className="calculations-stat__copy">
                  <div className="calculations-stat__label">
                    <span>{item.label}</span>
                  </div>
                  <div className="calculations-stat__value">{formatSummaryValue(item.key)}</div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <div className="orders-toolbar orders-toolbar--primary">
        <div className="orders-toolbar__left">
          <button
            type="button"
            className={`orders-filter-toggle ${showFilters ? "orders-filter-toggle--active" : ""}`}
            aria-expanded={showFilters}
            onClick={() => setShowFilters((current) => !current)}
          >
            <LuSlidersHorizontal />
            <span>Add Filter</span>
          </button>

          {activeFilterChips.length ? (
            <div className="orders-filter-chips">
              {activeFilterChips.map((chip) => (
                <button type="button" className="orders-filter-chip" key={chip.key} onClick={chip.onRemove}>
                  <span>x</span>
                  <span>{chip.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="orders-toolbar__actions orders-toolbar__actions--search">
          <label className="calculations-search">
            <LuSearch />
            <input
              type="search"
              value={localSearch}
              onChange={(event) => setLocalSearch(event.target.value)}
              placeholder="Search order ID, product, buyer, tracking…"
              aria-label="Search calculations"
            />
            {localSearch ? (
              <button type="button" className="calculations-search__clear" onClick={() => setLocalSearch("")} aria-label="Clear search">
                <LuX />
              </button>
            ) : null}
          </label>
          <button
            type="button"
            className="dashboard-secondary-btn dashboard-secondary-btn--orders"
            onClick={handleSyncFromEbay}
            disabled={syncingCalculations || ordersLoading}
          >
            {syncingCalculations ? <LuLoader className="spin-icon" /> : <LuRefreshCcw />}
            <span>{syncingCalculations ? "Syncing from eBay…" : "Sync from eBay"}</span>
          </button>
          <button type="button" className="orders-icon-btn" onClick={loadOrders} aria-label="Refresh calculations grid">
            <LuRefreshCcw className={ordersLoading ? "spin-icon" : ""} />
          </button>
          <CalculationColumnManager visibleColumnIds={visibleColumnIds} onChange={handleVisibleColumnsChange} />
        </div>
      </div>

      <div className="orders-quick-filters">
        <div className="orders-quick-filters__group">
          <span className="orders-quick-filters__label">Date</span>
          <div className="orders-quick-filters__pills">
            {ORDER_DATE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`orders-quick-filters__pill ${dateRangePreset === preset.id ? "orders-quick-filters__pill--active" : ""}`}
                aria-pressed={dateRangePreset === preset.id}
                onClick={() => applyDatePreset(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="orders-quick-filters__group">
          <span className="orders-quick-filters__label">Sort</span>
          <div className="orders-quick-filters__controls">
            <select
              className="orders-quick-filters__select"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              aria-label="Sort orders by"
            >
              {ORDER_SORT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={`orders-quick-filters__pill ${sortDirection === "desc" ? "orders-quick-filters__pill--active" : ""}`}
              aria-pressed={sortDirection === "desc"}
              onClick={() => setSortDirection("desc")}
            >
              Desc
            </button>
            <button
              type="button"
              className={`orders-quick-filters__pill ${sortDirection === "asc" ? "orders-quick-filters__pill--active" : ""}`}
              aria-pressed={sortDirection === "asc"}
              onClick={() => setSortDirection("asc")}
            >
              Asc
            </button>
          </div>
        </div>
      </div>

      {showFilters ? (
        <PageFilterPanel layout="orders" onClear={hasCalculationFilters ? clearCalculationFilters : undefined}>
          <FilterSelect label="Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="All Statuses">All Statuses</option>
            {orderStatusOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </FilterSelect>

          <FilterSelect label="Store" value={storeFilter} onChange={(event) => setStoreFilter(event.target.value)}>
            {storeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </FilterSelect>

          <FilterSelect label="Sort by" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            {ORDER_SORT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </FilterSelect>

          <FilterSelect
            label="Sort direction"
            value={sortDirection}
            onChange={(event) => setSortDirection(event.target.value)}
          >
            <option value="desc">Descending (newest / highest first)</option>
            <option value="asc">Ascending (oldest / lowest first)</option>
          </FilterSelect>

          <FilterInput
            label="Buyer username"
            value={buyerFilter}
            onChange={(event) => setBuyerFilter(event.target.value)}
            placeholder="Search buyer"
          />

          <FilterInput
            label="Order ID"
            value={orderIdFilter}
            onChange={(event) => setOrderIdFilter(event.target.value)}
            placeholder="eBay order ID"
          />

          <FilterInput
            label="From date"
            type="date"
            value={fromDate}
            onChange={(event) => handleFromDateChange(event.target.value)}
          />

          <FilterInput
            label="To date"
            type="date"
            value={toDate}
            onChange={(event) => handleToDateChange(event.target.value)}
          />

          <FilterCheckbox
            label="Hide canceled orders"
            checked={showOnlyActive}
            onChange={(event) => setShowOnlyActive(event.target.checked)}
          />
        </PageFilterPanel>
      ) : null}

      <section className="calculations-sheet-panel" aria-label="Google Sheets export">
        <div className="calculations-sheet-panel__heading">
          <span className="calculations-sheet-panel__icon"><LuFileSpreadsheet aria-hidden="true" /></span>
          <div className="calculations-sheet-panel__copy">
            <strong>Google Sheets</strong>
            {!sheetStatus.configured ? (
              <span className="calculations-sheet-panel__status" role="status">
                <span className="calculations-sheet-panel__status-dot" aria-hidden="true" />
                Export is not configured on the server yet.
              </span>
            ) : (
              <span className="calculations-sheet-panel__status calculations-sheet-panel__status--ready">
                <span className="calculations-sheet-panel__status-dot" aria-hidden="true" />
                {sheetStatus.last_synced_at
                  ? `Last synced: ${formatDisplayDate(sheetStatus.last_synced_at.slice(0, 10))}`
                  : "Export configured"}
              </span>
            )}
          </div>
        </div>
        <div className="calculations-sheet-panel__actions">
          <button
            type="button"
            className="calculations-sheet-panel__button"
            onClick={handleOpenSheet}
            disabled={!sheetStatus.spreadsheet_url}
          >
            <LuFileSpreadsheet />
            <span>Open Sheet</span>
          </button>
          <button
            type="button"
            className="calculations-sheet-panel__button"
            onClick={() => setInviteModalOpen(true)}
            disabled={!sheetStatus.spreadsheet_url || sheetInviting}
          >
            <LuUserPlus />
            <span>Invite Members</span>
          </button>
          <button
            type="button"
            className="calculations-sheet-panel__button"
            onClick={handleSyncToSheet}
            disabled={sheetSyncing || !sheetStatus.configured}
          >
            <LuRefreshCcw />
            <span>{sheetSyncing ? "Syncing sheet…" : "Sync to Sheet"}</span>
          </button>
        </div>
        {sheetStatus.configured && sheetStatus.last_synced_at ? (
          <p className="calculations-sheet-panel__note">Sheets are view-only and public by default.</p>
        ) : null}
      </section>

      <InviteSheetMembersModal
        open={inviteModalOpen}
        saving={sheetInviting}
        onClose={() => {
          if (!sheetInviting) {
            setInviteModalOpen(false);
          }
        }}
        onInvite={handleInviteMembers}
      />

      <QuickEditModal
        open={Boolean(editingField)}
        title={editingField ? editableFieldMeta[editingField.field].title : ""}
        description={editingField ? editableFieldMeta[editingField.field].description : ""}
        label={editingField ? editableFieldMeta[editingField.field].label : ""}
        type="number"
        min="0"
        step="0.01"
        value={fieldDraft}
        onChange={setFieldDraft}
        onSave={handleSaveField}
        onClose={handleCancelFieldEdit}
        saving={Boolean(
          savingField && editingField && savingField.id === editingField.id && savingField.field === editingField.field,
        )}
        placeholder="0.00"
      />

      <QuickEditModal
        open={Boolean(editingTracking)}
        title={
          editingTracking?.side === "buy"
            ? "Edit Buy Tracking ID (Supplier / AliExpress)"
            : "Edit Sell Tracking ID (eBay Customer Tracking)"
        }
        description={
          editingTracking?.side === "buy"
            ? "The tracking number provided by the supplier (AliExpress, etc.) when the order was purchased."
            : "The shipment tracking number for the customer on eBay."
        }
        label={editingTracking?.side === "buy" ? "Buy Tracking ID" : "Sell Tracking ID"}
        value={trackingDraft}
        onChange={setTrackingDraft}
        onSave={handleSaveTracking}
        onClose={handleCancelTrackingEdit}
        saving={savingTracking}
        placeholder="Enter tracking number"
      />

      <OrderSourceModal
        open={Boolean(editingBuySourceOrder)}
        order={editingBuySourceOrder}
        saving={Boolean(editingBuySourceOrder) && savingBuySourceId === editingBuySourceOrder.id}
        onClose={cancelEditBuySource}
        onSave={saveBuySource}
      />

      <section className="calculations-table-panel card-wrapper">
        <div className="calculations-table-toolbar">
          <strong>{filteredRows.length} orders</strong>

          <div className="calculations-table-toolbar__actions">
            <button type="button" className="orders-icon-btn" onClick={() => scrollTable("left")} aria-label="Scroll grid left" title="Scroll left">
              <LuChevronLeft />
            </button>
            <button type="button" className="orders-icon-btn" onClick={() => scrollTable("right")} aria-label="Scroll grid right" title="Scroll right">
              <LuChevronRight />
            </button>
          </div>
        </div>

        <div className="orders-table-shell">
          <div className="orders-table-scroll calculations-table-scroll" ref={tableScrollRef}>
            <table className="orders-table calculations-table" style={{ minWidth: tableMinWidth }}>
              <colgroup>
                {visibleColumns.map((column) => (
                  <col key={column.id} style={{ width: column.minWidth, minWidth: column.minWidth }} />
                ))}
              </colgroup>
              <thead>
                <tr className="calculations-table__totals-row">
                  {visibleColumns.map((column, index) => (
                    <td key={column.id} className={getCalculationCellClassName(column.id)}>
                      {index === 0 ? "Totals (page)" : renderTotalsCellValue(column.id)}
                    </td>
                  ))}
                </tr>
                <tr>
                  {visibleColumns.map((column) => (
                    <th
                      key={column.id}
                      style={{ minWidth: column.minWidth, width: column.minWidth, cursor: "pointer" }}
                      onClick={() => handleSort(column.id)}
                    >
                      <GridSortHeader
                        columnId={column.id}
                        label={column.label}
                        sortBy={sortBy}
                        sortDirection={sortDirection}
                        onSort={handleSort}
                      />
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {ordersLoading ? (
                  <tr>
                    <td className="orders-table__empty" colSpan={visibleColumns.length}>
                      <LuRefreshCcw className="spin-icon" />
                      <span>Loading orders…</span>
                    </td>
                  </tr>
                ) : visibleRows.length ? (
                  visibleRows.map((row) => {
                    const StatusIcon = ebayStatusIcons[row.ebayStatusClass] ?? LuClock3;

                    return (
                      <tr className="orders-table__row" key={row.id}>
                        {visibleColumns.map((column) => (
                          <td
                            key={column.id}
                            className={getCalculationCellClassName(column.id)}
                            style={{ minWidth: column.minWidth, width: column.minWidth }}
                          >
                            {renderCalculationCell(row, column.id, StatusIcon)}
                          </td>
                        ))}
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td className="orders-table__empty" colSpan={visibleColumns.length}>
                      No calculation rows match your search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="orders-table-footer calculations-table-footer">
            <div className="orders-pagination">
              <button
                type="button"
                className="orders-pagination__arrow"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              >
                <LuChevronLeft />
              </button>

              {paginationItems.map((page, index) =>
                page === "..." ? (
                  <span className="products-pagination__ellipsis" key={`ellipsis-${index}`}>
                    ...
                  </span>
                ) : (
                  <button
                    type="button"
                    className={
                      page === currentPage
                        ? "orders-pagination__page orders-pagination__page--active"
                        : "orders-pagination__page"
                    }
                    key={page}
                    onClick={() => setCurrentPage(page)}
                  >
                    {page}
                  </button>
                ),
              )}

              <button
                type="button"
                className="orders-pagination__arrow"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
              >
                <LuChevronRight />
              </button>
            </div>

            <div className="orders-table-footer__meta">
              <label>
                <span>Show</span>
                <select
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setCurrentPage(1);
                  }}
                >
                  <option value={20}>20</option>
                  <option value={40}>40</option>
                  <option value={60}>60</option>
                  <option value={120}>120</option>
                  <option value={240}>240</option>
                </select>
              </label>
              <span>
                Orders {filteredRows.length ? (currentPage - 1) * pageSize + 1 : 0}–
                {Math.min(currentPage * pageSize, filteredRows.length)} out of {filteredRows.length}
              </span>
            </div>
          </div>
        </div>
      </section>

    </section>
  );
}

export default CalculationsContent;
