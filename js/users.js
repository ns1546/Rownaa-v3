// =========================================================
// ROWNAA USERS JS (Customers & Registrations)
// Connects to Users Service with authenticated requests
// =========================================================

const DEMO_CUSTOMERS_FALLBACK = [
  { id: 'cust-001', name: 'Tanvir Ahmed', username: 'tanvir@gmail.com', phone: '+880 1712-345678', createdAt: new Date().toISOString() },
  { id: 'cust-002', name: 'Nafis Iqbal', username: 'nafis@gmail.com', phone: '+880 1819-234567', createdAt: new Date().toISOString() }
];

const DEMO_OWNERS_FALLBACK = [
  { id: 'owner-001', name: 'Apex Fleet Logistics', username: 'apex.fleet@rownaa.com', role: 'owner', status: 'approved', zones: 'Dhaka' },
  { id: 'owner-002', name: 'Bengal VIP Transport', username: 'bengal.vip@rownaa.com', role: 'owner', status: 'pending', zones: 'Chittagong' }
];

function getUsersAuthHeaders(isJson = false) {
    const h = isJson ? { 'Content-Type': 'application/json' } : {};
    try {
        const tok = localStorage.getItem('rownaa_token') || localStorage.getItem('rownaa_session_token');
        if (tok && !tok.startsWith('demo-token-')) h['Authorization'] = `Bearer ${tok}`;
    } catch (_) {}
    return h;
}

async function fetchCustomers() {
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
        return DEMO_CUSTOMERS_FALLBACK;
    }
    try {
        const res = await fetch('/api/users/customers', {
            credentials: 'include',
            headers: getUsersAuthHeaders()
        });
        if (!res.ok) return [];
        const data = await res.json();
        return data.customers || [];
    } catch (err) {
        console.error('fetchCustomers error:', err);
        return [];
    }
}

async function fetchOwners() {
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
        return DEMO_OWNERS_FALLBACK;
    }
    try {
        const res = await fetch('/api/users/registrations', {
            credentials: 'include',
            headers: getUsersAuthHeaders()
        });
        if (!res.ok) return [];
        const data = await res.json();
        return (data.registrations || []).filter(r => !r.role || r.role === 'owner');
    } catch (err) {
        console.error('fetchOwners error:', err);
        return [];
    }
}

window.updateUserStatus = async function (id, status) {
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
        const o = DEMO_OWNERS_FALLBACK.find(x => x.id === id);
        if (o) o.status = status;
        if (typeof window.renderAdminBusiness === 'function') window.renderAdminBusiness();
        return true;
    }
    try {
        const res = await fetch(`/api/users/${encodeURIComponent(id)}/status`, {
            method: 'PUT',
            credentials: 'include',
            headers: getUsersAuthHeaders(true),
            body: JSON.stringify({ status })
        });
        if (res.ok) {
            if (typeof window.renderAdminBusiness === 'function') window.renderAdminBusiness();
            return true;
        }
        return false;
    } catch (err) {
        console.error(err);
        return false;
    }
};

async function renderAdminCustomers() {
    if (typeof window.renderAdminCustomerList === 'function') {
        return window.renderAdminCustomerList();
    }
}

async function renderAdminRegistrations() {
    if (typeof window.renderAdminBusiness === 'function') {
        return window.renderAdminBusiness();
    }
}

window.fetchCustomers = fetchCustomers;
window.fetchOwners = fetchOwners;
window.renderAdminCustomers = renderAdminCustomers;
window.renderAdminRegistrations = renderAdminRegistrations;
