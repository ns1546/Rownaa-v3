// =========================================================
// ROWNAA REVIEWS CLIENT ENGINE
// Connects to /api/reviews with live SQLite persistence
// =========================================================

(function (global) {
  function getRevHeaders(isJson = false) {
    const h = isJson ? { 'Content-Type': 'application/json' } : {};
    try {
      const tok = localStorage.getItem('rownaa_token') || localStorage.getItem('rownaa_session_token');
      if (tok && !tok.startsWith('demo-token-')) h['Authorization'] = `Bearer ${tok}`;
    } catch (_) {}
    return h;
  }

  class ReviewsManagerClass {
    constructor() {
      this.reviews = [];
      this.readyPromise = this.init();
    }

    async ready() {
      if (this.readyPromise) await this.readyPromise;
      return this.reviews;
    }

    async init() {
      if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
        try {
          const stored = localStorage.getItem('rownaa_reviews');
          if (stored) this.reviews = JSON.parse(stored);
        } catch (e) {}
        return this.reviews;
      }
      try {
        const res = await fetch('/api/reviews', { credentials: 'include', headers: getRevHeaders() });
        if (res.ok) {
          const data = await res.json();
          this.reviews = data.reviews || [];
        }
      } catch (e) {
        console.warn('Reviews fetch failed:', e);
      }
      return this.reviews;
    }

    async fetchAll() {
      await this.init();
      return this.reviews;
    }

    getAll() {
      return this.reviews;
    }

    getByBookingId(bookingId) {
      return this.reviews.find(r => r.bookingId === bookingId) || null;
    }

    async addReview(reviewData) {
      if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
        const rev = { id: 'rev-' + Date.now(), ...reviewData, createdAt: new Date().toISOString() };
        this.reviews.push(rev);
        try { localStorage.setItem('rownaa_reviews', JSON.stringify(this.reviews)); } catch (_) {}
        return rev;
      }
      try {
        this.lastErrorMessage = null;
        const res = await fetch('/api/reviews', {
          method: 'POST',
          headers: getRevHeaders(true),
          credentials: 'include',
          body: JSON.stringify(reviewData)
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.review) {
          this.reviews.push(data.review);
          return data.review;
        }
        this.lastErrorMessage = data.error || data.message || `Failed to submit review (HTTP ${res.status})`;
      } catch (e) {
        this.lastErrorMessage = 'Network error submitting review.';
        console.error('Failed to submit review to server:', e);
      }
      return null;
    }
  }

  global.ReviewsManager = new ReviewsManagerClass();
})(window);
