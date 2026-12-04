// =========================================================
// ADMIN PRICING LOGIC (Aligned with Rownaa Complete Pricing Specification)
// Live admin configuration with instant persistence & multi-page sync
// =========================================================

function _escPricingHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>'"]/g, t => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[t] || t));
}

function _numOrDefault(raw, fallback) {
  const v = parseFloat(raw);
  return Number.isFinite(v) ? v : fallback;
}

function _intOrDefault(raw, fallback) {
  const v = parseInt(raw, 10);
  return Number.isFinite(v) ? v : fallback;
}

function switchPricingTab(tabId, el) {
  document.querySelectorAll('#pricing-tabs .pt-item').forEach(t => t.classList.remove('active'));
  if (el) el.classList.add('active');

  document.querySelectorAll('.pricing-sec').forEach(s => s.style.display = 'none');
  const target = document.getElementById('pricing-' + tabId);
  if (target) target.style.display = 'block';
}

function _ensureAdminDefaults(config) {
  const defaults = (typeof DEFAULT_PRICING_CONFIG !== 'undefined')
    ? DEFAULT_PRICING_CONFIG
    : (window.PricingEngine ? window.PricingEngine.config : {});
  if (!config.ambulance) {
    config.ambulance = JSON.parse(JSON.stringify(defaults.ambulance || { roundTripUsesIntercityRules: true, categories: [] }));
  }
  if (!Array.isArray(config.ambulance.categories)) {
    config.ambulance.categories = JSON.parse(JSON.stringify(defaults.ambulance?.categories || []));
  }
  if (!config.eventWedding) {
    config.eventWedding = JSON.parse(JSON.stringify(defaults.eventWedding || {}));
  }
  const defEw = defaults.eventWedding || {};
  if (!config.eventWedding.decoration) {
    config.eventWedding.decoration = JSON.parse(JSON.stringify(defEw.decoration || { standard: 1500, premium: 3500 }));
  }
  if (!Array.isArray(config.eventWedding.insideDhakaAreas)) {
    config.eventWedding.insideDhakaAreas = JSON.parse(JSON.stringify(defEw.insideDhakaAreas || []));
  }
  if (!config.eventWedding.groomInsideDhaka) {
    config.eventWedding.groomInsideDhaka = JSON.parse(JSON.stringify(defEw.groomInsideDhaka || { tiers: [] }));
  }
  if (!config.eventWedding.guestInsideDhaka) {
    config.eventWedding.guestInsideDhaka = JSON.parse(JSON.stringify(defEw.guestInsideDhaka || { tiers: [] }));
  }
  if (!config.eventWedding.eventInsideDhakaHourly) {
    config.eventWedding.eventInsideDhakaHourly = JSON.parse(JSON.stringify(defEw.eventInsideDhakaHourly || { includedDistance: 40, categories: [] }));
  }
  return config;
}

