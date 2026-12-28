import axiosInstance from './AxiosInstance';

export const ORDERS_NEW_COUNT_EVENT = 'autods_orders_new_count_updated';
export const ORDERS_NEW_COUNT_STORAGE_KEY = 'autods_orders_new_count';

export function dispatchNewOrdersCount(count) {
    const safeCount = Math.max(0, Number.isFinite(Number(count)) ? Math.floor(Number(count)) : 0);
    try {
        window.dispatchEvent(
            new CustomEvent(ORDERS_NEW_COUNT_EVENT, {
                detail: { new_orders_count: safeCount },
            }),
        );
        localStorage.setItem(ORDERS_NEW_COUNT_STORAGE_KEY, String(safeCount));
    } catch {
        // Ignore storage restrictions in private browsing
    }
    return safeCount;
}

export const getOrders = (params = {}) =>
    axiosInstance.get('/orders', { params });

export async function getAllOrders(params = {}, maxPages = 20) {
    const perPage = Math.min(500, Math.max(50, Number(params.limit) || 500));
    const firstRes = await getOrders({ ...params, page: 1, limit: perPage });
    const firstData = Array.isArray(firstRes.data?.data) ? firstRes.data.data : [];
    const lastPage = Math.min(
        Math.max(1, Number(firstRes.data?.last_page ?? 1)),
        maxPages,
    );

    if (lastPage <= 1) {
        return {
            ...firstRes,
            data: {
                ...(firstRes.data ?? {}),
                data: firstData,
            },
        };
    }

    const pageNumbers = [];
    for (let p = 2; p <= lastPage; p += 1) {
        pageNumbers.push(p);
    }

    const remainingResponses = await Promise.all(
        pageNumbers.map((page) => getOrders({ ...params, page, limit: perPage })),
    );
    const mergedData = [...firstData];
    for (const res of remainingResponses) {
        if (Array.isArray(res.data?.data)) {
            mergedData.push(...res.data.data);
        }
    }

    return {
        ...firstRes,
        data: {
            ...(firstRes.data ?? {}),
            data: mergedData,
        },
    };
}

export const getNewOrdersCount = () =>
    axiosInstance.get('/orders/new-count');

export const markOrdersSeen = () =>
    axiosInstance.post('/orders/mark-seen');

export const syncOrders = () =>
    axiosInstance.post('/orders/sync');

export const syncOrderCalculations = (payload = {}) =>
    axiosInstance.post('/orders/sync-calculations', payload);

export const syncAliExpressOrders = () =>
    axiosInstance.post('/orders/sync-aliexpress');

export const syncSingleAliExpressOrder = (id) =>
    axiosInstance.post(`/orders/${id}/sync-aliexpress`);

export const updateOrderStatus = (id, status) =>
    axiosInstance.patch(`/orders/${id}/status`, { status });

export const updateOrderSource = (id, payload) =>
    axiosInstance.patch(`/orders/${id}/source`, payload);

export const updateOrderCost = (id, payload) =>
    axiosInstance.patch(`/orders/${id}/cost`, payload);

export const updateOrderFulfillment = (id, payload) =>
    axiosInstance.patch(`/orders/${id}/fulfillment`, payload);

export const updateOrderProcessingStatus = (id, processing_status) =>
    axiosInstance.patch(`/orders/${id}/processing-status`, { processing_status });

export const getOrderCheckoutQuote = (id, params = {}) =>
    axiosInstance.get(`/orders/${id}/checkout-quote`, { params });

export const acceptRecommendedAddress = (id, payload = {}) =>
    axiosInstance.post(`/orders/${id}/accept-recommended-address`, payload);

export const placeAliExpressOrder = (id, payload = {}) =>
    axiosInstance.post(`/orders/${id}/place-aliexpress-order`, payload);

export const updateOrderShippingAddress = (id, payload) =>
    axiosInstance.put(`/orders/${id}/shipping-address`, payload);

export const updateOrderTracking = (id, payload) =>
    axiosInstance.patch(`/orders/${id}/tracking`, payload);

export const pushOrderTracking = (id) =>
    axiosInstance.post(`/orders/${id}/push-tracking`);

export const refundOrder = (id, payload) =>
    axiosInstance.post(`/orders/${id}/refund`, payload);

export const cancelOrder = (id, payload = {}) =>
    axiosInstance.post(`/orders/${id}/cancel`, payload);

export const archiveOrder = (id, archived) =>
    axiosInstance.patch(`/orders/${id}/archive`, { archived });

export const getOrdersGoogleSheetStatus = () =>
    axiosInstance.get('/orders/google-sheet');

export const syncOrdersGoogleSheet = () =>
    axiosInstance.post('/orders/google-sheet/sync');

export const inviteOrdersGoogleSheetMembers = (payload) =>
    axiosInstance.post('/orders/google-sheet/invite', payload);
