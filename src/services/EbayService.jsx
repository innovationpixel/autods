import axiosInstance from './AxiosInstance';

// eBay connection status — returns { connected, connections: [] }
export const getEbayStatus = () =>
    axiosInstance.get('/ebay/status');

// Get eBay OAuth authorization URL
export const getEbayAuthUrl = (siteId) =>
    axiosInstance.get('/ebay/auth-url', {
        params: { return_origin: window.location.origin, site_id: siteId || undefined },
    });

// RuName / callback setup info for eBay Developer Portal
export const getEbayOAuthSetup = () =>
    axiosInstance.get('/ebay/oauth-setup');

/** Finish OAuth when eBay shows its success page instead of redirecting to our callback. */
export const completeEbayOAuth = (payload) =>
    axiosInstance.post('/ebay/complete-oauth', payload);

// Disconnect a specific eBay account by connection ID
export const disconnectEbayConnection = (id) =>
    axiosInstance.delete(`/ebay/connections/${id}`);

// Set a connection as primary
export const setEbayPrimary = (id) =>
    axiosInstance.patch(`/ebay/connections/${id}/primary`);

// Set which eBay marketplace (site) a connection sells on
export const setEbayConnectionMarketplace = (id, siteId) =>
    axiosInstance.patch(`/ebay/connections/${id}/marketplace`, { site_id: siteId });

// Update store name for a connection
export const updateEbayStoreName = (id, name) =>
    axiosInstance.patch(`/ebay/connections/${id}/name`, { name });

// Sync listings for a specific connection
export const syncEbayListings = (id) =>
    axiosInstance.post(`/ebay/connections/${id}/sync`);

// Seller's own eBay listings — pass connectionId to scope to one account
export const getEbayListings = (params = {}) =>
    axiosInstance.get('/ebay/listings', { params });

// Draft listings
export const getEbayDrafts = (params = {}) =>
    axiosInstance.get('/ebay/drafts', { params });

// Browse eBay marketplace
export const searchEbayMarketplace = (params = {}) =>
    axiosInstance.get('/ebay/marketplace/search', { params });

// Sync ship-from address from connected eBay account and save into supplier settings
export const syncShipFromFromEbay = (connectionId = null) =>
    axiosInstance.post(
        connectionId ? `/ebay/connections/${connectionId}/sync-ship-from` : '/ebay/sync-ship-from'
    );