async function renderPricingAdmin() {
  const rawConfig = await getPricingConfig();
  if (!rawConfig) return;
  const config = _ensureAdminDefaults(rawConfig);

  // 1. Render Hourly
  const tBodyHourlyGlobals = document.getElementById('tb-hourly-globals');
  if (tBodyHourlyGlobals) {
    tBodyHourlyGlobals.innerHTML = `
      <div class="ig-item">
        <span class="ig-lbl">Included Package Distance (KM)</span>
        <input type="number" class="f-input" id="hourly-inc-dist" aria-label="Included Package Distance KM" value="${config.hourly.includedDistance ?? 40}">
      </div>
      <div class="ig-item">
        <span class="ig-lbl">Rounding Policy</span>
        <input type="text" class="f-input" aria-label="Rounding Policy" value="Round up to nearest hour" disabled style="opacity:0.75">
      </div>
    `;
  }

  const tBodyHourly = document.getElementById('tb-hourly');
  if (tBodyHourly && config.hourly?.categories) {
    tBodyHourly.innerHTML = config.hourly.categories.map(c => {
      const safeId = _escPricingHtml(c.id);
      const safeName = _escPricingHtml(c.name);
      return `
      <tr>
        <td style="font-weight:600">${safeName}</td>
        <td><span class="badge" style="background:rgba(255,255,255,0.08);padding:4px 8px;border-radius:4px">${Number(c.seats) || 4} seats</span></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeName} 4h Rate" data-cat="${safeId}" data-field="rate4h" value="${c.rate4h ?? 0}" style="min-width:100px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeName} 10h Rate" data-cat="${safeId}" data-field="rate10h" value="${c.rate10h ?? 0}" style="min-width:100px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeName} Extra Hour" data-cat="${safeId}" data-field="extraHour" value="${c.extraHour ?? 0}" style="min-width:96px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeName} Extra KM" data-cat="${safeId}" data-field="extraKm" value="${c.extraKm ?? 0}" style="min-width:96px;width:100%;"></td>
        <td><div class="toggle-switch ${c.active ? 'on' : ''}" data-toggle-hourly="${safeId}"></div></td>
      </tr>
    `;
    }).join('');
    tBodyHourly.querySelectorAll('[data-toggle-hourly]').forEach(btn => {
      btn.addEventListener('click', () => toggleCat('hourly', btn.dataset.toggleHourly, btn));
    });
  }

  // 2. Render Intercity
  const tBodyIntercity = document.getElementById('tb-intercity');
  if (tBodyIntercity && config.intercity?.tiers) {
    tBodyIntercity.innerHTML = config.intercity.tiers.map(t => {
      const safeId = _escPricingHtml(t.id);
      const safeName = _escPricingHtml(t.name);
      return `
      <tr>
        <td style="font-weight:600">${safeName}</td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeName} Base Fare" data-tier="${safeId}" data-field="baseFare" value="${t.baseFare ?? 0}" style="min-width:110px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeName} Per KM" data-tier="${safeId}" data-field="perKm" value="${t.perKm ?? 0}" style="min-width:96px;width:100%;"></td>
        <td><div class="toggle-switch ${t.active ? 'on' : ''}" data-toggle-tier="${safeId}"></div></td>
      </tr>
    `;
    }).join('');
    tBodyIntercity.querySelectorAll('[data-toggle-tier]').forEach(btn => {
      btn.addEventListener('click', () => toggleTier(btn.dataset.toggleTier, btn));
    });

    const interGlobals = document.getElementById('tb-intercity-globals');
    if (interGlobals) {
      interGlobals.innerHTML = `
        <div class="ig-item">
          <span class="ig-lbl">Extra KM Rate (Tk/km)</span>
          <input type="number" class="f-input" id="ic-extrakm" aria-label="Intercity Extra KM Rate" value="${config.intercity.extraKmRate ?? 40}">
        </div>
        <div class="ig-item">
          <span class="ig-lbl">Same-Day Return Surcharge (%)</span>
          <input type="number" class="f-input" id="ic-sameday" aria-label="Intercity Same-Day Return Surcharge" value="${config.intercity.sameDayReturnChargePercent ?? 50}">
        </div>
        <div class="ig-item">
          <span class="ig-lbl">Max Same-Day Distance (km, one-way)</span>
          <input type="number" class="f-input" id="ic-maxdist" aria-label="Intercity Max Same-Day Distance" value="${config.intercity.maxSameDayDistance ?? 250}">
        </div>
        <div class="ig-item">
          <span class="ig-lbl">Daily Waiting Charge (Tk/night)</span>
          <input type="number" class="f-input" id="ic-wait" aria-label="Intercity Daily Waiting Charge" value="${config.intercity.dailyWaitingCharge ?? 2000}">
        </div>
      `;
    }
  }

  // 3. Render Corporate (Fixed Daily Rate Model)
  const tBodyCorporate = document.getElementById('tb-corporate');
  if (tBodyCorporate && config.corporate?.rates) {
    const corpGlobals = document.getElementById('tb-corporate-globals');
    if (corpGlobals) {
      corpGlobals.innerHTML = `
        <div class="ig-item">
          <span class="ig-lbl">Max Direct Booking Allowed (Days)</span>
          <input type="number" class="f-input" id="corp-max-days" aria-label="Max Direct Booking Days" value="${config.corporate.maxBookingDays ?? 30}">
        </div>
        <div class="ig-item">
          <span class="ig-lbl">Model Type</span>
          <input type="text" class="f-input" aria-label="Corporate Model Type" value="Fixed Daily Rate Model (Admin Set)" disabled style="opacity:0.75">
        </div>
      `;
    }

    const cats = Object.keys(config.corporate.rates);
    tBodyCorporate.innerHTML = cats.map(cat => {
      const vals = config.corporate.rates[cat];
      const safeCat = _escPricingHtml(cat);
      const catLabel = _escPricingHtml(cat.replace(/_/g, ' ').toUpperCase());
      return `
        <tr>
          <td style="font-weight:600">${catLabel}</td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="${catLabel} 1-6 Days" data-cat="${safeCat}" data-idx="0" value="${vals[0] ?? 0}" style="min-width:110px;width:100%;"></td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="${catLabel} 7-14 Days" data-cat="${safeCat}" data-idx="1" value="${vals[1] ?? 0}" style="min-width:110px;width:100%;"></td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="${catLabel} 15-29 Days" data-cat="${safeCat}" data-idx="2" value="${vals[2] ?? 0}" style="min-width:110px;width:100%;"></td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="${catLabel} 30+ Days" data-cat="${safeCat}" data-idx="3" value="${vals[3] ?? 0}" style="min-width:110px;width:100%;"></td>
        </tr>
      `;
    }).join('');
  }

  // 4. Render Airport (8 Distance Zones)
  const tBodyAirport = document.getElementById('tb-airport');
  if (tBodyAirport && config.airport?.zones) {
    tBodyAirport.innerHTML = config.airport.zones.map(z => {
      const safeZId = _escPricingHtml(z.id);
      const safeZName = _escPricingHtml(z.name);
      return `
      <tr>
        <td style="font-weight:600;font-size:0.85rem">${safeZName}</td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeZName} Sedan Economy" data-zone="${safeZId}" data-cat="sedan_economy" value="${z.rates?.sedan_economy ?? 0}" style="min-width:94px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeZName} Sedan Standard" data-zone="${safeZId}" data-cat="sedan_standard" value="${z.rates?.sedan_standard ?? 0}" style="min-width:94px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeZName} Sedan Premium" data-zone="${safeZId}" data-cat="sedan_premium" value="${z.rates?.sedan_premium ?? 0}" style="min-width:94px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeZName} Noah" data-zone="${safeZId}" data-cat="noah" value="${z.rates?.noah ?? 0}" style="min-width:94px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeZName} HiAce" data-zone="${safeZId}" data-cat="hiace" value="${z.rates?.hiace ?? 0}" style="min-width:94px;width:100%;"></td>
      </tr>
    `;
    }).join('');

    const airSurcharges = document.getElementById('tb-airport-surcharges');
    if (airSurcharges) {
      airSurcharges.innerHTML = `
        <div class="ig-item">
          <span class="ig-lbl">Free Wait (Send-off) (mins)</span>
          <input type="number" class="f-input" id="air-free-send" aria-label="Free Wait Send-off" value="${config.airport.freeWaitSendOff ?? 30}">
        </div>
        <div class="ig-item">
          <span class="ig-lbl">Free Wait (Dom Receive) (mins)</span>
          <input type="number" class="f-input" id="air-free-dom" aria-label="Free Wait Domestic Receive" value="${config.airport.freeWaitReceiveDom ?? 30}">
        </div>
        <div class="ig-item">
          <span class="ig-lbl">Free Wait (Intl Receive) (mins)</span>
          <input type="number" class="f-input" id="air-free-int" aria-label="Free Wait International Receive" value="${config.airport.freeWaitReceiveInt ?? 60}">
        </div>
        <div class="ig-item">
          <span class="ig-lbl">Hourly Wait Charge (Tk/hr)</span>
          <input type="number" class="f-input" id="air-wait" aria-label="Hourly Wait Charge" value="${config.airport.hourlyWaitCharge ?? 150}">
        </div>
        <div class="ig-item">
          <span class="ig-lbl">Round Trip Surcharge (Tk)</span>
          <input type="number" class="f-input" id="air-round" aria-label="Round Trip Surcharge" value="${config.airport.roundTripSurcharge ?? 500}">
        </div>
        <div class="ig-item">
          <span class="ig-lbl">Late Night Surcharge (1AM-5AM) (Tk)</span>
          <input type="number" class="f-input" id="air-late" aria-label="Late Night Surcharge" value="${config.airport.lateNightSurcharge ?? 300}">
        </div>
      `;
    }
  }

  // 5. Render Tour
  const tBodyTour = document.getElementById('tb-tour');
  if (tBodyTour && config.tour?.routes) {
    tBodyTour.innerHTML = config.tour.routes.map(r => {
      const safeRId = _escPricingHtml(r.id);
      const safeRName = _escPricingHtml(r.name);
      return `
      <tr>
        <td><input type="text" class="f-input pricing-cell-input" aria-label="Tour Route Name" data-route="${safeRId}" data-field="name" value="${safeRName}" style="min-width:200px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="Tour Days" data-route="${safeRId}" data-field="days" value="${r.days ?? 1}" style="min-width:78px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeRName} Sedan Economy" data-route="${safeRId}" data-cat="sedan_economy" value="${r.rates?.sedan_economy ?? 0}" style="min-width:96px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeRName} Sedan Standard" data-route="${safeRId}" data-cat="sedan_standard" value="${r.rates?.sedan_standard ?? 0}" style="min-width:96px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeRName} Sedan Premium" data-route="${safeRId}" data-cat="sedan_premium" value="${r.rates?.sedan_premium ?? 0}" style="min-width:96px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeRName} Noah" data-route="${safeRId}" data-cat="noah" value="${r.rates?.noah ?? 0}" style="min-width:96px;width:100%;"></td>
        <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeRName} HiAce" data-route="${safeRId}" data-cat="hiace" value="${r.rates?.hiace ?? 0}" style="min-width:96px;width:100%;"></td>
      </tr>
    `;
    }).join('');
  }

  // 6. Render Ambulance
  renderAmbulanceAdmin(config);

  // 7. Render Event & Wedding
  renderEventWeddingAdmin(config);
}

