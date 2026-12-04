// =========================================================
// ROWNAA PRICING ENGINE (Aligned with Rownaa Complete Pricing Specification)
// Handles all formula logic for the 7 services:
// 1. Hourly Rental (7 Categories, 4h & 10h packages, 40km included, extra hour & extra km)
// 2. Intercity Travel (One-Way, Round-Trip Same-Day & Multi-Day, Extra-KM tracking)
// 3. Corporate Transport (Fixed Daily Rate Model, 4 Duration Tiers, Max Direct Booking)
// 4. Airport Transfer (8 Flattened Distance Zones, Trip Direction Windows, Surcharges)
// 5. Travel & Tour (Fixed All-Inclusive Multi-Day Packages + Extra Days)
// 6. Ambulance Service (4 Categories + Custom, Intercity Round-Trip Rules, Breakdown Hidden)
// 7. Event & Wedding (Groom / Guest / Event, 3-Step Precedence, Decoration & Advance Rules)
// =========================================================

const DEFAULT_PRICING_CONFIG = {
  hourly: {
    includedDistance: 40,
    categories: [
      { id: 'sedan_economy', name: 'Sedan Economy', seats: 4, rate4h: 1600, rate10h: 2800, extraHour: 250, extraKm: 12, active: true },
      { id: 'sedan_standard', name: 'Sedan (Standard)', seats: 4, rate4h: 2000, rate10h: 3500, extraHour: 300, extraKm: 15, active: true },
      { id: 'sedan_premium', name: 'Sedan Premium', seats: 4, rate4h: 2800, rate10h: 4800, extraHour: 400, extraKm: 18, active: true },
      { id: 'noah', name: 'Noah', seats: 7, rate4h: 3000, rate10h: 5200, extraHour: 500, extraKm: 20, active: true },
      { id: 'chander_gari', name: 'Chander Gari', seats: 8, rate4h: 3500, rate10h: 6000, extraHour: 550, extraKm: 22, active: true },
      { id: 'hiace', name: 'HiAce', seats: 11, rate4h: 4000, rate10h: 7000, extraHour: 600, extraKm: 25, active: true },
      { id: 'luxury_prado', name: 'Luxury (Prado/Camry)', seats: 6, rate4h: 4500, rate10h: 8000, extraHour: 700, extraKm: 25, active: true }
    ]
  },
  intercity: {
    extraKmRate: 40,
    extraKmEnabled: true,
    sameDayReturnChargePercent: 50,
    maxSameDayDistance: 250,
    dailyWaitingCharge: 2000,
    tiers: [
      { id: 'sedan_economy', name: 'Sedan Economy', seats: 4, baseFare: 3000, perKm: 40, active: true },
      { id: 'sedan_standard', name: 'Sedan (Standard)', seats: 4, baseFare: 3500, perKm: 40, active: true },
      { id: 'sedan_premium', name: 'Sedan Premium', seats: 4, baseFare: 4500, perKm: 40, active: true },
      { id: 'noah', name: 'Noah', seats: 7, baseFare: 4500, perKm: 40, active: true },
      { id: 'chander_gari', name: 'Chander Gari', seats: 8, baseFare: 5000, perKm: 42, active: true },
      { id: 'hiace', name: 'HiAce', seats: 11, baseFare: 6000, perKm: 45, active: true },
      { id: 'luxury_prado', name: 'Luxury (Prado/Camry)', seats: 6, baseFare: 6500, perKm: 50, active: true }
    ]
  },
  corporate: {
    maxBookingDays: 30,
    rates: {
      sedan_economy: [3000, 2600, 2400, 2150],
      sedan_standard: [3800, 3300, 3050, 2750],
      sedan_premium: [5000, 4350, 4000, 3600],
      noah: [6500, 5650, 5200, 4700],
      hiace: [8500, 7400, 6800, 6150]
    }
  },
  airport: {
    freeWaitSendOff: 30,
    freeWaitReceiveDom: 30,
    freeWaitReceiveInt: 60,
    hourlyWaitCharge: 150,
    roundTripSurcharge: 500,
    lateNightSurcharge: 300,
    zones: [
      { id: 'zone1', name: 'Zone 1: Airport Core (Uttara, Ashkona, Diabari, Nikunja)', rates: { sedan_economy: 500, sedan_standard: 650, sedan_premium: 800, noah: 1000, hiace: 1200 } },
      { id: 'zone2', name: 'Zone 2: Near North (Khilkhet, Dakshinkhan, Uttarkhan, Turag, Tongi)', rates: { sedan_economy: 800, sedan_standard: 1000, sedan_premium: 1200, noah: 1500, hiace: 1800 } },
      { id: 'zone3', name: 'Zone 3: Gulshan–Banani–Bashundhara Corridor', rates: { sedan_economy: 1300, sedan_standard: 1600, sedan_premium: 1900, noah: 2300, hiace: 2700 } },
      { id: 'zone4', name: 'Zone 4: Mid Dhaka East (Badda, Rampura, Tejgaon, Hatirjheel)', rates: { sedan_economy: 1500, sedan_standard: 1800, sedan_premium: 2100, noah: 2500, hiace: 2900 } },
      { id: 'zone5', name: 'Zone 5: Mid Dhaka West (Mirpur, Pallabi, Kafrul, Kazipara)', rates: { sedan_economy: 1600, sedan_standard: 1900, sedan_premium: 2200, noah: 2600, hiace: 3000 } },
      { id: 'zone6', name: 'Zone 6: Central Core (Motijheel, Dhanmondi, Shahbagh, Mohammadpur)', rates: { sedan_economy: 2000, sedan_standard: 2400, sedan_premium: 2800, noah: 3300, hiace: 3800 } },
      { id: 'zone7', name: 'Zone 7: Old Dhaka Core (Lalbagh, Sutrapur, Wari, Jatrabari, Sadarghat)', rates: { sedan_economy: 2600, sedan_standard: 3000, sedan_premium: 3400, noah: 3900, hiace: 4400 } },
      { id: 'zone8', name: 'Zone 8: Extended Outskirts (Savar, Ashulia, Narayanganj, Keraniganj, Gazipur border)', rates: { sedan_economy: 3500, sedan_standard: 4000, sedan_premium: 4500, noah: 5200, hiace: 6000 } }
    ]
  },
  tour: {
    routes: [
      { id: 'rt_cox', name: "Dhaka ↔ Cox's Bazar (4 Days)", days: 4, rates: { sedan_economy: 24000, sedan_standard: 26000, sedan_premium: 27000, noah: 30000, hiace: 30000 } },
      { id: 'rt_sreemangal', name: 'Dhaka ↔ Sreemangal (2 Days)', days: 2, rates: { sedan_economy: 10500, sedan_standard: 11500, sedan_premium: 13000, noah: 14500, hiace: 14500 } },
      { id: 'rt_sylhet', name: 'Dhaka ↔ Sreemangal ↔ Sylhet (3 Days)', days: 3, rates: { sedan_economy: 15000, sedan_standard: 18000, sedan_premium: 21000, noah: 22000, hiace: 24000 } }
    ]
  },
  ambulance: {
    roundTripUsesIntercityRules: true,
    categories: [
      { id: 'general_ambulance', name: 'General Ambulance', active: true, defaultEquipment: ['Stretcher', 'First Aid Kit'] },
      { id: 'ac_ambulance', name: 'AC Ambulance', active: true, defaultEquipment: ['AC Cabin', 'Stretcher', 'First Aid Kit'] },
      { id: 'icu_oxygen_ambulance', name: 'ICU / Oxygen Ambulance', active: true, defaultEquipment: ['Oxygen Cylinder', 'ICU Monitor', 'Ventilator Support', 'Stretcher'] },
      { id: 'freezer_van', name: 'Freezer Van (Deceased)', active: true, defaultEquipment: ['Deep Freezer Unit', 'Temperature Control'] }
    ]
  },
  eventWedding: {
    carAdvancePercent: 25,
    decorationAdvancePercent: 100,
    insideDhakaAreas: [
      'Uttara', 'Airport', 'Khilkhet', 'Nikunja', 'Bashundhara', 'Gulshan', 'Banani',
      'Baridhara', 'Badda', 'Rampura', 'Tejgaon', 'Hatirjheel', 'Mirpur', 'Pallabi',
      'Kafrul', 'Mohakhali', 'Dhanmondi', 'Mohammadpur', 'Shahbagh', 'Motijheel',
      'Paltan', 'Farmgate', 'Lalbagh', 'Wari', 'Jatrabari', 'Old Dhaka'
    ],
    decoration: {
      standard: 1500,
      premium: 3500
    },
    groomInsideDhaka: {
      sameDayReturnChargePercent: 50,
      maxSameDayDistance: 250,
      dailyWaitingCharge: 2000,
      extraKmEnabled: true,
      tiers: [
        { id: 'sedan_economy', name: 'Sedan Economy', seats: 4, baseFare: 4000, perKm: 40, active: true },
        { id: 'sedan_standard', name: 'Sedan (Standard)', seats: 4, baseFare: 4800, perKm: 42, active: true },
        { id: 'sedan_premium', name: 'Sedan Premium', seats: 4, baseFare: 6000, perKm: 45, active: true },
        { id: 'noah', name: 'Noah', seats: 7, baseFare: 6500, perKm: 45, active: true },
        { id: 'chander_gari', name: 'Chander Gari', seats: 8, baseFare: 7000, perKm: 48, active: true },
        { id: 'hiace', name: 'HiAce', seats: 11, baseFare: 8000, perKm: 50, active: true },
        { id: 'luxury_prado', name: 'Luxury (Prado/Camry)', seats: 6, baseFare: 12000, perKm: 60, active: true }
      ]
    },
    guestInsideDhaka: {
      sameDayReturnChargePercent: 50,
      maxSameDayDistance: 250,
      dailyWaitingCharge: 2000,
      extraKmEnabled: true,
      tiers: [
        { id: 'sedan_economy', name: 'Sedan Economy', seats: 4, baseFare: 3200, perKm: 35, active: true },
        { id: 'sedan_standard', name: 'Sedan (Standard)', seats: 4, baseFare: 3800, perKm: 38, active: true },
        { id: 'sedan_premium', name: 'Sedan Premium', seats: 4, baseFare: 4800, perKm: 40, active: true },
        { id: 'noah', name: 'Noah', seats: 7, baseFare: 5200, perKm: 42, active: true },
        { id: 'chander_gari', name: 'Chander Gari', seats: 8, baseFare: 5800, perKm: 45, active: true },
        { id: 'hiace', name: 'HiAce', seats: 11, baseFare: 6500, perKm: 48, active: true },
        { id: 'luxury_prado', name: 'Luxury (Prado/Camry)', seats: 6, baseFare: 9500, perKm: 55, active: true }
      ]
    },
    eventInsideDhakaHourly: {
      includedDistance: 40,
      categories: [
        { id: 'sedan_economy', name: 'Sedan Economy', seats: 4, rate4h: 2200, rate10h: 3800, extraHour: 350, extraKm: 15, active: true },
        { id: 'sedan_standard', name: 'Sedan (Standard)', seats: 4, rate4h: 2800, rate10h: 4600, extraHour: 400, extraKm: 18, active: true },
        { id: 'sedan_premium', name: 'Sedan Premium', seats: 4, rate4h: 3800, rate10h: 6200, extraHour: 500, extraKm: 22, active: true },
        { id: 'noah', name: 'Noah', seats: 7, rate4h: 4200, rate10h: 6800, extraHour: 600, extraKm: 25, active: true },
        { id: 'chander_gari', name: 'Chander Gari', seats: 8, rate4h: 4800, rate10h: 7600, extraHour: 650, extraKm: 28, active: true },
        { id: 'hiace', name: 'HiAce', seats: 11, rate4h: 5500, rate10h: 8800, extraHour: 750, extraKm: 30, active: true },
        { id: 'luxury_prado', name: 'Luxury (Prado/Camry)', seats: 6, rate4h: 7500, rate10h: 12000, extraHour: 1000, extraKm: 40, active: true }
      ]
    }
  }
};

