// Enterprise State Management Layer
window.AppState = window.AppState || { user: null, inventory: [], socket: null };

(function () {
    function getAuthHeaders() {
        const h = {};
        try {
            const tok = localStorage.getItem('rownaa_token') || localStorage.getItem('rownaa_session_token') || '';
            if (tok && !tok.startsWith('demo-token-')) {
                h['Authorization'] = `Bearer ${tok}`;
            }
        } catch (_) {}
        return h;
    }

    function connectRealtimeSocket() {
        if (typeof window === 'undefined' || !window.location || window.location.protocol === 'file:') return null;
        if (window.AppState && window.AppState.socket && window.AppState.socket.connected) {
            return window.AppState.socket;
        }
        const ioClient = window.io || (typeof io !== 'undefined' ? io : null);
        if (!ioClient || typeof ioClient !== 'function') {
            return null;
        }
        if (window.AppState && window.AppState.socket) {
            return window.AppState.socket;
        }
        try {
            const socket = ioClient('/', { path: '/socket.io', transports: ['websocket', 'polling'] });
            window.AppState.socket = socket;

            const relay = (domEvent, detail) => {
                try { window.dispatchEvent(new CustomEvent(domEvent, { detail })); } catch (_) {}
            };

            socket.on('booking_updated', (b) => relay('bookingUpdated', b));
            socket.on('booking:status_updated', (e) => relay('bookingUpdated', e?.payload || e));
            socket.on('booking:assigned', (e) => relay('bookingUpdated', e?.payload || e));
            socket.on('booking_created', (b) => relay('bookingCreated', b));
            socket.on('booking:created', (e) => relay('bookingCreated', e?.payload || e));
            socket.on('driver_swapped', (b) => relay('driverSwapped', b));
            socket.on('driver_registered', (d) => relay('driverRegistered', d));
            socket.on('driver:registered', (e) => relay('driverRegistered', e?.payload || e));
            socket.on('driver:updated', (e) => relay('driverUpdated', e?.payload || e));
            socket.on('owner:updated', (e) => relay('ownerUpdated', e?.payload || e));
            socket.on('inventory:updated', (e) => relay('inventoryUpdated', e?.payload || e));
            socket.on('payout:settled', (e) => relay('payoutSettled', e?.payload || e));
            socket.on('user_experience:created', (e) => relay('reviewUpdated', e?.payload || e));
            socket.on('user_experience:responded', (e) => relay('reviewUpdated', e?.payload || e));
            socket.on('pricing:updated', () => relay('pricingUpdated', {}));
            socket.on('voucher:updated', (e) => relay('voucherUpdated', e?.payload || e));
            socket.on('settings:updated', (e) => relay('settingsUpdated', e?.payload || e));
            socket.on('notification:new', (e) => relay('rownaaNotification', e?.payload || e));
            socket.on('payment:submitted', (e) => relay('paymentSubmitted', e?.payload || e));
            socket.on('owner:registered', (e) => relay('ownerUpdated', e?.payload || e));
            socket.on('driver:applied', (e) => relay('driverRegistered', e?.payload || e));
            socket.on('alert:created', (e) => relay('rownaaNotification', e?.payload || e));

            socket.on('session:revoked', () => {
                if (typeof window.rownaaLogout === 'function') {
                    try {
                        localStorage.removeItem('rownaa_token');
                        localStorage.removeItem('rownaa_session_token');
                        localStorage.removeItem('rownaa_user');
                    } catch (_) {}
                    window.location.replace('login-sliding.html');
                }
            });

            socket.on('system:reloaded', () => {
                relay('systemReloaded', {});
            });

            return socket;
        } catch (e) {
            console.warn('[State] Socket connect warning:', e);
            return null;
        }
    }

    window.initAppSocket = function () {
        const sock = connectRealtimeSocket();
        if (!sock && typeof window !== 'undefined' && window.location && window.location.protocol !== 'file:') {
            let tries = 0;
            const retry = setInterval(() => {
                tries += 1;
                if (connectRealtimeSocket() || tries >= 15) {
                    clearInterval(retry);
                }
            }, 250);
        }
        return sock;
    };

    async function hydrateState() {
        if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
            try {
                const stored = localStorage.getItem('rownaa_user');
                if (stored) window.AppState.user = JSON.parse(stored);
            } catch (_) {}
            return window.AppState.user;
        }

        try {
            const res = await fetch('/api/me', { credentials: 'include', headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                window.AppState.user = data.user || null;
                if (data.user) {
                    try { localStorage.setItem('rownaa_user', JSON.stringify(data.user)); } catch (_) {}
                    window.rownaaSession = data.user;
                    window.initAppSocket();
                }
            } else if (res.status === 401) {
                window.AppState.user = null;
                window.rownaaSession = null;
            }
        } catch (e) {
            console.warn('[State] Hydration warning:', e);
        }
        return window.AppState.user;
    }

    window.hydrateStatePromise = hydrateState();
})();