function renderAmbulanceAdmin(config) {
  const tBodyAmb = document.getElementById('tb-ambulance');
  if (tBodyAmb && config.ambulance?.categories) {
    tBodyAmb.innerHTML = config.ambulance.categories.map(c => {
      const isActive = c.active !== false;
      const safeId = _escPricingHtml(c.id);
      const safeName = _escPricingHtml(c.name);
      return `
        <tr>
          <td style="font-weight:600">
            ${safeName}
            <div style="font-size:0.72rem;color:var(--text-tertiary,#888);font-weight:400;">ID: ${safeId}</div>
          </td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeName} Base Fare" data-amb-id="${safeId}" data-field="baseFare" value="${c.baseFare ?? 0}" style="min-width:110px;width:100%;"></td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="${safeName} Per KM Rate" data-amb-id="${safeId}" data-field="perKm" value="${c.perKm ?? 0}" style="min-width:100px;width:100%;"></td>
          <td>
            <button type="button" role="switch" aria-checked="${isActive}" aria-label="Toggle ${safeName}" class="toggle-switch ${isActive ? 'on' : ''}" data-toggle-amb="${safeId}"></button>
          </td>
        </tr>
      `;
    }).join('');
    tBodyAmb.querySelectorAll('[data-toggle-amb]').forEach(btn => {
      btn.addEventListener('click', () => toggleAmbulanceCategory(btn.dataset.toggleAmb, btn));
    });
  }

  const ambGlobals = document.getElementById('tb-ambulance-globals');
  if (ambGlobals) {
    const ic = config.intercity || {};
    ambGlobals.innerHTML = `
      <div class="ig-item">
        <span class="ig-lbl">Round-Trip Rule Source</span>
        <input type="text" class="f-input" aria-label="Round-Trip Rule Source" value="Linked to Intercity Round-Trip Rules" disabled style="opacity:0.8">
      </div>
      <div class="ig-item">
        <span class="ig-lbl">Same-Day Return Surcharge (%)</span>
        <input type="text" class="f-input" aria-label="Ambulance Same-Day Return Surcharge" value="${_escPricingHtml(ic.sameDayReturnChargePercent ?? 50)}% (≤ ${_escPricingHtml(ic.maxSameDayDistance ?? 250)} km)" disabled style="opacity:0.8">
      </div>
      <div class="ig-item">
        <span class="ig-lbl">Max Same-Day Distance (km)</span>
        <input type="text" class="f-input" aria-label="Ambulance Max Same-Day Distance" value="${_escPricingHtml(ic.maxSameDayDistance ?? 250)} km" disabled style="opacity:0.8">
      </div>
      <div class="ig-item">
        <span class="ig-lbl">Daily Waiting Charge (Tk/night)</span>
        <input type="text" class="f-input" aria-label="Ambulance Daily Waiting Charge" value="৳${_escPricingHtml(ic.dailyWaitingCharge ?? 2000)} / night" disabled style="opacity:0.8">
      </div>
    `;
  }
}

