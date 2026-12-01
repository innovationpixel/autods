import axiosInstance from './AxiosInstance';

export const getAdminDashboard = (params = {}) =>
    axiosInstance.get('/admin/dashboard', { params });

export const syncAdminStripeInvoices = (data = {}) =>
    axiosInstance.post('/admin/stripe/sync-invoices', data);

export const getAdminUsers = (params = {}) =>
    axiosInstance.get('/admin/users', { params });

export const getAdminUser = (id) =>
    axiosInstance.get(`/admin/users/${id}`);

export const createAdminUser = (data) =>
    axiosInstance.post('/admin/users', data);

export const updateAdminUser = (id, data) =>
    axiosInstance.put(`/admin/users/${id}`, data);

export const updateAdminUserPlanDetails = (id, data) =>
    axiosInstance.put(`/admin/users/${id}/plan-details`, data);

export const sendAdminUserExpiredInvoice = (id, data = {}) =>
    axiosInstance.post(`/admin/users/${id}/send-invoice`, data);

export const deleteAdminUser = (id) =>
    axiosInstance.delete(`/admin/users/${id}`);

export const getAdminListings = (params = {}) =>
    axiosInstance.get('/admin/listings', { params });

export const getAdminOrders = (params = {}) =>
    axiosInstance.get('/admin/orders', { params });

export const getAdminWalletDeposits = (params = {}) =>
    axiosInstance.get('/admin/wallet-deposits', { params });

export const getAdminWalletDepositScreenshot = (id) =>
    axiosInstance.get(`/admin/wallet-deposits/${id}/screenshot`, { responseType: 'blob' });

export const approveAdminWalletDeposit = (id) =>
    axiosInstance.post(`/admin/wallet-deposits/${id}/approve`);

export const rejectAdminWalletDeposit = (id, reason) =>
    axiosInstance.post(`/admin/wallet-deposits/${id}/reject`, { reason });

export const getAdminAliExpressStatus = () =>
    axiosInstance.get('/admin/aliexpress/status');

export const getAdminAliExpressAuthUrl = (returnPath = '/admin/settings') =>
    axiosInstance.get('/admin/aliexpress/auth-url', {
        params: {
            return_origin: window.location.origin,
            return_path: returnPath,
        },
    });

export const disconnectAdminAliExpress = () =>
    axiosInstance.delete('/admin/aliexpress/disconnect');

export const getAdminGoogleStatus = () =>
    axiosInstance.get('/admin/google/status');

export const getAdminGoogleAuthUrl = (returnPath = '/admin/settings') =>
    axiosInstance.get('/admin/google/auth-url', {
        params: {
            return_origin: window.location.origin,
            return_path: returnPath,
        },
    });

export const disconnectAdminGoogle = () =>
    axiosInstance.delete('/admin/google/disconnect');

export const getAdminSupportTickets = (params = {}) =>
    axiosInstance.get('/admin/support-tickets', { params });

export const getAdminSupportTicket = (id) =>
    axiosInstance.get(`/admin/support-tickets/${id}`);

export const replyAdminSupportTicket = (id, message) =>
    axiosInstance.post(`/admin/support-tickets/${id}/reply`, { message });

export const updateAdminSupportTicketStatus = (id, payload) =>
    axiosInstance.patch(`/admin/support-tickets/${id}/status`, typeof payload === 'string' ? { status: payload } : payload);

export const getAdminOpenAiStatus = () =>
    axiosInstance.get('/admin/openai/status');

export const updateAdminOpenAiSettings = (data) =>
    axiosInstance.post('/admin/openai/update', data);

export const testAdminOpenAiConnection = (data = {}) =>
    axiosInstance.post('/admin/openai/test', data);


export const getAdminAddonSettings = () =>
    axiosInstance.get('/admin/addons/status');

export const updateAdminAddonSettings = (data) =>
    axiosInstance.post('/admin/addons/update', data);

export const getAdminLegalDocuments = () =>
    axiosInstance.get('/admin/legal');

export const updateAdminLegalDocuments = (data) =>
    axiosInstance.put('/admin/legal', data);

export const resetAdminLegalDocuments = (type = 'all') =>
    axiosInstance.post('/admin/legal/reset', { type });
