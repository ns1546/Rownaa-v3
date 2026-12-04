/**
 * BusinessManager - Enterprise User & Partner Registration Management
 * Fully integrated with SQLite users-service (/api/users)
 */

const DEMO_BUSINESSES = [
  { id: 'biz-001', name: 'Apex Fleet Logistics', username: 'apex.fleet@rownaa.com', phone: '+880 1711-223344', zones: 'Dhaka', status: 'approved', type: 'Agency' },
  { id: 'biz-002', name: 'Dhaka Chauffeur Prime', username: 'dhaka.prime@rownaa.com', phone: '+880 1819-556677', zones: 'Dhaka', status: 'approved', type: 'Agency' },
  { id: 'biz-003', name: 'Bengal VIP Transport', username: 'bengal.vip@rownaa.com', phone: '+880 1912-889900', zones: 'Chittagong', status: 'pending', type: 'Individual' }
];

function getBizAuthHeaders(isJson = false) {
  const h = isJson ? { 'Content-Type': 'application/json' } : {};
  try {
    const tok = localStorage.getItem('rownaa_token') || localStorage.getItem('rownaa_session_token');
    if (tok && !tok.startsWith('demo-token-')) h['Authorization'] = `Bearer ${tok}`;
  } catch (_) {}
  return h;
}

class BusinessManager {
    constructor() {
        this.cache = [];
    }

    async getAll() {
        if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
            this.cache = DEMO_BUSINESSES;
            return this.cache;
        }
        try {
            const res = await fetch('/api/users/registrations', {
                credentials: 'include',
                headers: getBizAuthHeaders()
            });
            if (!res.ok) return [];
            const json = await res.json();
            this.cache = json.registrations || [];
            return this.cache;
        } catch (e) {
            console.error('[BusinessManager] Error fetching registrations:', e);
            return [];
        }
    }

    async getById(id) {
        if (this.cache.length === 0) await this.getAll();
        return this.cache.find(b => b.id === id) || null;
    }

    async updateStatus(id, newStatus) {
        if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
            const item = this.cache.find(b => b.id === id);
            if (item) item.status = newStatus;
            return true;
        }
        try {
            const res = await fetch(`/api/users/${encodeURIComponent(id)}/status`, {
                method: 'PUT',
                headers: getBizAuthHeaders(true),
                credentials: 'include',
                body: JSON.stringify({ status: newStatus })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                const item = this.cache.find(b => b.id === id);
                if (item) item.status = newStatus;
                return true;
            }
            return false;
        } catch (e) {
            console.error('[BusinessManager] Error updating status:', e);
            return false;
        }
    }

    inferPartnerType(b) {
        if (b.type) return b.type;
        const n = String(b.name || '').toLowerCase();
        if (/(agency|rental|logistics|fleet|transport|motors|ltd|enterprise|travels|company|org)/i.test(n)) {
            return 'Agency';
        }
        return 'Individual';
    }

    async getPaginated(options = {}) {
        const { page = 1, limit = 10, search = '', status = '', type = '' } = options;
        let all = await this.getAll();

        if (status) {
            all = all.filter(b => (b.status || 'pending').toLowerCase() === status.toLowerCase());
        }
        if (type) {
            all = all.filter(b => this.inferPartnerType(b).toLowerCase() === type.toLowerCase());
        }
        if (search) {
            const s = search.toLowerCase();
            all = all.filter(b =>
                (b.name && b.name.toLowerCase().includes(s)) ||
                (b.username && b.username.toLowerCase().includes(s)) ||
                (b.phone && b.phone.toLowerCase().includes(s)) ||
                (b.id && b.id.toLowerCase().includes(s))
            );
        }

        const total = all.length;
        const totalPages = Math.ceil(total / limit) || 1;
        const start = (page - 1) * limit;
        return {
            data: all.slice(start, start + limit),
            total,
            page,
            limit,
            totalPages
        };
    }
}

window.BusinessManager = new BusinessManager();