function renderEventWeddingAdmin(config) {
  const ew = config.eventWedding || {};

  const ewGlobals = document.getElementById('tb-ew-globals');
  if (ewGlobals) {
    const areasStr = Array.isArray(ew.insideDhakaAreas) ? ew.insideDhakaAreas.join(', ') : '';
    ewGlobals.innerHTML = `
      <div class="ig-item">
        <span class="ig-lbl">Car Advance (%)</span>
        <input type="number" class="f-input" id="ew-advance-pct" aria-label="Event Wedding Car Advance Percent" min="0" max="100" value="${ew.carAdvancePercent ?? 25}">
      </div>
      <div class="ig-item">
        <span class="ig-lbl">Standard Decoration (Tk)</span>
        <input type="number" class="f-input" id="ew-dec-standard" aria-label="Standard Decoration Price" min="0" value="${ew.decoration?.standard ?? 1500}">
      </div>
      <div class="ig-item">
        <span class="ig-lbl">Premium Decoration (Tk)</span>
        <input type="number" class="f-input" id="ew-dec-premium" aria-label="Premium Decoration Price" min="0" value="${ew.decoration?.premium ?? 3500}">
      </div>
      <div class="ig-item" style="grid-column: 1 / -1;">
        <span class="ig-lbl">Inside-Dhaka Areas (comma-separated)</span>
        <input type="text" class="f-input" id="ew-inside-areas" aria-label="Inside Dhaka Areas" value="${_escPricingHtml(areasStr)}">
      </div>
    `;
  }

  // Groom Inside Dhaka
  const groomCfg = ew.groomInsideDhaka || {};
  _syncOrRenderEwDistanceGlobals('groom', groomCfg, 'tb-ew-groom');
  const tBodyGroom = document.getElementById('tb-ew-groom');
  if (tBodyGroom && Array.isArray(groomCfg.tiers)) {
    tBodyGroom.innerHTML = groomCfg.tiers.map(t => {
      const isActive = t.active !== false;
      const safeId = _escPricingHtml(t.id);
      const safeName = _escPricingHtml(t.name);
      return `
        <tr>
          <td style="font-weight:600">${safeName}</td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="Groom ${safeName} Base Fare" data-ew-section="groomInsideDhaka" data-tier="${safeId}" data-field="baseFare" value="${t.baseFare ?? 0}" style="min-width:110px;width:100%;"></td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="Groom ${safeName} Per KM" data-ew-section="groomInsideDhaka" data-tier="${safeId}" data-field="perKm" value="${t.perKm ?? 0}" style="min-width:96px;width:100%;"></td>
          <td><button type="button" role="switch" aria-checked="${isActive}" aria-label="Toggle Groom ${safeName}" class="toggle-switch ${isActive ? 'on' : ''}" data-toggle-ew-section="groomInsideDhaka" data-toggle-ew-id="${safeId}"></button></td>
        </tr>
      `;
    }).join('');
    tBodyGroom.querySelectorAll('[data-toggle-ew-id]').forEach(btn => {
      btn.addEventListener('click', () => toggleEwTier(btn.dataset.toggleEwSection, btn.dataset.toggleEwId, btn));
    });
  }

  // Guest Inside Dhaka
  const guestCfg = ew.guestInsideDhaka || {};
  _syncOrRenderEwDistanceGlobals('guest', guestCfg, 'tb-ew-guest');
  const tBodyGuest = document.getElementById('tb-ew-guest');
  if (tBodyGuest && Array.isArray(guestCfg.tiers)) {
    tBodyGuest.innerHTML = guestCfg.tiers.map(t => {
      const isActive = t.active !== false;
      const safeId = _escPricingHtml(t.id);
      const safeName = _escPricingHtml(t.name);
      return `
        <tr>
          <td style="font-weight:600">${safeName}</td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="Guest ${safeName} Base Fare" data-ew-section="guestInsideDhaka" data-tier="${safeId}" data-field="baseFare" value="${t.baseFare ?? 0}" style="min-width:110px;width:100%;"></td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="Guest ${safeName} Per KM" data-ew-section="guestInsideDhaka" data-tier="${safeId}" data-field="perKm" value="${t.perKm ?? 0}" style="min-width:96px;width:100%;"></td>
          <td><button type="button" role="switch" aria-checked="${isActive}" aria-label="Toggle Guest ${safeName}" class="toggle-switch ${isActive ? 'on' : ''}" data-toggle-ew-section="guestInsideDhaka" data-toggle-ew-id="${safeId}"></button></td>
        </tr>
      `;
    }).join('');
    tBodyGuest.querySelectorAll('[data-toggle-ew-id]').forEach(btn => {
      btn.addEventListener('click', () => toggleEwTier(btn.dataset.toggleEwSection, btn.dataset.toggleEwId, btn));
    });
  }

  // Event Inside Dhaka Hourly
  const eventCfg = ew.eventInsideDhakaHourly || {};
  const incDistEl = document.getElementById('ew-event-inc-dist');
  if (incDistEl) {
    incDistEl.value = eventCfg.includedDistance ?? 40;
  } else {
    const tBodyEv = document.getElementById('tb-ew-event');
    const wrapper = tBodyEv ? tBodyEv.closest('.table-wrapper') : null;
    if (wrapper && !document.getElementById('tb-ew-event-globals')) {
      const div = document.createElement('div');
      div.className = 'info-grid';
      div.id = 'tb-ew-event-globals';
      div.style.marginBottom = '16px';
      div.innerHTML = `
        <div class="ig-item">
          <span class="ig-lbl">Event Included Package Distance (KM)</span>
          <input type="number" class="f-input" id="ew-event-inc-dist" aria-label="Event Included Distance KM" value="${eventCfg.includedDistance ?? 40}">
        </div>
      `;
      wrapper.parentNode.insertBefore(div, wrapper);
    } else if (document.getElementById('ew-event-inc-dist')) {
      document.getElementById('ew-event-inc-dist').value = eventCfg.includedDistance ?? 40;
    }
  }

  const tBodyEvent = document.getElementById('tb-ew-event');
  if (tBodyEvent && Array.isArray(eventCfg.categories)) {
    tBodyEvent.innerHTML = eventCfg.categories.map(c => {
      const isActive = c.active !== false;
      const safeId = _escPricingHtml(c.id);
      const safeName = _escPricingHtml(c.name);
      return `
        <tr>
          <td style="font-weight:600">${safeName}</td>
          <td><span class="badge" style="background:rgba(255,255,255,0.08);padding:4px 8px;border-radius:4px">${Number(c.seats) || 4} seats</span></td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="Event ${safeName} 4h Rate" data-ew-section="eventInsideDhakaHourly" data-cat="${safeId}" data-field="rate4h" value="${c.rate4h ?? 0}" style="min-width:100px;width:100%;"></td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="Event ${safeName} 10h Rate" data-ew-section="eventInsideDhakaHourly" data-cat="${safeId}" data-field="rate10h" value="${c.rate10h ?? 0}" style="min-width:100px;width:100%;"></td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="Event ${safeName} Extra Hour" data-ew-section="eventInsideDhakaHourly" data-cat="${safeId}" data-field="extraHour" value="${c.extraHour ?? 0}" style="min-width:96px;width:100%;"></td>
          <td><input type="number" class="f-input pricing-cell-input" aria-label="Event ${safeName} Extra KM" data-ew-section="eventInsideDhakaHourly" data-cat="${safeId}" data-field="extraKm" value="${c.extraKm ?? 0}" style="min-width:96px;width:100%;"></td>
          <td><button type="button" role="switch" aria-checked="${isActive}" aria-label="Toggle Event ${safeName}" class="toggle-switch ${isActive ? 'on' : ''}" data-toggle-ew-section="eventInsideDhakaHourly" data-toggle-ew-id="${safeId}"></button></td>
        </tr>
      `;
    }).join('');
    tBodyEvent.querySelectorAll('[data-toggle-ew-id]').forEach(btn => {
      btn.addEventListener('click', () => toggleEwTier(btn.dataset.toggleEwSection, btn.dataset.toggleEwId, btn));
    });
  }
}

