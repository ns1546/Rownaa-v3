(function () {
    function getToken() {
        try {
            const tok = localStorage.getItem('rownaa_token') || localStorage.getItem('rownaa_session_token') || '';
            return tok.startsWith('demo-token-') ? '' : tok;
        } catch (e) {
            return '';
        }
    }

    function isFileMode() {
        return typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';
    }

    const headers = () => {
        const h = { 'Content-Type': 'application/json' };
        const token = getToken();
        if (token) h['Authorization'] = `Bearer ${token}`;
        return h;
    };

    const DEMO_BOOKINGS_FALLBACK = [
        {
            id: 'BK-DAC-7821',
            service: 'airport',
            customerName: 'Tanvir Ahmed',
            customerPhone: '+880 1711 223344',
            customerId: 'cust-1',
            ownerId: 'biz-001',
            vehicle: 'Toyota Premio (Sedan Standard)',
            pickupLocation: 'Hazrat Shahjalal Airport (DAC) Terminal 2',
            dropoffLocation: 'Gulshan 2 Circle, Dhaka',
            dateTime: new Date(Date.now() + 86400000).toISOString().slice(0, 10) + ' 10:30',
            price: '৳ 1,680',
            status: 'Confirmed',
            driverName: 'Kamal Hossain',
            driverPhone: '+880 1711 223344',
            createdAt: new Date().toISOString()
        },
        {
            id: 'BK-HR-3904',
            service: 'hourly',
            customerName: 'Tanvir Ahmed',
            customerPhone: '+880 1711 223344',
            customerId: 'cust-1',
            ownerId: 'biz-001',
            vehicle: 'Toyota Axio (Sedan Economy)',
            pickupLocation: 'Road 11, Banani, Dhaka',
            dropoffLocation: 'Dhanmondi 27, Dhaka',
            dateTime: new Date(Date.now() - 86400000).toISOString().slice(0, 10) + ' 14:00',
            price: '৳ 2,100',
            status: 'Completed',
            driverName: 'Rafiq Islam',
            driverPhone: '+880 1822 334455',
            createdAt: new Date(Date.now() - 90000000).toISOString()
        }
    ];

    function getLocalBookings() {
        try {
            const raw = localStorage.getItem('rownaa_local_bookings');
            if (raw) {
                const list = JSON.parse(raw);
                if (Array.isArray(list) && list.length > 0) return list;
            }
            localStorage.setItem('rownaa_local_bookings', JSON.stringify(DEMO_BOOKINGS_FALLBACK));
            return [...DEMO_BOOKINGS_FALLBACK];
        } catch (e) {
            return [...DEMO_BOOKINGS_FALLBACK];
        }
    }

    function saveLocalBooking(booking) {
        if (!isFileMode()) return;
        try {
            const list = getLocalBookings();
            const idx = list.findIndex(b => b.id === booking.id);
            if (idx >= 0) list[idx] = booking;
            else list.unshift(booking);
            localStorage.setItem('rownaa_local_bookings', JSON.stringify(list));
        } catch (e) {}
    }

    const BookingsManager = {
        lastErrorStatus: null,
        lastErrorMessage: null,

        getAll: async (includeDeleted = false) => {
            BookingsManager.lastErrorStatus = null;
            BookingsManager.lastErrorMessage = null;
            if (isFileMode()) return getLocalBookings();
            try {
                const res = await fetch(`/api/bookings?limit=100&includeDeleted=${encodeURIComponent(includeDeleted)}`, {
                    credentials: 'include',
                    headers: headers()
                });
                BookingsManager.lastErrorStatus = res.ok ? null : res.status;
                if (!res.ok) {
                    const errJson = await res.json().catch(() => ({}));
                    BookingsManager.lastErrorMessage = errJson.error || `Request failed (HTTP ${res.status})`;
                    return [];
                }
                const json = await res.json();
                return Array.isArray(json.data) ? json.data : [];
            } catch (e) {
                BookingsManager.lastErrorStatus = 0;
                BookingsManager.lastErrorMessage = e?.message || 'Network error loading bookings.';
                console.warn('Bookings API error:', e);
                return [];
            }
        },

        getTrash: async () => {
            if (isFileMode()) return [];
            try {
                const res = await fetch('/api/bookings?limit=100&includeDeleted=true', {
                    credentials: 'include',
                    headers: headers()
                });
                if (!res.ok) return [];
                const json = await res.json();
                return (json.data || []).filter(b => b.deletedAt);
            } catch (e) {
                return [];
            }
        },

        getById: async (id) => {
            if (!id) return null;
            BookingsManager.lastErrorStatus = null;
            BookingsManager.lastErrorMessage = null;
            if (isFileMode()) {
                return getLocalBookings().find(b => b.id === id) || null;
            }
            try {
                const res = await fetch(`/api/bookings/${encodeURIComponent(id)}`, {
                    credentials: 'include',
                    headers: headers()
                });
                BookingsManager.lastErrorStatus = res.ok ? null : res.status;
                if (!res.ok) {
                    const errJson = await res.json().catch(() => ({}));
                    BookingsManager.lastErrorMessage = errJson.error || `HTTP ${res.status}`;
                    return null;
                }
                const json = await res.json();
                return json.data || json.booking || json || null;
            } catch (e) {
                BookingsManager.lastErrorStatus = 0;
                BookingsManager.lastErrorMessage = e?.message || 'Unable to reach server.';
                return null;
            }
        },

        getPaginated: async (options = {}) => {
            const {
                page = 1,
                limit = 10,
                search = '',
                status = '',
                sortBy = 'createdAt',
                sortOrder = 'desc',
                includeDeleted = false,
                ownerId = '',
                customerId = ''
            } = options;

            if (isFileMode()) {
                let bs = getLocalBookings();
                if (ownerId) bs = bs.filter(b => b.ownerId === ownerId);
                if (customerId) bs = bs.filter(b => b.customerId === customerId);
                if (status) bs = bs.filter(b => b.status === status);
                if (search) {
                    const s = search.toLowerCase();
                    bs = bs.filter(b =>
                        (b.id && b.id.toLowerCase().includes(s)) ||
                        (b.customerName && b.customerName.toLowerCase().includes(s)) ||
                        (b.vehicle && b.vehicle.toLowerCase().includes(s))
                    );
                }
                const total = bs.length;
                const totalPages = Math.ceil(total / limit) || 1;
                const start = (page - 1) * limit;
                return { data: bs.slice(start, start + limit), total, page, totalPages, limit };
            }

            try {
                const qs = new URLSearchParams();
                qs.set('page', String(page));
                qs.set('limit', String(limit));
                qs.set('includeDeleted', String(Boolean(includeDeleted)));
                if (status) qs.set('status', status);
                if (search) qs.set('search', search);
                if (sortBy) qs.set('sortBy', sortBy);
                if (sortOrder) qs.set('sortOrder', sortOrder);
                if (ownerId) qs.set('ownerId', ownerId);
                if (customerId) qs.set('customerId', customerId);

                const res = await fetch(`/api/bookings?${qs.toString()}`, {
                    credentials: 'include',
                    headers: headers()
                });
                BookingsManager.lastErrorStatus = res.ok ? null : res.status;
                if (!res.ok) {
                    const errJson = await res.json().catch(() => ({}));
                    BookingsManager.lastErrorMessage = errJson.error || `HTTP ${res.status}`;
                    return { data: [], total: 0, page, totalPages: 1, limit, error: BookingsManager.lastErrorMessage };
                }
                BookingsManager.lastErrorMessage = null;
                const json = await res.json();
                const data = Array.isArray(json.data) ? json.data : [];
                return {
                    data,
                    total: json.total !== undefined ? json.total : data.length,
                    page: json.page || page,
                    totalPages: json.totalPages || Math.ceil((json.total || data.length) / limit) || 1,
                    limit: json.limit || limit
                };
            } catch (e) {
                BookingsManager.lastErrorStatus = 0;
                BookingsManager.lastErrorMessage = e?.message || 'Network error loading bookings.';
                return { data: [], total: 0, page, totalPages: 1, limit, error: BookingsManager.lastErrorMessage };
            }
        },

        sanitize: (str) => {
            if (typeof str !== 'string') return str;
            return str.replace(/[&<>'"]/g,
                tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
            );
        },

        add: async (booking) => {
            if (booking.customerName) booking.customerName = BookingsManager.sanitize(booking.customerName);
            if (booking.service) booking.service = BookingsManager.sanitize(booking.service);

            if (!isFileMode()) {
                try {
                    const res = await fetch('/api/bookings', {
                        credentials: 'include',
                        method: 'POST',
                        headers: headers(),
                        body: JSON.stringify(booking)
                    });
                    const data = await res.json();
                    if (res.ok && data && (data.id || (data.booking && data.booking.id))) {
                        return data.id || data.booking.id;
                    }
                    BookingsManager.lastErrorStatus = res.status;
                    BookingsManager.lastErrorMessage = (data && (data.error || data.message)) || `Booking failed (HTTP ${res.status})`;
                    return null;
                } catch (e) {
                    console.error('Network booking creation error:', e);
                    BookingsManager.lastErrorMessage = 'Network error. Please check your connection and try again.';
                    return null;
                }
            }

            const uniqueId = 'BK-' + Date.now().toString(36).toUpperCase().slice(-5) + Math.floor(100 + Math.random() * 900);
            saveLocalBooking({
                ...booking,
                id: uniqueId,
                status: booking.status || 'Pending',
                createdAt: new Date().toISOString()
            });
            return uniqueId;
        },

        updateStatus: async (id, status) => {
            try {
                const payload = typeof status === 'object' && status !== null ? status : { status };
                if (isFileMode()) {
                    const list = getLocalBookings();
                    const idx = list.findIndex(b => b.id === id);
                    if (idx >= 0) {
                        list[idx] = { ...list[idx], ...payload };
                        localStorage.setItem('rownaa_local_bookings', JSON.stringify(list));
                    }
                    return true;
                }
                const res = await fetch(`/api/bookings/${encodeURIComponent(id)}/status`, {
                    credentials: 'include',
                    method: 'PATCH',
                    headers: headers(),
                    body: JSON.stringify(payload)
                });
                return res.ok;
            } catch (e) {
                console.error(e);
                return false;
            }
        },

        softDelete: async (id) => {
            try {
                if (isFileMode()) {
                    const list = getLocalBookings().filter(b => b.id !== id);
                    localStorage.setItem('rownaa_local_bookings', JSON.stringify(list));
                    return true;
                }
                const res = await fetch(`/api/bookings/${encodeURIComponent(id)}`, {
                    credentials: 'include',
                    method: 'DELETE',
                    headers: headers()
                });
                return res.ok;
            } catch (e) {
                console.error(e);
                return false;
            }
        },

        delete: async (id) => BookingsManager.softDelete(id),

        restore: async (id) => {
            try {
                if (isFileMode()) return true;
                const res = await fetch(`/api/bookings/${encodeURIComponent(id)}/restore`, {
                    credentials: 'include',
                    method: 'PATCH',
                    headers: headers()
                });
                return res.ok;
            } catch (e) {
                console.error(e);
                return false;
            }
        }
    };
    window.BookingsManager = BookingsManager;
})();