function _clonePricing(obj) {
  return JSON.parse(JSON.stringify(obj));
}

const _OFFLINE_AMBULANCE_FALLBACK_RATES = {
  general_ambulance: { baseFare: 2500, perKm: 30 },
  ac_ambulance: { baseFare: 3500, perKm: 35 },
  icu_oxygen_ambulance: { baseFare: 5000, perKm: 50 },
  freezer_van: { baseFare: 4500, perKm: 45 }
};

const _OUTSIDE_DHAKA_TOKENS = [
  'savar', 'ashulia', 'keraniganj', 'narayanganj', 'gazipur', 'dhamrai',
  'highway', 'chittagong', 'sylhet', 'cox', 'rajshahi', 'khulna', 'barisal', 'rangpur'
];

class RownaaPricingEngine {
  constructor() {
    this.config = _clonePricing(DEFAULT_PRICING_CONFIG);
    this._loadCachedConfig();
    this._setupSyncListeners();
    this.init();
  }

  _isAdminSession() {
    try {
      if (typeof window !== 'undefined') {
        const u = window.rownaaSession || (window.AppState && window.AppState.user);
        if (u && u.role === 'admin') return true;
        const raw = localStorage.getItem('rownaa_user');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.role === 'admin') return true;
        }
      }
    } catch (e) { }
    return false;
  }

  _mergeConfigWithDefaults(incoming, preserveLocalAdminFields = false) {
    const base = _clonePricing(DEFAULT_PRICING_CONFIG);
    if (!incoming || typeof incoming !== 'object') return base;

    const merged = {
      ...base,
      ...incoming,
      hourly: {
        ...base.hourly,
        ...(incoming.hourly || {}),
        categories: Array.isArray(incoming.hourly?.categories) ? incoming.hourly.categories : base.hourly.categories
      },
      intercity: {
        ...base.intercity,
        ...(incoming.intercity || {}),
        tiers: Array.isArray(incoming.intercity?.tiers) ? incoming.intercity.tiers : base.intercity.tiers
      },
      corporate: {
        ...base.corporate,
        ...(incoming.corporate || {}),
        rates: { ...base.corporate.rates, ...(incoming.corporate?.rates || {}) }
      },
      airport: {
        ...base.airport,
        ...(incoming.airport || {}),
        zones: Array.isArray(incoming.airport?.zones) ? incoming.airport.zones : base.airport.zones
      },
      tour: {
        ...base.tour,
        ...(incoming.tour || {}),
        routes: Array.isArray(incoming.tour?.routes) ? incoming.tour.routes : base.tour.routes
      },
      eventWedding: {
        ...base.eventWedding,
        ...(incoming.eventWedding || {}),
        decoration: {
          ...base.eventWedding.decoration,
          ...(incoming.eventWedding?.decoration || {})
        },
        insideDhakaAreas: Array.isArray(incoming.eventWedding?.insideDhakaAreas)
          ? incoming.eventWedding.insideDhakaAreas
          : base.eventWedding.insideDhakaAreas,
        groomInsideDhaka: {
          ...base.eventWedding.groomInsideDhaka,
          ...(incoming.eventWedding?.groomInsideDhaka || {}),
          tiers: Array.isArray(incoming.eventWedding?.groomInsideDhaka?.tiers)
            ? incoming.eventWedding.groomInsideDhaka.tiers
            : base.eventWedding.groomInsideDhaka.tiers
        },
        guestInsideDhaka: {
          ...base.eventWedding.guestInsideDhaka,
          ...(incoming.eventWedding?.guestInsideDhaka || {}),
          tiers: Array.isArray(incoming.eventWedding?.guestInsideDhaka?.tiers)
            ? incoming.eventWedding.guestInsideDhaka.tiers
            : base.eventWedding.guestInsideDhaka.tiers
        },
        eventInsideDhakaHourly: {
          ...base.eventWedding.eventInsideDhakaHourly,
          ...(incoming.eventWedding?.eventInsideDhakaHourly || {}),
          categories: Array.isArray(incoming.eventWedding?.eventInsideDhakaHourly?.categories)
            ? incoming.eventWedding.eventInsideDhakaHourly.categories
            : base.eventWedding.eventInsideDhakaHourly.categories
        }
      }
    };

    if (merged.intercity && Array.isArray(merged.intercity.tiers)) {
      if (!merged.intercity.tiers.some(t => t.id === 'luxury_prado')) {
        const prado = base.intercity.tiers.find(t => t.id === 'luxury_prado');
        if (prado) merged.intercity.tiers.push(_clonePricing(prado));
      }
    }

    // Merge ambulance carefully:
    // Non-admin GET /api/pricing returns only active ambulance categories without baseFare/perKm.
    // Never re-attach or cache baseFare/perKm for non-admin sessions.
    const existingAmbCats = Array.isArray(this.config?.ambulance?.categories)
      ? this.config.ambulance.categories
      : base.ambulance.categories;

    if (incoming.ambulance && Array.isArray(incoming.ambulance.categories)) {
      merged.ambulance = {
        roundTripUsesIntercityRules: Boolean(incoming.ambulance.roundTripUsesIntercityRules ?? base.ambulance.roundTripUsesIntercityRules),
        categories: incoming.ambulance.categories.map(liveCat => {
          const fallbackMatch =
            existingAmbCats.find(c => c.id === liveCat.id) ||
            base.ambulance.categories.find(c => c.id === liveCat.id);
          if (preserveLocalAdminFields && fallbackMatch) {
            return {
              ...fallbackMatch,
              ...liveCat,
              baseFare: liveCat.baseFare !== undefined ? liveCat.baseFare : fallbackMatch.baseFare,
              perKm: liveCat.perKm !== undefined ? liveCat.perKm : fallbackMatch.perKm
            };
          }
          const safeCat = { ...liveCat };
          if (!preserveLocalAdminFields) {
            delete safeCat.baseFare;
            delete safeCat.perKm;
          }
          return safeCat;
        })
      };
    } else {
      merged.ambulance = _clonePricing(base.ambulance);
    }

    return merged;
  }

  _loadCachedConfig() {
    try {
      const cached = localStorage.getItem('rownaa_master_pricing');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.hourly && parsed.hourly.categories) {
          this.config = this._mergeConfigWithDefaults(parsed, this._isAdminSession());
        }
      }
    } catch (e) {
      // LocalStorage unavailable, keep default
    }
  }

  _setupSyncListeners() {
    if (typeof window === 'undefined') return;

    window.addEventListener('pricingUpdated', (e) => {
      if (e.detail) {
        this.config = this._mergeConfigWithDefaults(e.detail, this._isAdminSession());
      }
    });

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        this._bc = new BroadcastChannel('rownaa_pricing_channel');
        this._bc.onmessage = (msg) => {
          if (msg.data && msg.data.config) {
            this.config = this._mergeConfigWithDefaults(msg.data.config, this._isAdminSession());
            window.dispatchEvent(new CustomEvent('pricingUpdated', { detail: this.config }));
          }
        };
      }
    } catch (e) { }

    window.addEventListener('storage', (e) => {
      if (e.key === 'rownaa_master_pricing' && e.newValue) {
        try {
          this.config = this._mergeConfigWithDefaults(JSON.parse(e.newValue), this._isAdminSession());
          window.dispatchEvent(new CustomEvent('pricingUpdated', { detail: this.config }));
        } catch (err) { }
      }
    });
  }

  async init() {
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
      return;
    }
    try {
      const headers = {};
      try {
        const token = localStorage.getItem('rownaa_token') || localStorage.getItem('rownaa_session_token');
        if (token) headers['Authorization'] = `Bearer ${token}`;
      } catch (e) { }

      const res = await fetch('/api/pricing', { credentials: 'include', headers });
      if (res.ok) {
        const live = await res.json();
        if (live && live.hourly && live.hourly.categories) {
          const isAdmin = this._isAdminSession();
          this.config = this._mergeConfigWithDefaults(live, isAdmin);
          try {
            localStorage.setItem('rownaa_master_pricing', JSON.stringify(this.config));
          } catch (e) { }
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('pricingUpdated', { detail: this.config }));
          }
        }
      }
    } catch (e) {
      // Offline fallback
    }
  }

  async calculateRemote(params) {
    if (typeof window !== 'undefined' && window.location && window.location.protocol !== 'file:') {
      try {
        const headers = { 'Content-Type': 'application/json' };
        try {
          const token = localStorage.getItem('rownaa_token') || localStorage.getItem('rownaa_session_token');
          if (token) headers['Authorization'] = `Bearer ${token}`;
        } catch (e) { }
        const res = await fetch('/api/pricing/calculate', {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify(params)
        });
        if (res.ok) {
          return await res.json();
        }
      } catch (e) {
        // Fallback to local calculation
      }
    }

    if (params.service === 'ambulance') {
      return this.calculateAmbulance(
        params.ambulanceCategoryId || params.category,
        params.distance ?? params.distanceKm ?? 0,
        Boolean(params.isRoundTrip),
        Number(params.nights || 0),
        params.promoCode
      );
    }
    if (params.service === 'event_wedding') {
      return this.calculateEventWedding(params);
    }
    return null;
  }

  _normalizeCategory(id) {
    if (!id) return 'sedan_standard';
    const s = String(id).toLowerCase().replace(/[_-]/g, ' ').trim();
    if (s.includes('allion') || s.includes('premio')) return 'sedan_standard';
    if (s.includes('axio') || s.includes('corolla') || s.includes('economy')) return 'sedan_economy';
    if (s === 'sedan standard' || s === 'standard sedan' || s === 'standard') return 'sedan_standard';
    if (s.includes('camry') || s.includes('crown') || s.includes('premium') || s.includes('executive')) return 'sedan_premium';
    if (s.includes('noah') || s.includes('voxy') || s.includes('esquire')) return 'noah';
    if (s.includes('chander') || s.includes('gari')) return 'chander_gari';
    if (s.includes('hiace') || s.includes('microbus') || s.includes('minibus')) return 'hiace';
    if (s.includes('luxury') || s.includes('prado') || s.includes('harrier')) return 'luxury_prado';
    if (s.includes('sedan')) return 'sedan_standard';
    return id;
  }

  _normalizeZone(id) {
    if (!id) return 'zone3';
    const s = String(id).toLowerCase().trim();
    if (s === 'zone1' || s === 'z1' || s.includes('core') || s.includes('uttara') || s.includes('diabari') || s.includes('nikunja') || s.includes('airport') || s.includes('shahjalal') || s.includes('kurmitola') || s.includes('ashkona')) return 'zone1';
    if (s === 'zone2' || s === 'z2' || s.includes('khilkhet') || s.includes('tongi') || s.includes('dakshinkhan')) return 'zone2';
    if (s === 'zone3' || s === 'z3' || s.includes('gulshan') || s.includes('banani') || s.includes('bashundhara') || s === 'dhaka_north') return 'zone3';
    if (s === 'zone4' || s === 'z4' || s.includes('badda') || s.includes('tejgaon') || s.includes('rampura') || s.includes('hatirjheel')) return 'zone4';
    if (s === 'zone5' || s === 'z5' || s.includes('mirpur') || s.includes('pallabi') || s.includes('kafrul')) return 'zone5';
    if (s === 'zone6' || s === 'z6' || s.includes('motijheel') || s.includes('dhanmondi') || s.includes('shahbagh') || s.includes('mohammadpur') || s === 'dhaka_south') return 'zone6';
    if (s === 'zone7' || s === 'z7' || s.includes('old dhaka') || s.includes('lalbagh') || s.includes('wari') || s.includes('jatrabari') || s.includes('sadarghat')) return 'zone7';
    if (s === 'zone8' || s === 'z8' || s.includes('savar') || s.includes('ashulia') || s.includes('narayanganj') || s.includes('keraniganj') || s.includes('outskirts')) return 'zone8';
    return id;
  }

  setActiveVouchers(vouchers) {
    const safeList = Array.isArray(vouchers) ? vouchers : [];
    if (typeof window !== 'undefined') {
      window._activeAdminVouchers = safeList;
    }
    return safeList;
  }

  _computePromoDiscount(amount, promoCode) {
    const code = promoCode ? String(promoCode).trim().toUpperCase() : '';
    if (!code) return 0;
    const list = (typeof window !== 'undefined' && Array.isArray(window._activeAdminVouchers))
      ? window._activeAdminVouchers
      : [];
    const matched = list.find(v => String(v.code || '').toUpperCase() === code && v.isActive !== false);
    if (!matched) return 0;
    const minFare = Number(matched.minFare || 0);
    if (minFare > 0 && amount < minFare) return 0;
    let d = matched.discountType === 'pct'
      ? Math.round(amount * (Number(matched.discountValue || 0) / 100))
      : Math.round(Number(matched.discountValue || 0));
    const maxCap = Number(matched.maxDiscount || 0);
    if (maxCap > 0) d = Math.min(d, maxCap);
    return Math.min(amount, Math.max(0, d));
  }

  _matchesInsideDhakaArea(locationStr, areas) {
    if (!locationStr || !String(locationStr).trim()) return null;
    const loc = String(locationStr).toLowerCase().trim();
    if (loc.includes('outside dhaka') || loc.includes('out of dhaka')) return false;
    if (_OUTSIDE_DHAKA_TOKENS.some(tok => loc.includes(tok))) return false;
    const cleanAreas = (Array.isArray(areas) ? areas : [])
      .map(area => String(area).toLowerCase().trim())
      .filter(area => area && area !== 'dhaka');
    return cleanAreas.some(area => loc.includes(area));
  }

  isInsideDhaka(pickup, dropoff, explicitFlag) {
    const areas = this.config.eventWedding?.insideDhakaAreas || DEFAULT_PRICING_CONFIG.eventWedding.insideDhakaAreas;
    const hasPickup = Boolean(pickup && String(pickup).trim());
    const hasDropoff = Boolean(dropoff && String(dropoff).trim());

    if (!hasPickup && !hasDropoff) {
      return explicitFlag !== undefined ? Boolean(explicitFlag) : true;
    }
    if (hasPickup && hasDropoff) {
      return Boolean(this._matchesInsideDhakaArea(pickup, areas)) &&
        Boolean(this._matchesInsideDhakaArea(dropoff, areas));
    }
    return Boolean(this._matchesInsideDhakaArea(pickup || dropoff, areas));
  }

  _computeDistanceTierFare(tier, ruleCfg, distance, isRoundTrip, nights) {
    const extraKmEnabled = ruleCfg?.extraKmEnabled !== false;
    const dist = Math.max(0, Number(distance) || 0);
    const distanceCharge = extraKmEnabled ? (dist * (Number(tier.perKm) || 0)) : 0;
    const oneWayPrice = (Number(tier.baseFare) || 0) + distanceCharge;

    if (!isRoundTrip) {
      return { oneWayPrice, total: oneWayPrice, isSameDay: false, effectiveNights: 0, surcharge: 0, waitCharge: 0 };
    }

    const maxSameDay = ruleCfg?.maxSameDayDistance ?? 250;
    const sameDayPercent = ruleCfg?.sameDayReturnChargePercent ?? 50;
    const waitChargePerDay = ruleCfg?.dailyWaitingCharge ?? 2000;
    const requestedNights = Number(nights) || 0;

    if (dist <= maxSameDay && requestedNights === 0) {
      const surcharge = Math.round((Number(tier.baseFare) || 0) * (sameDayPercent / 100));
      return { oneWayPrice, total: oneWayPrice + surcharge, isSameDay: true, effectiveNights: 0, surcharge, waitCharge: 0 };
    }

    const effectiveNights = dist > maxSameDay ? Math.max(1, requestedNights) : requestedNights;
    const waitCharge = effectiveNights * waitChargePerDay;
    return { oneWayPrice, total: oneWayPrice + waitCharge, isSameDay: false, effectiveNights, surcharge: 0, waitCharge };
  }

  // 1. Hourly Rental
  calculateHourly(categoryId, is10Hour = false, distance = 0, extraHours = 0) {
    const normId = this._normalizeCategory(categoryId);
    const cat = this.config.hourly.categories.find(c => c.id === normId) || this.config.hourly.categories[0];
    if (!cat) return null;

    const base = is10Hour ? cat.rate10h : cat.rate4h;
    const extraHoursRounded = Math.ceil(Math.max(0, extraHours));
    const extraHourCharge = extraHoursRounded * (cat.extraHour || 250);

    const includedDist = this.config.hourly.includedDistance || 40;
    let extraKm = 0;
    if (distance > includedDist) {
      extraKm = distance - includedDist;
    }
    const extraKmCharge = extraKm * (cat.extraKm || 12);

    return {
      service: 'Hourly Rental',
      category: cat.name,
      package: is10Hour ? '10 Hours' : '4 Hours',
      includedDistance: includedDist,
      baseFare: base,
      extraHours: extraHoursRounded,
      extraHourCharge: extraHourCharge,
      extraKm: extraKm,
      extraKmCharge: extraKmCharge,
      total: base + extraHourCharge + extraKmCharge,
      breakdown: `Base (${is10Hour ? '10h' : '4h'}, incl ${includedDist}km): ৳${base} + Extra Hrs: ৳${extraHourCharge} + Extra KM: ৳${extraKmCharge}`
    };
  }

  // 2. Intercity (One-Way & Round-Trip)
  calculateIntercity(tierId, distance, isRoundTrip = false, nights = 0) {
    const normId = this._normalizeCategory(tierId);
    const tier = this.config.intercity.tiers.find(t => t.id === normId) || this.config.intercity.tiers[0];
    if (!tier) return null;

    const calc = this._computeDistanceTierFare(tier, this.config.intercity, distance, isRoundTrip, nights);

    if (!isRoundTrip) {
      return {
        service: 'Intercity (One-Way)',
        baseFare: tier.baseFare,
        distance: distance,
        perKm: tier.perKm,
        distanceCharge: (distance * tier.perKm),
        total: calc.oneWayPrice,
        type: 'One-Way'
      };
    }

    if (calc.isSameDay) {
      return {
        service: 'Intercity (Round-Trip Same Day)',
        oneWayPrice: calc.oneWayPrice,
        returnSurcharge: calc.surcharge,
        total: calc.total,
        type: 'Round-Trip (Same Day)'
      };
    }

    return {
      service: `Intercity (Round-Trip ${calc.effectiveNights} Nights)`,
      oneWayPrice: calc.oneWayPrice,
      nights: calc.effectiveNights,
      waitCharge: calc.waitCharge,
      total: calc.total,
      type: `Round-Trip (${calc.effectiveNights} Nights)`
    };
  }

  // 3. Corporate (Fixed Daily Rate Model)
  calculateCorporate(categoryId, days = 1) {
    const normId = this._normalizeCategory(categoryId);
    const rates = this.config.corporate.rates[normId] || this.config.corporate.rates['sedan_economy'] || [3000, 2600, 2400, 2150];
    if (!rates) return null;

    let dailyRate = 0;
    if (days >= 1 && days <= 6) dailyRate = rates[0];
    else if (days >= 7 && days <= 14) dailyRate = rates[1];
    else if (days >= 15 && days <= 29) dailyRate = rates[2];
    else dailyRate = rates[3];

    const maxDays = this.config.corporate.maxBookingDays || 30;
    const inquiryRequired = days > maxDays;

    return {
      service: 'Corporate Transport',
      dailyRate: dailyRate,
      days: days,
      maxBookingDays: maxDays,
      inquiryRequired: inquiryRequired,
      message: inquiryRequired ? 'For bookings exceeding this limit, our team will contact you to discuss details and confirm the booking.' : null,
      total: dailyRate * days
    };
  }

  // 4. Airport Transfer
  calculateAirport(zoneId, categoryId, direction = 'Airport Drop-off', isLateNight = false) {
    const normZone = this._normalizeZone(zoneId);
    const normCat = this._normalizeCategory(categoryId);

    const zone = this.config.airport.zones.find(z => z.id === normZone) || this.config.airport.zones[0];
    if (!zone) return null;
    const baseFare = (zone.rates && zone.rates[normCat] !== undefined) ? zone.rates[normCat] : (zone.rates?.sedan_economy || 500);

    let roundTripSurcharge = 0;
    if (direction === 'Round Trip') {
      roundTripSurcharge = this.config.airport.roundTripSurcharge || 500;
    }

    const lateNightCharge = isLateNight ? (this.config.airport.lateNightSurcharge || 300) : 0;

    return {
      service: 'Airport Transfer',
      zone: zone.name,
      category: normCat,
      direction: direction,
      baseFare: baseFare,
      roundTripSurcharge: roundTripSurcharge,
      lateNightCharge: lateNightCharge,
      freeWaitMinutes: direction === 'Airport Pickup' ? (this.config.airport.freeWaitReceiveInt || 60) : (this.config.airport.freeWaitSendOff || 30),
      total: baseFare + roundTripSurcharge + lateNightCharge
    };
  }

  // 5. Travel & Tour
  calculateTour(routeId = 'rt_cox', categoryId, extraDays = 0) {
    const normCat = this._normalizeCategory(categoryId);
    const route = this.config.tour.routes.find(r => r.id === routeId) || this.config.tour.routes[0];
    if (!route) return null;

    const baseFare = (route.rates && route.rates[normCat] !== undefined) ? route.rates[normCat] : 24000;
    const hCat = this.config.hourly.categories.find(c => c.id === normCat);
    const extraDayRate = hCat ? hCat.rate10h : 2800;
    const extraCharge = extraDays * extraDayRate;

    return {
      service: 'Travel & Tour',
      route: route.name,
      days: route.days,
      baseFare: baseFare,
      extraDays: extraDays,
      extraCharge: extraCharge,
      total: baseFare + extraCharge
    };
  }

  // 6. Ambulance Service (Exact ID match, hides breakdown)
  calculateAmbulance(categoryId, distance = 0, isRoundTrip = false, nights = 0, promoCode) {
    const cats = this.config.ambulance?.categories || [];
    const cat = cats.find(c => c.id === categoryId);
    if (!cat || cat.active === false) return null;

    let rateTier = null;
    if (cat.baseFare !== undefined && cat.perKm !== undefined) {
      rateTier = cat;
    } else if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
      rateTier = _OFFLINE_AMBULANCE_FALLBACK_RATES[cat.id] || { baseFare: 3000, perKm: 35 };
    }

    let total = null;
    let discount = 0;
    let netPayable = null;
    if (rateTier) {
      const intercityRules = this.config.intercity || DEFAULT_PRICING_CONFIG.intercity;
      const calc = this._computeDistanceTierFare(rateTier, { ...intercityRules, extraKmEnabled: true }, distance, isRoundTrip, nights);
      total = calc.total;
      discount = this._computePromoDiscount(total, promoCode);
      netPayable = Math.max(0, total - discount);
    }

    return {
      service: 'Ambulance Service',
      categoryId: cat.id,
      category: cat.name,
      total,
      discount,
      vat: 0,
      netPayable,
      hideBreakdown: true
    };
  }

  // 7. Event & Wedding (3-Step Precedence)
  calculateEventWedding(params = {}) {
    const {
      subType = 'wedding_groom',
      rows,
      vehicleRows,
      category,
      quantity = 1,
      pickupLocation,
      dropoffLocation,
      isInsideDhaka: explicitInsideDhaka,
      distance: rawDistance,
      distanceKm,
      isRoundTrip = false,
      nights = 0,
      is10Hour = false,
      extraHours = 0,
      decorationTier = 'none',
      promoCode
    } = params;

    const distance = Number(rawDistance ?? distanceKm ?? 0) || 0;
    const ew = this.config.eventWedding || DEFAULT_PRICING_CONFIG.eventWedding;
    const activeRows = Array.isArray(rows) && rows.length > 0
      ? rows
      : (Array.isArray(vehicleRows) && vehicleRows.length > 0
        ? vehicleRows
        : [{ category: category || 'sedan_economy', quantity: Number(quantity) || 1 }]);

    const totalCars = activeRows.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
    const isInsideDhaka = this.isInsideDhaka(pickupLocation, dropoffLocation, explicitInsideDhaka);

    // Step 1: 2+ Cars -> Manual quote required, hide price
    if (totalCars >= 2) {
      return {
        service: 'Event & Wedding',
        subType,
        isInsideDhaka,
        totalCars,
        quoteRequired: true,
        hidePrice: true,
        total: null,
        carFare: null,
        decorationCharge: 0,
        advanceAmount: null,
        driverBalance: null,
        discount: 0,
        vat: 0,
        netPayable: null,
        message: 'Our representative will contact you very soon.'
      };
    }

    const decTier = String(decorationTier || 'none').toLowerCase().trim();
    const rowCat = this._normalizeCategory(activeRows[0]?.category || category || 'sedan_economy');
    let rawCarFare = 0;
    let pricingSource = '';
    let eventHourlyBreakdown = null;

    // Step 2: Outside Dhaka -> Intercity rates, no decoration
    if (!isInsideDhaka) {
      const intercityCfg = this.config.intercity || DEFAULT_PRICING_CONFIG.intercity;
      const tiers = intercityCfg.tiers || [];
      const tier = tiers.find(t => t.id === rowCat && t.active !== false) || tiers.find(t => t.id === rowCat) || tiers[0];
      const calc = this._computeDistanceTierFare(tier, intercityCfg, distance, isRoundTrip, nights);
      rawCarFare = calc.total;
      pricingSource = 'intercity_outside_dhaka';
    } else if (subType === 'event') {
      // Step 3a: Event inside Dhaka -> Hourly table
      const hCfg = ew.eventInsideDhakaHourly || this.config.hourly;
      const cats = hCfg.categories || [];
      const cat = cats.find(c => c.id === rowCat && c.active !== false) || cats.find(c => c.id === rowCat) || cats[0];
      const base = is10Hour ? cat.rate10h : cat.rate4h;
      const extraHoursRounded = Math.ceil(Math.max(0, Number(extraHours) || 0));
      const extraHourCharge = extraHoursRounded * (cat.extraHour || 350);
      const includedDist = hCfg.includedDistance ?? 40;
      const extraKm = distance > includedDist ? distance - includedDist : 0;
      const extraKmCharge = extraKm * (cat.extraKm || 15);
      rawCarFare = base + extraHourCharge + extraKmCharge;
      pricingSource = 'event_inside_dhaka_hourly';
      eventHourlyBreakdown = {
        baseFare: base,
        includedDistance: includedDist,
        extraHours: extraHoursRounded,
        extraHourCharge,
        extraKm,
        extraKmCharge
      };
    } else {
      // Step 3b: Groom / Guest inside Dhaka -> Groom / Guest rate tables
      const tableCfg = subType === 'wedding_groom' ? ew.groomInsideDhaka : ew.guestInsideDhaka;
      const tiers = tableCfg?.tiers || this.config.intercity.tiers;
      const tier = tiers.find(t => t.id === rowCat && t.active !== false) || tiers.find(t => t.id === rowCat) || tiers[0];
      const calc = this._computeDistanceTierFare(tier, tableCfg || this.config.intercity, distance, isRoundTrip, nights);
      rawCarFare = calc.total;
      pricingSource = subType === 'wedding_groom' ? 'groom_inside_dhaka' : 'guest_inside_dhaka';
    }

    const discount = this._computePromoDiscount(rawCarFare, promoCode);
    const carFare = Math.max(0, rawCarFare - discount);
    const validDecTier = (subType === 'wedding_groom' && isInsideDhaka && (decTier === 'standard' || decTier === 'premium')) ? decTier : 'none';
    const decorationCharge = validDecTier !== 'none' ? Number(ew.decoration?.[validDecTier] || 0) : 0;

    const carAdvancePercent = Number(ew.carAdvancePercent ?? 25);
    const carAdvance = Math.round(carFare * (carAdvancePercent / 100));
    const advanceAmount = carAdvance + decorationCharge;
    const driverBalance = Math.max(0, carFare - carAdvance);
    const total = carFare + decorationCharge;

    return {
      service: 'Event & Wedding',
      subType,
      category: rowCat,
      isInsideDhaka,
      totalCars: 1,
      quoteRequired: false,
      hidePrice: false,
      pricingSource,
      ...(eventHourlyBreakdown || {}),
      rawCarFare,
      carFare,
      decorationTier: validDecTier,
      decorationCharge,
      carAdvancePercent,
      carAdvance,
      advanceAmount,
      driverBalance,
      total,
      discount,
      vat: 0,
      netPayable: total
    };
  }
}

window.PricingEngine = new RownaaPricingEngine();