function _syncOrRenderEwDistanceGlobals(prefix, cfg, tbodyId) {
  const safePrefix = _escPricingHtml(prefix);
  const samedayEl = document.getElementById(`ew-${prefix}-sameday`);
  const maxdistEl = document.getElementById(`ew-${prefix}-maxdist`);
  const waitEl = document.getElementById(`ew-${prefix}-wait`);
  const extrakmEl = document.getElementById(`ew-${prefix}-extrakm`);

  if (samedayEl && maxdistEl && waitEl && extrakmEl) {
    samedayEl.value = cfg.sameDayReturnChargePercent ?? 50;
    maxdistEl.value = cfg.maxSameDayDistance ?? 250;
    waitEl.value = cfg.dailyWaitingCharge ?? 2000;
    if (extrakmEl.type === 'checkbox') {
      extrakmEl.checked = cfg.extraKmEnabled !== false;
    } else {
      extrakmEl.value = cfg.extraKmEnabled === false ? 'false' : 'true';
    }
    return;
  }

  const globalsContainer = document.getElementById(`tb-ew-${prefix}-globals`);
  const html = `
    <div class="ig-item">
      <span class="ig-lbl">Same-Day Return Charge (%)</span>
      <input type="number" class="f-input" id="ew-${safePrefix}-sameday" aria-label="${safePrefix} Same-Day Return Charge Percent" value="${cfg.sameDayReturnChargePercent ?? 50}">
    </div>
    <div class="ig-item">
      <span class="ig-lbl">Max Same-Day Distance (km)</span>
      <input type="number" class="f-input" id="ew-${safePrefix}-maxdist" aria-label="${safePrefix} Max Same-Day Distance" value="${cfg.maxSameDayDistance ?? 250}">
    </div>
    <div class="ig-item">
      <span class="ig-lbl">Daily Waiting Charge (Tk/night)</span>
      <input type="number" class="f-input" id="ew-${safePrefix}-wait" aria-label="${safePrefix} Daily Waiting Charge" value="${cfg.dailyWaitingCharge ?? 2000}">
    </div>
    <div class="ig-item">
      <span class="ig-lbl">Extra KM Charge Enabled</span>
      <select class="f-input" id="ew-${safePrefix}-extrakm" aria-label="${safePrefix} Extra KM Enabled">
        <option value="true" ${cfg.extraKmEnabled !== false ? 'selected' : ''}>Enabled</option>
        <option value="false" ${cfg.extraKmEnabled === false ? 'selected' : ''}>Disabled</option>
      </select>
    </div>
  `;

  if (globalsContainer) {
    globalsContainer.innerHTML = html;
  } else {
    const tbody = document.getElementById(tbodyId);
    const wrapper = tbody ? tbody.closest('.table-wrapper') : null;
    if (wrapper) {
      const div = document.createElement('div');
      div.className = 'info-grid';
      div.id = `tb-ew-${prefix}-globals`;
      div.style.marginBottom = '16px';
      div.innerHTML = html;
      wrapper.parentNode.insertBefore(div, wrapper);
    }
  }
}

