/* ==========================================================================
   ROWNAA INTERACTIVE DHAKA CITY MAP & PHONE LENS SIMULATOR (js/city-lens.js)
   60fps Canvas/SVG Street Fleet, Tap-to-Set-Dropoff & Hold-to-Book Simulation
   ========================================================================== */
(() => {
  document.addEventListener('DOMContentLoaded', () => {
    const section = document.getElementById('rownaa-city-lens');
    const stage = document.getElementById('rn-gr-stage');
    if (!section || !stage) return;

    const DISTRICTS = [
      { name: 'Uttara', x: 0.54, y: 0.22 },
      { name: 'HSIA Airport', x: 0.84, y: 0.18 },
      { name: 'Gulshan 2', x: 0.66, y: 0.54 },
      { name: 'Banani', x: 0.88, y: 0.62 },
      { name: 'Dhanmondi', x: 0.50, y: 0.82 },
      { name: 'Motijheel', x: 0.80, y: 0.90 }
    ];

    const ROADS = ['AIRPORT RD', 'GULSHAN AVE', 'BANANI RD', 'MIRPUR RD', 'DHANMONDI 27', 'MOTIJHEEL'];

    const RIDES = [
      { id: 'sedan', label: 'Sedan', vehicle: 'Toyota Premio', base: 1200, perBlock: 180 },
      { id: 'noah', label: '7-Seater', vehicle: 'Toyota Noah', base: 1850, perBlock: 260 },
      { id: 'suv', label: 'SUV', vehicle: 'Toyota Prado', base: 3200, perBlock: 420 }
    ];

    const LENS_ZOOM = 1.42;
    const PIN_Y = 0.42;
    const CAR_COUNT = 10;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const planWrap = document.getElementById('rn-gr-plan');
    const screenMap = document.getElementById('rn-gr-screen-map');
    const phoneEl = document.getElementById('rn-gr-phone');
    const screenEl = document.getElementById('rn-gr-screen');
    const pageRoutePath = document.getElementById('rn-gr-page-route');
    const pagePreviewPath = document.getElementById('rn-gr-page-preview');
    const lensRoutePath = document.getElementById('rn-gr-lens-route');
    const lensPreviewPath = document.getElementById('rn-gr-lens-preview');
    const pageCar = document.getElementById('rn-gr-page-car');
    const flagEl = document.getElementById('rn-gr-flag');
    const flagNameEl = document.getElementById('rn-gr-flag-name');
    const flagMetaEl = document.getElementById('rn-gr-flag-meta');
    const cursorTag = document.getElementById('rn-gr-cursor-tag');
    const cursorLabel = document.getElementById('rn-gr-cursor-label');

    // UI nodes inside phone
    const pickupDistrictEl = document.getElementById('rn-gr-pickup-district');
    const dropLabelEl = document.getElementById('rn-gr-drop-label');
    const pinChipEl = document.getElementById('rn-gr-pin-chip');
    const sheetContentEl = document.getElementById('rn-gr-sheet-content');

    // Ticker nodes
    const tickerCountEl = document.getElementById('rn-gr-ticker-count');
    const tickerCityEl = document.getElementById('rn-gr-ticker-city');

    let city = null;
    let fleet = null;
    let status = 'idle'; // idle | finding | coming | arrived | trip | dropped
    let selectedRide = 0;
    let dropoff = null;
    let currentDistrict = 'Gulshan 2';
    let lastEtas = [2, 3, 4];
    let lastBlocks = 0;
    let tripMinutes = 0;
    let tripFare = 0;
    let timers = [];

    const clearTimers = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };

    const carSvg = (kind, len = 24) => {
      if (kind === 'suv') {
        return `<svg viewBox="0 0 50 26" width="${len * 1.1}" height="${len * 0.57}" style="transform:translate(-50%,-50%)" fill="none" aria-hidden="true"><rect x="1" y="2" width="48" height="22" rx="6" fill="#1c1917" stroke="#0a6847" stroke-opacity="0.5"/><rect x="14" y="6" width="17" height="14" rx="2.5" fill="#30343b"/><rect x="46" y="4.5" width="2" height="4" rx="1" fill="#55e2a0"/><rect x="46" y="17.5" width="2" height="4" rx="1" fill="#55e2a0"/></svg>`;
      }
      if (kind === 'noah') {
        return `<svg viewBox="0 0 46 24" width="${len * 1.05}" height="${len * 0.56}" style="transform:translate(-50%,-50%)" fill="none" aria-hidden="true"><rect x="1" y="2" width="44" height="20" rx="6" fill="#e7e5e4" stroke="#1c1917" stroke-opacity="0.3"/><rect x="12" y="5.5" width="18" height="13" rx="2.5" fill="#1c1917" fill-opacity="0.82"/><rect x="42" y="4.5" width="2" height="4" rx="1" fill="#0a6847"/><rect x="42" y="15.5" width="2" height="4" rx="1" fill="#0a6847"/></svg>`;
      }
      return `<svg viewBox="0 0 44 24" width="${len}" height="${len * 0.55}" style="transform:translate(-50%,-50%)" fill="none" aria-hidden="true"><rect x="1" y="2" width="42" height="20" rx="8" fill="#ffffff" stroke="#1c1917" stroke-opacity="0.28"/><rect x="14" y="6.5" width="12" height="11" rx="3" fill="#0a6847" fill-opacity="0.2"/><rect x="40" y="4.5" width="2" height="4" rx="1" fill="#0a6847"/><rect x="40" y="15.5" width="2" height="4" rx="1" fill="#0a6847"/></svg>`;
    };

    const createCity = (width, height, spacing) => {
      const angle = (-12 * Math.PI) / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const center = { x: width / 2, y: height * 0.55 };
      const reach = Math.ceil(Math.hypot(width, height) / spacing / 2) + 2;

      const toWorld = (i, j) => ({
        x: center.x + i * spacing * cos - j * spacing * sin,
        y: center.y + i * spacing * sin + j * spacing * cos
      });

      const nearestNode = (x, y) => {
        const dx = x - center.x;
        const dy = y - center.y;
        return {
          i: Math.round((dx * cos + dy * sin) / spacing),
          j: Math.round((-dx * sin + dy * cos) / spacing)
        };
      };

      const inside = (node, margin = spacing) => {
        const p = toWorld(node.i, node.j);
        return p.x > -margin && p.x < width + margin && p.y > -margin && p.y < height + margin;
      };

      const districtAt = (x, y) =>
        DISTRICTS.reduce((best, item) =>
          Math.hypot(item.x * width - x, item.y * height - y) < Math.hypot(best.x * width - x, best.y * height - y)
            ? item
            : best
        ).name;

      return { width, height, spacing, angle: -12, center, reach, toWorld, nearestNode, inside, districtAt };
    };

    const walk = (a, b) => {
      const steps = [];
      const cursor = { ...a };
      while (cursor.i !== b.i) {
        cursor.i += Math.sign(b.i - cursor.i);
        steps.push({ ...cursor });
      }
      while (cursor.j !== b.j) {
        cursor.j += Math.sign(b.j - cursor.j);
        steps.push({ ...cursor });
      }
      return steps;
    };

    const createFleet = (c) => {
      const STEPS = [
        { i: 1, j: 0 },
        { i: -1, j: 0 },
        { i: 0, j: 1 },
        { i: 0, j: -1 }
      ];
      const cars = [];
      const state = { assigned: -1, target: null, left: 0, total: 0, arrived: false };

      const randomNode = () => {
        for (let k = 0; k < 60; k++) {
          const n = {
            i: Math.floor(Math.random() * c.reach * 2) - c.reach,
            j: Math.floor(Math.random() * c.reach * 2) - c.reach
          };
          if (c.inside(n, -c.spacing)) return n;
        }
        return { i: 0, j: 0 };
      };

      for (let k = 0; k < CAR_COUNT; k++) {
        const from = randomNode();
        const step = STEPS[Math.floor(Math.random() * 4)];
        cars.push({
          kind: RIDES[k % RIDES.length].id,
          from,
          to: { i: from.i + step.i, j: from.j + step.j },
          t: Math.random(),
          heading: 0,
          queue: []
        });
      }

      const position = (car) => {
        const a = c.toWorld(car.from.i, car.from.j);
        const b = c.toWorld(car.to.i, car.to.j);
        return { x: a.x + (b.x - a.x) * car.t, y: a.y + (b.y - a.y) * car.t };
      };

      const distance = (car, node) => 1 - car.t + Math.abs(node.i - car.to.i) + Math.abs(node.j - car.to.j);

      const nearest = (node, kind) => {
        let best = { index: -1, blocks: Infinity };
        cars.forEach((car, index) => {
          if (kind && car.kind !== kind) return;
          const b = distance(car, node);
          if (b < best.blocks) best = { index, blocks: b };
        });
        return best;
      };

      const dispatch = (node, kind) => {
        const { index } = nearest(node, kind);
        if (index < 0) return;
        const car = cars[index];
        car.queue = walk(car.to, node);
        state.assigned = index;
        state.target = node;
        state.left = distance(car, node);
        state.total = state.left;
        state.arrived = false;
      };

      const driveTo = (node) => {
        if (state.assigned < 0) return;
        const car = cars[state.assigned];
        car.queue = walk(car.from, node);
        car.to = car.queue.shift() || { ...car.from };
        car.t = 0;
        state.target = node;
        state.arrived = car.from.i === node.i && car.from.j === node.j;
        state.left = distance(car, node);
        state.total = state.left;
      };

      const release = () => {
        if (state.assigned >= 0) cars[state.assigned].queue = [];
        state.assigned = -1;
        state.target = null;
        state.left = 0;
        state.total = 0;
        state.arrived = false;
      };

      const route = () => {
        if (state.assigned < 0 || !state.target) return [];
        const car = cars[state.assigned];
        return [position(car), ...[car.to, ...car.queue].map((n) => c.toWorld(n.i, n.j))];
      };

      const step = (dt) => {
        cars.forEach((car, idx) => {
          const isAssigned = idx === state.assigned;
          if (isAssigned && state.arrived) return;
          let move = (isAssigned ? 2.4 : 0.85) * dt;
          while (move > 0) {
            const rem = 1 - car.t;
            if (move < rem) {
              car.t += move;
              move = 0;
            } else {
              move -= rem;
              car.from = car.to;
              car.t = 0;
              const next = car.queue.shift();
              if (next) car.to = next;
              else if (isAssigned) {
                car.to = { ...car.from };
                state.arrived = true;
                move = 0;
              } else {
                const back = { i: car.from.i - car.to.i, j: car.from.j - car.to.j };
                const opts = STEPS.filter((s) => !(s.i === back.i && s.j === back.j))
                  .map((s) => ({ i: car.to.i + s.i, j: car.to.j + s.j }))
                  .filter((n) => c.inside(n, -c.spacing * 0.5));
                car.to = opts.length ? opts[Math.floor(Math.random() * opts.length)] : { ...car.from };
              }
            }
          }
          if (car.from.i !== car.to.i || car.from.j !== car.to.j) {
            const a = c.toWorld(car.from.i, car.from.j);
            const b = c.toWorld(car.to.i, car.to.j);
            const tgt = Math.atan2(b.y - a.y, b.x - a.x);
            const turn = Math.atan2(Math.sin(tgt - car.heading), Math.cos(tgt - car.heading));
            car.heading += turn * Math.min(1, dt * 10);
          }
        });
        if (state.assigned >= 0 && state.target) {
          state.left = state.arrived ? 0 : distance(cars[state.assigned], state.target);
        }
      };

      return { cars, state, position, nearest, dispatch, driveTo, release, route, step };
    };

    const buildMapSvg = (c, variant) => {
      const app = variant === 'app';
      const far = c.reach * c.spacing;
      const lines = [];
      for (let k = -c.reach; k <= c.reach; k++) lines.push(k);
      const river = `M ${c.width * 0.36} ${c.height * 1.04} C ${c.width * 0.5} ${c.height * 0.74}, ${c.width * 0.6} ${c.height * 0.66}, ${c.width * 0.74} ${c.height * 0.5} S ${c.width * 0.93} ${c.height * 0.12}, ${c.width * 1.04} ${c.height * 0.02}`;

      let streetLines = '';
      lines.forEach((k) => {
        const ave = k % 4 === 0;
        const w = app ? (ave ? c.spacing * 0.32 : c.spacing * 0.2) : ave ? c.spacing * 0.2 : 1;
        const col = app || ave ? '#ffffff' : 'rgba(28,25,23,0.08)';
        streetLines += `<line x1="${k * c.spacing}" x2="${k * c.spacing}" y1="${-far}" y2="${far}" stroke="${col}" stroke-width="${w}" />`;
        streetLines += `<line x1="${-far}" x2="${far}" y1="${k * c.spacing}" y2="${k * c.spacing}" stroke="${col}" stroke-width="${w}" />`;
      });

      let roadLabels = '';
      if (!app) {
        lines
          .filter((k) => k % 4 === 0 && Math.abs(k) < c.reach - 1)
          .forEach((k, idx) => {
            roadLabels += `<text x="${k * c.spacing}" y="${(idx % 2 ? 1.5 : -2.5) * c.spacing}" transform="rotate(-90 ${k * c.spacing} ${(idx % 2 ? 1.5 : -2.5) * c.spacing})" text-anchor="middle" font-size="${c.spacing * 0.17}" font-weight="600" letter-spacing="0.18em" fill="rgba(28,25,23,0.34)">${ROADS[idx % ROADS.length]}</text>`;
          });
      }

      const bgRect = app ? `<rect width="${c.width}" height="${c.height}" fill="#ece6da" />` : '';
      const waterCol = app ? '#c3d9e4' : '#dce5e9';
      return `<svg width="${c.width}" height="${c.height}" viewBox="0 0 ${c.width} ${c.height}" fill="none" aria-hidden="true">${bgRect}<path d="${river}" stroke="${waterCol}" stroke-width="${c.spacing * 0.8}" stroke-linecap="round"/><g transform="translate(${c.center.x} ${c.center.y}) rotate(${c.angle})">${streetLines}${roadLabels}</g></svg>`;
    };

    const renderDistrictLabels = (c) => {
      planWrap.querySelectorAll('.rn-gr-district').forEach((n) => n.remove());
      DISTRICTS.forEach((d) => {
        const el = document.createElement('span');
        el.className = 'rn-gr-district';
        el.dataset.district = d.name;
        el.textContent = d.name;
        el.style.left = `${d.x * 100}%`;
        el.style.top = `${d.y * 100}%`;
        planWrap.appendChild(el);
      });
    };

    let lensCarNodes = [];
    const buildLensCars = () => {
      screenEl.querySelectorAll('.rn-gr-lens-car').forEach((n) => n.remove());
      lensCarNodes = [];
      for (let i = 0; i < CAR_COUNT; i++) {
        const wrap = document.createElement('div');
        wrap.className = 'rn-gr-lens-car';
        wrap.innerHTML = carSvg(RIDES[i % RIDES.length].id, 22);
        screenEl.insertBefore(wrap, document.getElementById('rn-gr-pin'));
        lensCarNodes.push(wrap);
      }
    };

    const formatBdt = (n) => `৳${Math.round(n).toLocaleString('en-US')}`;

    const renderSheet = () => {
      const r = RIDES[selectedRide];
      const dropName = dropoff ? city.districtAt(city.toWorld(dropoff.i, dropoff.j).x, city.toWorld(dropoff.i, dropoff.j).y) : null;
      if (dropLabelEl) {
        dropLabelEl.textContent = dropName || 'Tap map to set drop-off';
        dropLabelEl.style.color = dropName ? '#1c1917' : '#57534e';
        dropLabelEl.style.fontWeight = dropName ? '600' : '400';
      }

      if (status === 'idle' || status === 'finding') {
        const busy = status === 'finding';
        const cards = RIDES.map((item, idx) => {
          const fareText = dropoff ? formatBdt(item.base + lastBlocks * item.perBlock) : `${lastEtas[idx] || 2} min`;
          return `<button type="button" class="rn-gr-ride-btn ${idx === selectedRide ? 'is-active' : ''}" data-gr-ride="${idx}" ${busy ? 'disabled' : ''}>
            <strong>${item.label}</strong>
            <span>${fareText}</span>
          </button>`;
        }).join('');

        sheetContentEl.innerHTML = `
          <div class="rn-gr-sheet-head">
            <strong>${dropName ? `Ride to ${dropName}` : 'Choose a vehicle'}</strong>
            <span>${dropoff ? `${Math.max(4, lastBlocks * 2)} min trip` : `${lastEtas[selectedRide]} min away`}</span>
          </div>
          <div class="rn-gr-ride-grid">${cards}</div>
          <div class="rn-gr-pay-row">
            <span class="rn-gr-pay-badge">20% Advance</span>
            <span>bKash · Nagad · Cash</span>
          </div>
          <button type="button" class="rn-gr-hold-btn" id="rn-gr-hold-btn" ${busy ? 'disabled' : ''}>
            <span class="rn-gr-hold-fill" id="rn-gr-hold-fill"></span>
            <span class="rn-gr-hold-label">${busy ? 'Finding verified chauffeur…' : `Hold to book ${r.label}`}</span>
          </button>
        `;

        sheetContentEl.querySelectorAll('[data-gr-ride]').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedRide = Number(btn.dataset.grRide);
            renderSheet();
          });
        });

        const holdBtn = document.getElementById('rn-gr-hold-btn');
        const holdFill = document.getElementById('rn-gr-hold-fill');
        if (holdBtn && holdFill && !busy) {
          let animId = null;
          let startTs = 0;
          const DURATION = 650;
          const startHold = (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            startTs = performance.now();
            const tick = (now) => {
              const p = Math.min(1, (now - startTs) / DURATION);
              holdFill.style.transform = `scaleX(${p})`;
              if (p < 1) animId = requestAnimationFrame(tick);
              else triggerBook();
            };
            animId = requestAnimationFrame(tick);
          };
          const cancelHold = () => {
            if (animId) cancelAnimationFrame(animId);
            animId = null;
            holdFill.style.transform = 'scaleX(0)';
          };
          holdBtn.addEventListener('pointerdown', startHold);
          holdBtn.addEventListener('pointerup', cancelHold);
          holdBtn.addEventListener('pointerleave', cancelHold);
          holdBtn.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerBook();
            }
          });
        }
      } else if (status === 'coming' || status === 'arrived') {
        const mins = Math.max(1, Math.ceil((fleet?.state.left || 0) * 0.5));
        sheetContentEl.innerHTML = `
          <div class="rn-gr-driver-card">
            <span class="rn-gr-driver-av">TI</span>
            <div style="min-width:0;flex:1;">
              <strong style="display:block;font-size:12px;">Tariqul Islam</strong>
              <span style="font-size:10px;color:#57534e;">★ 4.9 · 1,420 trips · ${r.vehicle}</span>
            </div>
            <span class="rn-gr-driver-plate">DHK-GA-34</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
            <strong style="font-size:14px;">${status === 'arrived' ? 'Chauffeur is here' : `Arriving in ${mins} min`}</strong>
            <span style="background:#e4f2ec;color:#0a6847;padding:2px 7px;border-radius:5px;font-size:10px;font-weight:700;">PIN 4829</span>
          </div>
          <div class="rn-gr-trip-bar"><div class="rn-gr-trip-bar-fill" id="rn-gr-trip-fill"></div></div>
        `;
      } else if (status === 'trip') {
        const mins = Math.max(1, Math.ceil((fleet?.state.left || 0) * 0.6));
        sheetContentEl.innerHTML = `
          <span style="font-size:10px;font-weight:700;letter-spacing:0.08em;color:#0a6847;text-transform:uppercase;">On your trip</span>
          <strong style="display:block;font-size:14px;margin-top:2px;">${mins} min to ${dropName || 'Destination'}</strong>
          <div class="rn-gr-trip-bar"><div class="rn-gr-trip-bar-fill" id="rn-gr-trip-fill"></div></div>
          <div style="display:flex;justify-content:space-between;font-size:10.5px;color:#57534e;">
            <span>${currentDistrict}</span>
            <strong>${formatBdt(tripFare)}</strong>
          </div>
        `;
      } else if (status === 'dropped') {
        sheetContentEl.innerHTML = `
          <div style="text-align:center;padding:4px 0;">
            <strong style="display:block;font-size:14px;color:#0a6847;">Arrived at ${dropName || 'Destination'}</strong>
            <span style="display:block;font-size:10.5px;color:#57534e;margin-top:2px;">Master tariff ${formatBdt(tripFare)} · VAT receipt ready</span>
            <div class="rn-gr-rate-stars" id="rn-gr-stars">
              ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="rn-gr-star-btn" data-star="${n}" aria-label="${n} star">★</button>`).join('')}
            </div>
          </div>
        `;
        sheetContentEl.querySelectorAll('.rn-gr-star-btn').forEach((s) => {
          s.addEventListener('click', () => {
            const val = Number(s.dataset.star);
            sheetContentEl.querySelectorAll('.rn-gr-star-btn').forEach((el, idx) => el.classList.toggle('is-lit', idx < val));
          });
        });
      }
    };

    const triggerBook = () => {
      if (!city || !fleet || !phoneEl || !screenEl) return;
      status = 'finding';
      renderSheet();

      const focusX = phoneEl.offsetLeft + screenEl.offsetLeft + screenEl.offsetWidth / 2;
      const focusY = phoneEl.offsetTop + screenEl.offsetTop + screenEl.offsetHeight * PIN_Y;
      const pickup = city.nearestNode(focusX, focusY);
      tripFare = RIDES[selectedRide].base + lastBlocks * RIDES[selectedRide].perBlock;
      tripMinutes = Math.max(4, lastBlocks * 2);

      timers.push(
        setTimeout(() => {
          fleet.dispatch(pickup, RIDES[selectedRide].id);
          status = 'coming';
          if (pageCar) {
            pageCar.innerHTML = carSvg(RIDES[selectedRide].id, 26);
            pageCar.classList.add('is-visible');
          }
          renderSheet();
        }, 1000)
      );
    };

    const rebuildCity = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!w || !h) return;
      const spacing = w >= 1024 ? 46 : 38;
      city = createCity(w, h, spacing);
      fleet = createFleet(city);
      status = 'idle';
      dropoff = null;
      clearTimers();
      if (flagEl) flagEl.classList.remove('is-visible');
      if (pageCar) pageCar.classList.remove('is-visible');

      planWrap.querySelectorAll('svg.rn-gr-paper-svg').forEach((n) => n.remove());
      const paperWrap = document.createElement('div');
      paperWrap.innerHTML = buildMapSvg(city, 'ink');
      const paperSvg = paperWrap.firstElementChild;
      if (paperSvg) {
        paperSvg.classList.add('rn-gr-paper-svg');
        planWrap.prepend(paperSvg);
      }

      if (screenMap) screenMap.innerHTML = buildMapSvg(city, 'app');
      renderDistrictLabels(city);
      buildLensCars();
      renderSheet();
    };

    const resizeObs = new ResizeObserver(rebuildCity);
    resizeObs.observe(stage);
    rebuildCity();

    // Tap paper map to set drop-off
    stage.addEventListener('click', (e) => {
      if (!city || status !== 'idle') return;
      if (e.target.closest('.rn-gr-phone-spot') || e.target.closest('.rn-gr-copy')) return;
      const box = stage.getBoundingClientRect();
      const px = e.clientX - box.left;
      const py = e.clientY - box.top;
      dropoff = city.nearestNode(px, py);
      const pt = city.toWorld(dropoff.i, dropoff.j);
      const dName = city.districtAt(pt.x, pt.y);

      const focusX = phoneEl.offsetLeft + screenEl.offsetLeft + screenEl.offsetWidth / 2;
      const focusY = phoneEl.offsetTop + screenEl.offsetTop + screenEl.offsetHeight * PIN_Y;
      const pNode = city.nearestNode(focusX, focusY);
      lastBlocks = Math.abs(dropoff.i - pNode.i) + Math.abs(dropoff.j - pNode.j);
      const r = RIDES[selectedRide];

      if (flagEl && flagNameEl && flagMetaEl) {
        flagEl.style.left = `${pt.x}px`;
        flagEl.style.top = `${pt.y}px`;
        flagNameEl.textContent = dName;
        flagMetaEl.textContent = `${formatBdt(r.base + lastBlocks * r.perBlock)} · ${Math.max(4, lastBlocks * 2)} min`;
        flagEl.classList.add('is-visible');
      }
      renderSheet();
    });

    stage.addEventListener('pointermove', (e) => {
      if (!city || !cursorTag || !cursorLabel || status !== 'idle') return;
      if (e.pointerType !== 'mouse' || e.target.closest('.rn-gr-phone-spot') || e.target.closest('.rn-gr-copy')) {
        cursorTag.style.opacity = '0';
        stage.style.cursor = '';
        return;
      }
      const box = stage.getBoundingClientRect();
      const px = e.clientX - box.left;
      const py = e.clientY - box.top;
      cursorTag.style.transform = `translate(${px}px, ${py}px)`;
      cursorTag.style.opacity = '1';
      stage.style.cursor = 'crosshair';
      cursorLabel.textContent = `Go to ${city.districtAt(px, py)}`;
    });

    stage.addEventListener('pointerleave', () => {
      if (cursorTag) cursorTag.style.opacity = '0';
    });

    // Animation loop (pauses when offscreen)
    let onScreen = true;
    let rafId = 0;
    let lastTs = performance.now();

    const pathFrom = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

    const loop = (now) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      if (city && fleet && phoneEl && screenEl) {
        if (!reduceMotion) fleet.step(dt);

        const sw = screenEl.offsetWidth || 260;
        const sh = screenEl.offsetHeight || 540;
        const pin = { x: sw / 2, y: sh * PIN_Y };
        const focus = { x: phoneEl.offsetLeft + screenEl.offsetLeft + pin.x, y: phoneEl.offsetTop + screenEl.offsetTop + pin.y };
        const toScreen = (p) => ({ x: (p.x - focus.x) * LENS_ZOOM + pin.x, y: (p.y - focus.y) * LENS_ZOOM + pin.y });

        if (screenMap) {
          screenMap.style.transform = `translate(${pin.x - focus.x * LENS_ZOOM}px, ${pin.y - focus.y * LENS_ZOOM}px) scale(${LENS_ZOOM})`;
        }

        fleet.cars.forEach((car, i) => {
          const seen = toScreen(fleet.position(car));
          if (lensCarNodes[i]) {
            lensCarNodes[i].style.transform = `translate(${seen.x}px, ${seen.y}px) rotate(${car.heading}rad)`;
          }
        });

        if (pageCar && fleet.state.assigned >= 0) {
          const ac = fleet.cars[fleet.state.assigned];
          const pos = fleet.position(ac);
          pageCar.style.transform = `translate(${pos.x}px, ${pos.y}px) rotate(${ac.heading}rad)`;
        }

        const route = fleet.route();
        if (lensRoutePath) lensRoutePath.setAttribute('d', route.length > 1 ? pathFrom(route.map(toScreen)) : '');
        if (pageRoutePath) pageRoutePath.setAttribute('d', route.length > 1 ? pathFrom(route) : '');

        const pNode = city.nearestNode(focus.x, focus.y);
        const planning = status === 'idle' || status === 'finding';
        const prevPts = dropoff && planning ? [pNode, ...walk(pNode, dropoff)].map((n) => city.toWorld(n.i, n.j)) : [];
        if (lensPreviewPath) lensPreviewPath.setAttribute('d', prevPts.length > 1 ? pathFrom(prevPts.map(toScreen)) : '');
        if (pagePreviewPath) pagePreviewPath.setAttribute('d', prevPts.length > 1 ? pathFrom(prevPts) : '');

        const dName = city.districtAt(focus.x, focus.y);
        if (dName !== currentDistrict) {
          currentDistrict = dName;
          if (pickupDistrictEl) pickupDistrictEl.textContent = dName;
        }
        lastEtas = RIDES.map((r) => Math.max(1, Math.ceil(fleet.nearest(pNode, r.id).blocks * 0.45)));
        if (pinChipEl) pinChipEl.textContent = planning ? `${lastEtas[selectedRide]} min` : status === 'arrived' ? 'Here' : `${Math.max(1, Math.ceil(fleet.state.left * 0.5))} min`;

        const tripFill = document.getElementById('rn-gr-trip-fill');
        if (tripFill && fleet.state.total > 0) {
          tripFill.style.width = `${Math.min(1, Math.max(0, 1 - fleet.state.left / fleet.state.total)) * 100}%`;
        }

        if (fleet.state.arrived && status === 'coming') {
          status = 'arrived';
          renderSheet();
          timers.push(
            setTimeout(() => {
              if (dropoff) {
                fleet.driveTo(dropoff);
                status = 'trip';
                renderSheet();
              } else {
                fleet.release();
                status = 'idle';
                if (pageCar) pageCar.classList.remove('is-visible');
                renderSheet();
              }
            }, 1600)
          );
        } else if (fleet.state.arrived && status === 'trip') {
          status = 'dropped';
          renderSheet();
          timers.push(
            setTimeout(() => {
              fleet.release();
              status = 'idle';
              dropoff = null;
              if (flagEl) flagEl.classList.remove('is-visible');
              if (pageCar) pageCar.classList.remove('is-visible');
              renderSheet();
            }, 3400)
          );
        }
      }

      if (onScreen && !document.hidden) rafId = requestAnimationFrame(loop);
    };

    const intObs = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen && !rafId) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(loop);
      } else if (!onScreen && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    });
    intObs.observe(section);
    rafId = requestAnimationFrame(loop);

    // Live Dhaka ticker rotation
    const TICKER_CITIES = [
      { name: 'Gulshan 2', rides: 148 },
      { name: 'HSIA Airport', rides: 92 },
      { name: 'Banani', rides: 116 },
      { name: 'Dhanmondi', rides: 134 }
    ];
    let tickerIdx = 0;
    setInterval(() => {
      tickerIdx = (tickerIdx + 1) % TICKER_CITIES.length;
      if (tickerCityEl) tickerCityEl.textContent = TICKER_CITIES[tickerIdx].name;
      if (tickerCountEl) tickerCountEl.textContent = String(TICKER_CITIES[tickerIdx].rides);
    }, 3200);
  });
})();