async function _commitPricingSave(config, successMsg) {
  const saved = await savePricingConfig(config);
  if (!saved) {
    alert(window.lastPricingSaveError || 'Failed to save pricing configuration to server.');
    return false;
  }
  if (successMsg) alert(successMsg);
  return true;
}

async function toggleCat(type, id, el) {
  const config = await getPricingConfig();
  let cat = null;
  if (type === 'hourly' && config.hourly?.categories) {
    cat = config.hourly.categories.find(c => c.id === id);
    if (cat) cat.active = !cat.active;
  }
  const saved = await savePricingConfig(config);
  if (!saved) {
    if (cat) cat.active = !cat.active;
    alert(window.lastPricingSaveError || 'Failed to update category state.');
    return;
  }
  if (el && cat) el.classList.toggle('on', Boolean(cat.active));
}

async function toggleTier(id, el) {
  const config = await getPricingConfig();
  let tier = null;
  if (config.intercity?.tiers) {
    tier = config.intercity.tiers.find(t => t.id === id);
    if (tier) tier.active = !tier.active;
  }
  const saved = await savePricingConfig(config);
  if (!saved) {
    if (tier) tier.active = !tier.active;
    alert(window.lastPricingSaveError || 'Failed to update tier state.');
    return;
  }
  if (el && tier) el.classList.toggle('on', Boolean(tier.active));
}

async function toggleAmbulanceCategory(id, el) {
  const config = _ensureAdminDefaults(await getPricingConfig());
  const cat = config.ambulance.categories.find(c => c.id === id);
  if (cat) {
    const prev = cat.active !== false;
    cat.active = !prev;
    const saved = await savePricingConfig(config);
    if (!saved) {
      cat.active = prev;
      alert(window.lastPricingSaveError || 'Failed to update ambulance category.');
      return;
    }
    if (el) {
      el.classList.toggle('on', cat.active);
      el.setAttribute('aria-checked', String(cat.active));
    }
  }
}

async function addAmbulanceCategory() {
  const nameInp = document.getElementById('amb-new-name');
  const baseInp = document.getElementById('amb-new-base');
  const perKmInp = document.getElementById('amb-new-perkm');
  const activeInp = document.getElementById('amb-new-active');

  const name = (nameInp?.value || '').trim();
  if (!name) {
    alert('Please enter an Ambulance category name.');
    if (nameInp) nameInp.focus();
    return;
  }

  const baseFare = Math.max(0, _numOrDefault(baseInp?.value, 0));
  const perKm = Math.max(0, _numOrDefault(perKmInp?.value, 0));
  let active = true;
  if (activeInp) {
    if (activeInp.type === 'checkbox') active = Boolean(activeInp.checked);
    else if (activeInp.tagName === 'SELECT') active = activeInp.value !== 'false';
    else if (activeInp.getAttribute('role') === 'switch') active = activeInp.classList.contains('on') || activeInp.getAttribute('aria-checked') === 'true';
  }

  const config = _ensureAdminDefaults(await getPricingConfig());
  const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'custom_ambulance';
  let slug = baseSlug;
  let suffix = 2;
  while (config.ambulance.categories.some(c => c.id === slug)) {
    slug = `${baseSlug}_${suffix++}`;
  }

  config.ambulance.categories.push({
    id: slug,
    name,
    baseFare,
    perKm,
    active,
    defaultEquipment: []
  });

  if (await _commitPricingSave(config)) {
    if (nameInp) nameInp.value = '';
    if (baseInp) baseInp.value = '';
    if (perKmInp) perKmInp.value = '';
    renderPricingAdmin();
  }
}

async function saveAmbulanceRates() {
  const config = _ensureAdminDefaults(await getPricingConfig());
  document.querySelectorAll('#tb-ambulance input[data-amb-id]').forEach(inp => {
    const cat = config.ambulance.categories.find(c => c.id === inp.dataset.ambId);
    if (cat && inp.dataset.field) {
      cat[inp.dataset.field] = Math.max(0, _numOrDefault(inp.value, cat[inp.dataset.field] ?? 0));
    }
  });
  await _commitPricingSave(config, 'Ambulance Rates Saved Successfully!');
}

async function toggleEwTier(sectionKey, id, el) {
  const config = _ensureAdminDefaults(await getPricingConfig());
  const section = config.eventWedding?.[sectionKey];
  const list = section?.tiers || section?.categories || [];
  const item = list.find(x => x.id === id);
  if (item) {
    const prev = item.active !== false;
    item.active = !prev;
    const saved = await savePricingConfig(config);
    if (!saved) {
      item.active = prev;
      alert(window.lastPricingSaveError || 'Failed to update tier status.');
      return;
    }
    if (el) {
      el.classList.toggle('on', item.active);
      el.setAttribute('aria-checked', String(item.active));
    }
  }
}

async function saveEventWeddingRates() {
  const config = _ensureAdminDefaults(await getPricingConfig());
  const ew = config.eventWedding;

  const advEl = document.getElementById('ew-advance-pct');
  if (advEl) ew.carAdvancePercent = Math.min(100, Math.max(0, _numOrDefault(advEl.value, ew.carAdvancePercent ?? 25)));

  const decStdEl = document.getElementById('ew-dec-standard');
  if (decStdEl) ew.decoration.standard = Math.max(0, _numOrDefault(decStdEl.value, ew.decoration.standard ?? 0));

  const decPremEl = document.getElementById('ew-dec-premium');
  if (decPremEl) ew.decoration.premium = Math.max(0, _numOrDefault(decPremEl.value, ew.decoration.premium ?? 0));

  const areasEl = document.getElementById('ew-inside-areas');
  if (areasEl) {
    ew.insideDhakaAreas = areasEl.value
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }

  // Groom & Guest distance globals
  ['groom', 'guest'].forEach(prefix => {
    const targetCfg = prefix === 'groom' ? ew.groomInsideDhaka : ew.guestInsideDhaka;
    const sd = document.getElementById(`ew-${prefix}-sameday`);
    const md = document.getElementById(`ew-${prefix}-maxdist`);
    const wt = document.getElementById(`ew-${prefix}-wait`);
    const ek = document.getElementById(`ew-${prefix}-extrakm`);
    if (sd) targetCfg.sameDayReturnChargePercent = Math.max(0, _numOrDefault(sd.value, targetCfg.sameDayReturnChargePercent ?? 0));
    if (md) targetCfg.maxSameDayDistance = Math.max(0, _numOrDefault(md.value, targetCfg.maxSameDayDistance ?? 0));
    if (wt) targetCfg.dailyWaitingCharge = Math.max(0, _numOrDefault(wt.value, targetCfg.dailyWaitingCharge ?? 0));
    if (ek) {
      targetCfg.extraKmEnabled = ek.type === 'checkbox' ? Boolean(ek.checked) : ek.value !== 'false';
    }
  });

  // Event hourly included distance
  const evInc = document.getElementById('ew-event-inc-dist');
  if (evInc) {
    ew.eventInsideDhakaHourly.includedDistance = Math.max(0, _numOrDefault(evInc.value, ew.eventInsideDhakaHourly.includedDistance ?? 40));
  }

  // Groom tiers
  document.querySelectorAll('#tb-ew-groom input[data-tier]').forEach(inp => {
    const tier = ew.groomInsideDhaka.tiers.find(t => t.id === inp.dataset.tier);
    if (tier && inp.dataset.field) {
      tier[inp.dataset.field] = Math.max(0, _numOrDefault(inp.value, tier[inp.dataset.field] ?? 0));
    }
  });

  // Guest tiers
  document.querySelectorAll('#tb-ew-guest input[data-tier]').forEach(inp => {
    const tier = ew.guestInsideDhaka.tiers.find(t => t.id === inp.dataset.tier);
    if (tier && inp.dataset.field) {
      tier[inp.dataset.field] = Math.max(0, _numOrDefault(inp.value, tier[inp.dataset.field] ?? 0));
    }
  });

  // Event hourly categories
  document.querySelectorAll('#tb-ew-event input[data-cat]').forEach(inp => {
    const cat = ew.eventInsideDhakaHourly.categories.find(c => c.id === inp.dataset.cat);
    if (cat && inp.dataset.field) {
      cat[inp.dataset.field] = Math.max(0, _numOrDefault(inp.value, cat[inp.dataset.field] ?? 0));
    }
  });

  await _commitPricingSave(config, 'Event & Wedding Rates Saved Successfully!');
}

async function saveHourlyRates() {
  const config = await getPricingConfig();
  document.querySelectorAll('#tb-hourly input').forEach(inp => {
    const cat = config.hourly.categories.find(c => c.id === inp.dataset.cat);
    if (cat) {
      cat[inp.dataset.field] = Math.max(0, _numOrDefault(inp.value, cat[inp.dataset.field] ?? 0));
    }
  });

  const distInput = document.getElementById('hourly-inc-dist');
  if (distInput) {
    config.hourly.includedDistance = Math.max(0, _numOrDefault(distInput.value, config.hourly.includedDistance ?? 40));
  }

  await _commitPricingSave(config, 'Hourly Rental Rates & Included Distance Saved Successfully!');
}

async function saveIntercityRates() {
  const config = await getPricingConfig();
  document.querySelectorAll('#tb-intercity input').forEach(inp => {
    const tier = config.intercity.tiers.find(t => t.id === inp.dataset.tier);
    if (tier) {
      tier[inp.dataset.field] = Math.max(0, _numOrDefault(inp.value, tier[inp.dataset.field] ?? 0));
    }
  });

  config.intercity.extraKmRate = Math.max(0, _numOrDefault(document.getElementById('ic-extrakm')?.value, config.intercity.extraKmRate ?? 40));
  config.intercity.sameDayReturnChargePercent = Math.max(0, _numOrDefault(document.getElementById('ic-sameday')?.value, config.intercity.sameDayReturnChargePercent ?? 50));
  config.intercity.maxSameDayDistance = Math.max(0, _numOrDefault(document.getElementById('ic-maxdist')?.value, config.intercity.maxSameDayDistance ?? 250));
  config.intercity.dailyWaitingCharge = Math.max(0, _numOrDefault(document.getElementById('ic-wait')?.value, config.intercity.dailyWaitingCharge ?? 2000));

  await _commitPricingSave(config, 'Intercity Rates & Variables Saved Successfully!');
}

async function saveCorporateRates() {
  const config = await getPricingConfig();
  document.querySelectorAll('#tb-corporate input').forEach(inp => {
    const cat = inp.dataset.cat;
    const idx = parseInt(inp.dataset.idx, 10);
    if (config.corporate.rates[cat]) {
      config.corporate.rates[cat][idx] = Math.max(0, _numOrDefault(inp.value, config.corporate.rates[cat][idx] ?? 0));
    }
  });

  config.corporate.maxBookingDays = Math.max(1, _intOrDefault(document.getElementById('corp-max-days')?.value, config.corporate.maxBookingDays ?? 30));

  await _commitPricingSave(config, 'Corporate Fixed Daily Rates Saved Successfully!');
}

async function saveAirportRates() {
  const config = await getPricingConfig();
  document.querySelectorAll('#tb-airport input').forEach(inp => {
    const zone = config.airport.zones.find(z => z.id === inp.dataset.zone);
    if (zone && zone.rates) {
      zone.rates[inp.dataset.cat] = Math.max(0, _numOrDefault(inp.value, zone.rates[inp.dataset.cat] ?? 0));
    }
  });

  config.airport.freeWaitSendOff = Math.max(0, _numOrDefault(document.getElementById('air-free-send')?.value, config.airport.freeWaitSendOff ?? 30));
  config.airport.freeWaitReceiveDom = Math.max(0, _numOrDefault(document.getElementById('air-free-dom')?.value, config.airport.freeWaitReceiveDom ?? 30));
  config.airport.freeWaitReceiveInt = Math.max(0, _numOrDefault(document.getElementById('air-free-int')?.value, config.airport.freeWaitReceiveInt ?? 60));
  config.airport.hourlyWaitCharge = Math.max(0, _numOrDefault(document.getElementById('air-wait')?.value, config.airport.hourlyWaitCharge ?? 150));
  config.airport.roundTripSurcharge = Math.max(0, _numOrDefault(document.getElementById('air-round')?.value, config.airport.roundTripSurcharge ?? 500));
  config.airport.lateNightSurcharge = Math.max(0, _numOrDefault(document.getElementById('air-late')?.value, config.airport.lateNightSurcharge ?? 300));

  await _commitPricingSave(config, 'Airport Transfer 8-Zone Grid & Surcharges Saved Successfully!');
}

async function saveTourRates() {
  const config = await getPricingConfig();
  document.querySelectorAll('#tb-tour tr').forEach(tr => {
    const inputs = tr.querySelectorAll('input');
    if (inputs.length > 0) {
      const routeId = inputs[0].dataset.route;
      const route = config.tour.routes.find(r => r.id === routeId);
      if (route) {
        inputs.forEach(inp => {
          if (inp.dataset.field === 'name') route.name = inp.value;
          else if (inp.dataset.field === 'days') route.days = Math.max(1, _intOrDefault(inp.value, route.days ?? 1));
          else if (inp.dataset.cat) route.rates[inp.dataset.cat] = Math.max(0, _numOrDefault(inp.value, route.rates[inp.dataset.cat] ?? 0));
        });
      }
    }
  });
  await _commitPricingSave(config, 'Travel & Tour Packages Saved Successfully!');
}

async function addTourRoute() {
  const config = await getPricingConfig();
  const newId = 'route_' + Date.now();
  config.tour.routes.push({
    id: newId,
    name: 'New Custom Package',
    days: 2,
    rates: { sedan_economy: 12000, sedan_standard: 14000, sedan_premium: 16000, noah: 18000, hiace: 20000 }
  });
  if (await _commitPricingSave(config)) {
    renderPricingAdmin();
  }
}

window.switchPricingTab = switchPricingTab;
window.renderPricingAdmin = renderPricingAdmin;
window.toggleCat = toggleCat;
window.toggleTier = toggleTier;
window.toggleAmbulanceCategory = toggleAmbulanceCategory;
window.addAmbulanceCategory = addAmbulanceCategory;
window.saveAmbulanceRates = saveAmbulanceRates;
window.toggleEwTier = toggleEwTier;
window.saveEventWeddingRates = saveEventWeddingRates;
window.saveHourlyRates = saveHourlyRates;
window.saveIntercityRates = saveIntercityRates;
window.saveCorporateRates = saveCorporateRates;
window.saveAirportRates = saveAirportRates;
window.saveTourRates = saveTourRates;
window.addTourRoute = addTourRoute;

document.addEventListener('DOMContentLoaded', () => {
  renderPricingAdmin();
});
