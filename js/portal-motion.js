// =========================================================
// ROWNAA PORTAL MOTION, KEYBOARD & CONTEXT MENU ENGINE
// Shared refresh animations, section transitions, keyboard
// navigation (Enter, Space, Left/Right/Up/Down), and
// busy-day right-click context menu across all portals.
// =========================================================
(function () {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__rownaaPortalMotionLoaded) return;
    window.__rownaaPortalMotionLoaded = true;

    function injectMotionStyles() {
        if (document.getElementById('rownaa-motion-style')) return;
        const style = document.createElement('style');
        style.id = 'rownaa-motion-style';
        style.textContent = `
            @keyframes rownaaMotionSlideUp {
                from { opacity: 0; transform: translateY(14px); }
                to { opacity: 1; transform: translateY(0); }
            }
            @keyframes rownaaMotionPulseSoft {
                0%, 100% { box-shadow: 0 0 0 0 rgba(204, 255, 0, 0.35); }
                50% { box-shadow: 0 0 0 6px rgba(204, 255, 0, 0); }
            }
            @keyframes rownaaMotionBarShimmer {
                0% { background-position: 200% 0; }
                100% { background-position: -200% 0; }
            }
            @keyframes rownaaSpin360 {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
            }
            @keyframes rownaaRefreshFlash {
                0% { opacity: 0.55; transform: translateY(4px); }
                100% { opacity: 1; transform: translateY(0); }
            }

            .rownaa-spinning i,
            .rownaa-spinning svg,
            i.rownaa-spinning {
                display: inline-block;
                animation: rownaaSpin360 0.72s linear infinite;
            }
            .rownaa-refreshed {
                animation: rownaaRefreshFlash 0.34s cubic-bezier(0.22, 1, 0.36, 1);
            }

            /* Section & Tab Entrance Animations */
            .panel.active,
            .tab-panel.active,
            .portal-section.active {
                animation: rownaaMotionSlideUp 0.34s cubic-bezier(0.22, 1, 0.36, 1);
            }
            .panel.active .card,
            .panel.active .admin-card-box,
            .panel.active .kpi-box,
            .panel.active .stat-card,
            .panel.active .cb-tile,
            .panel.active .cb-gauge-card,
            .panel.active .chart-card,
            .panel.active .table-wrapper,
            .tab-panel.active .card,
            .tab-panel.active .stat-card,
            .tab-panel.active .table-wrapper {
                animation: rownaaMotionSlideUp 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
            }
            .panel.active .kpi-box:nth-child(2),
            .panel.active .stat-card:nth-child(2),
            .panel.active .cb-tile:nth-child(2) { animation-delay: 0.04s; }
            .panel.active .kpi-box:nth-child(3),
            .panel.active .stat-card:nth-child(3),
            .panel.active .cb-tile:nth-child(3) { animation-delay: 0.08s; }
            .panel.active .kpi-box:nth-child(4),
            .panel.active .stat-card:nth-child(4),
            .panel.active .cb-tile:nth-child(4) { animation-delay: 0.12s; }

            /* Tactile interactive feedback */
            .btn, button, .nav-item, .mn-item, .pt-item, .ntf-chip {
                transition: transform 0.15s ease, background-color 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease, opacity 0.18s ease;
            }
            .btn:active:not(:disabled),
            button:active:not(:disabled) {
                transform: scale(0.975);
            }
            .card, .admin-card-box, .kpi-box, .stat-card, .prof-card, .ntf-card {
                transition: border-color 0.22s ease, transform 0.22s ease, box-shadow 0.22s ease;
            }
            .kpi-box:hover, .stat-card:hover {
                border-color: rgba(204, 255, 0, 0.28);
                transform: translateY(-2px);
            }
            .status-badge.st-pending,
            .status-badge.st-ongoing,
            .badge-pill[data-live="true"] {
                animation: rownaaMotionPulseSoft 2.2s ease-in-out infinite;
            }

            /* Keyboard Row Focus Highlight */
            tr.rownaa-kbd-row {
                outline: 2px solid rgba(204, 255, 0, 0.65) !important;
                outline-offset: -2px;
                background: rgba(204, 255, 0, 0.06) !important;
            }

            /* Top Async Progress Bar */
            #rownaa-motion-bar {
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 3px;
                z-index: 99998;
                opacity: 0;
                pointer-events: none;
                background: linear-gradient(90deg, transparent, #ccff00, #38bdf8, #ccff00, transparent);
                background-size: 200% 100%;
                transition: opacity 0.2s ease;
            }
            #rownaa-motion-bar.is-active {
                opacity: 1;
                animation: rownaaMotionBarShimmer 1.15s linear infinite;
            }

            /* Live Action Feedback Toast */
            #rownaa-action-toast {
                position: fixed;
                bottom: 22px;
                right: 22px;
                z-index: 99997;
                background: rgba(13, 16, 23, 0.94);
                backdrop-filter: blur(14px);
                border: 1px solid rgba(255, 255, 255, 0.14);
                color: #f8fafc;
                padding: 10px 16px;
                border-radius: 12px;
                font-size: 0.82rem;
                font-weight: 600;
                display: flex;
                align-items: center;
                gap: 8px;
                box-shadow: 0 14px 34px rgba(0, 0, 0, 0.48);
                transform: translateY(18px);
                opacity: 0;
                pointer-events: none;
                transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease;
            }
            #rownaa-action-toast.is-visible {
                transform: translateY(0);
                opacity: 1;
            }

            /* Busy-Day Right-Click Context Menu */
            #rownaa-context-menu {
                position: fixed;
                z-index: 99999;
                min-width: 235px;
                max-width: 290px;
                background: rgba(14, 17, 25, 0.97);
                backdrop-filter: blur(18px);
                -webkit-backdrop-filter: blur(18px);
                border: 1px solid rgba(255, 255, 255, 0.14);
                border-radius: 14px;
                padding: 6px;
                box-shadow: 0 22px 48px rgba(0, 0, 0, 0.62);
                color: #f8fafc;
                font-family: 'Inter', system-ui, sans-serif;
                display: none;
                animation: rownaaMotionSlideUp 0.16s cubic-bezier(0.22, 1, 0.36, 1);
            }
            #rownaa-context-menu.is-open { display: block; }
            .rcm-item {
                width: 100%;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                background: transparent;
                border: none;
                color: #e2e8f0;
                padding: 9px 11px;
                border-radius: 9px;
                font-size: 0.81rem;
                font-weight: 600;
                cursor: pointer;
                text-align: left;
            }
            .rcm-item:hover {
                background: rgba(204, 255, 0, 0.12);
                color: #ccff00;
            }
            .rcm-item-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
            .rcm-kbd {
                font-size: 0.66rem;
                color: #94a3b8;
                background: rgba(255, 255, 255, 0.06);
                padding: 2px 6px;
                border-radius: 5px;
                flex-shrink: 0;
            }
            .rcm-sep {
                height: 1px;
                background: rgba(255, 255, 255, 0.08);
                margin: 5px 4px;
            }
            .rcm-hint {
                padding: 6px 10px 4px;
                font-size: 0.68rem;
                color: #64748b;
                line-height: 1.35;
            }

            @media (prefers-reduced-motion: reduce) {
                *, *::before, *::after {
                    animation-duration: 0.01ms !important;
                    animation-iteration-count: 1 !important;
                    transition-duration: 0.01ms !important;
                }
            }
        `;
        document.head.appendChild(style);
    }

    function ensureProgressBar() {
        let bar = document.getElementById('rownaa-motion-bar');
        if (!bar && document.body) {
            bar = document.createElement('div');
            bar.id = 'rownaa-motion-bar';
            bar.setAttribute('aria-hidden', 'true');
            document.body.appendChild(bar);
        }
        return bar;
    }

    let _toastTimer = null;
    function showPortalActionToast(message, tone = 'info') {
        if (!document.body || !message) return;
        let toast = document.getElementById('rownaa-action-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'rownaa-action-toast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            document.body.appendChild(toast);
        }
        const dotColor = tone === 'error' ? '#f87171' : (tone === 'success' ? '#4ade80' : '#ccff00');
        toast.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:${dotColor};flex-shrink:0;"></span><span></span>`;
        toast.lastElementChild.textContent = String(message);
        toast.classList.add('is-visible');
        clearTimeout(_toastTimer);
        _toastTimer = setTimeout(() => {
            toast.classList.remove('is-visible');
        }, 2400);
    }

    function triggerRefreshFeedback(btn) {
        if (btn) {
            btn.classList.add('rownaa-spinning');
            setTimeout(() => btn.classList.remove('rownaa-spinning'), 750);
        }
        window.RownaaMotion.startProgress();
        const activeTarget = document.querySelector('.panel.active .table-wrapper, .tab-panel.active .table-wrapper, .table-wrapper');
        if (activeTarget) {
            activeTarget.classList.remove('rownaa-refreshed');
            void activeTarget.offsetWidth;
            activeTarget.classList.add('rownaa-refreshed');
        }
        showPortalActionToast('Refreshing live data...', 'info');
        setTimeout(() => window.RownaaMotion.stopProgress(), 500);
    }

    function triggerCurrentViewRefresh() {
        const activePanel = document.querySelector('.panel.active, .tab-panel.active') || document;
        const refreshBtn = Array.from(activePanel.querySelectorAll('button')).find(b =>
            /refresh|reload/i.test(b.textContent || '') ||
            b.querySelector('.ph-arrows-clockwise, .ph-arrow-clockwise')
        ) || Array.from(document.querySelectorAll('button')).find(b =>
            b.offsetParent !== null && (/refresh|reload/i.test(b.textContent || '') || b.querySelector('.ph-arrows-clockwise'))
        );

        if (refreshBtn) {
            refreshBtn.click();
        } else {
            triggerRefreshFeedback(null);
            window.location.reload();
        }
    }

    window.showPortalActionToast = showPortalActionToast;
    window.RownaaMotion = {
        showToast: showPortalActionToast,
        refreshCurrent: triggerCurrentViewRefresh,
        startProgress() {
            const bar = ensureProgressBar();
            if (bar) bar.classList.add('is-active');
        },
        stopProgress() {
            const bar = document.getElementById('rownaa-motion-bar');
            if (bar) bar.classList.remove('is-active');
        }
    };

    // Automatic Refresh Spin & Flash on any Refresh button click
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const isRefresh = /refresh|reload/i.test(btn.textContent || '') ||
            Boolean(btn.querySelector('.ph-arrows-clockwise, .ph-arrow-clockwise'));
        if (isRefresh) {
            triggerRefreshFeedback(btn);
        }
    }, true);

    // =========================================================
    // KEYBOARD POWER-USER NAVIGATION (ArrowLeft/Right, Up/Down, Enter, Space)
    // =========================================================
    function isTypingTarget(el) {
        if (!el) return false;
        const tag = (el.tagName || '').toLowerCase();
        return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    }

    function getVisibleTabs() {
        const subTabs = Array.from(document.querySelectorAll('.panel.active .pt-item, #ntf-type-chips .ntf-chip, #type-filter-chips .chip'))
            .filter(el => el.offsetParent !== null);
        if (subTabs.length > 1) return subTabs;
        return Array.from(document.querySelectorAll('.sidebar .nav-item, .nav-tabs .nav-tab, .portal-tabs .tab-btn'))
            .filter(el => el.offsetParent !== null);
    }

    function getVisibleRows() {
        const scope = document.querySelector('.panel.active, .tab-panel.active') || document;
        return Array.from(scope.querySelectorAll('tbody tr')).filter(tr => tr.offsetParent !== null && !tr.querySelector('td[colspan]'));
    }

    let selectedRowIdx = -1;
    function highlightRow(idx) {
        const rows = getVisibleRows();
        rows.forEach(r => r.classList.remove('rownaa-kbd-row'));
        if (rows.length === 0) { selectedRowIdx = -1; return null; }
        selectedRowIdx = ((idx % rows.length) + rows.length) % rows.length;
        const target = rows[selectedRowIdx];
        target.classList.add('rownaa-kbd-row');
        target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return target;
    }

    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const activeEl = document.activeElement;
        if (isTypingTarget(activeEl)) {
            if (e.key === 'Enter' && activeEl.tagName.toLowerCase() === 'input' && activeEl.type !== 'submit') {
                const form = activeEl.closest('form');
                if (form) {
                    const submitBtn = form.querySelector('button[type="submit"], .btn-primary');
                    if (submitBtn) { e.preventDefault(); submitBtn.click(); }
                }
            }
            return;
        }

        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            const tabs = getVisibleTabs();
            if (tabs.length > 1) {
                e.preventDefault();
                const curIdx = tabs.findIndex(t => t.classList.contains('active'));
                const delta = e.key === 'ArrowRight' ? 1 : -1;
                const nextIdx = curIdx >= 0 ? (curIdx + delta + tabs.length) % tabs.length : 0;
                tabs[nextIdx].click();
                selectedRowIdx = -1;
                showPortalActionToast(`Switched: ${(tabs[nextIdx].textContent || '').trim().slice(0, 28)}`, 'info');
            }
            return;
        }

        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const rows = getVisibleRows();
            if (rows.length > 0) {
                e.preventDefault();
                const delta = e.key === 'ArrowDown' ? 1 : -1;
                highlightRow(selectedRowIdx < 0 ? 0 : selectedRowIdx + delta);
            }
            return;
        }

        if (e.key === 'Enter') {
            if (activeEl && activeEl !== document.body && (activeEl.matches('button, a, [role="button"], .pt-item, .nav-item'))) {
                return;
            }
            const rows = getVisibleRows();
            const row = (selectedRowIdx >= 0 && rows[selectedRowIdx]) ? rows[selectedRowIdx] : rows[0];
            if (row) {
                const primaryAction = row.querySelector('a.btn, button.btn-primary, button.btn-accent, button.btn, a');
                if (primaryAction) {
                    e.preventDefault();
                    primaryAction.click();
                }
            }
            return;
        }

        if (e.key === ' ' || e.code === 'Space') {
            if (activeEl && activeEl.matches('.toggle-switch, .pt-item, .nav-item, [role="button"], .cb-gauge-card')) {
                e.preventDefault();
                activeEl.click();
                return;
            }
            const rows = getVisibleRows();
            if (selectedRowIdx >= 0 && rows[selectedRowIdx]) {
                const row = rows[selectedRowIdx];
                const toggleAction = row.querySelector('input[type="checkbox"], .toggle-switch, button[onclick*="Read"], button[onclick*="read"], button[onclick*="markOne"]');
                if (toggleAction) {
                    e.preventDefault();
                    toggleAction.click();
                }
            }
        }
    });

    // =========================================================
    // BUSY-DAY RIGHT-CLICK CONTEXT MENU
    // (Hold Shift + Right-Click for native browser context menu)
    // =========================================================
    let _ctxTargetRow = null;
    function ensureContextMenu() {
        let menu = document.getElementById('rownaa-context-menu');
        if (!menu && document.body) {
            menu = document.createElement('div');
            menu.id = 'rownaa-context-menu';
            menu.setAttribute('role', 'menu');
            document.body.appendChild(menu);
        }
        return menu;
    }

    function closeContextMenu() {
        const menu = document.getElementById('rownaa-context-menu');
        if (menu) menu.classList.remove('is-open');
    }

    function buildContextMenuHtml(hasRow) {
        const path = (window.location && window.location.pathname) ? window.location.pathname.toLowerCase() : '';
        const isAdminContext = path.includes('admin') || path.includes('notifications') || path.includes('profile');
        let html = '';

        if (hasRow) {
            html += `
                <button type="button" class="rcm-item" data-rcm="open-row">
                    <span class="rcm-item-left"><i class="ph ph-arrow-square-out"></i><span>Open / Primary Action</span></span>
                    <span class="rcm-kbd">Enter</span>
                </button>
                <button type="button" class="rcm-item" data-rcm="copy-row">
                    <span class="rcm-item-left"><i class="ph ph-copy"></i><span>Copy Row Details</span></span>
                    <span class="rcm-kbd">Copy</span>
                </button>
                <div class="rcm-sep"></div>
            `;
        }

        html += `
            <button type="button" class="rcm-item" data-rcm="refresh">
                <span class="rcm-item-left"><i class="ph ph-arrows-clockwise"></i><span>Refresh Current View</span></span>
                <span class="rcm-kbd">Live</span>
            </button>
            <button type="button" class="rcm-item" data-rcm="prev-tab">
                <span class="rcm-item-left"><i class="ph ph-caret-left"></i><span>Previous Tab</span></span>
                <span class="rcm-kbd">←</span>
            </button>
            <button type="button" class="rcm-item" data-rcm="next-tab">
                <span class="rcm-item-left"><i class="ph ph-caret-right"></i><span>Next Tab</span></span>
                <span class="rcm-kbd">→</span>
            </button>
        `;

        if (isAdminContext) {
            html += `
                <div class="rcm-sep"></div>
                <button type="button" class="rcm-item" data-rcm="go-notifs">
                    <span class="rcm-item-left"><i class="ph ph-bell-ringing"></i><span>Notification Center</span></span>
                </button>
                <button type="button" class="rcm-item" data-rcm="go-cust">
                    <span class="rcm-item-left"><i class="ph ph-user-circle"></i><span>Customer Profile Store</span></span>
                </button>
                <button type="button" class="rcm-item" data-rcm="go-drv">
                    <span class="rcm-item-left"><i class="ph ph-steering-wheel"></i><span>Driver Profile Store</span></span>
                </button>
            `;
        }

        html += `
            <div class="rcm-sep"></div>
            <button type="button" class="rcm-item" data-rcm="top">
                <span class="rcm-item-left"><i class="ph ph-arrow-up"></i><span>Scroll to Top</span></span>
            </button>
            <div class="rcm-hint">Tip: Hold Shift + Right-Click for browser menu.</div>
        `;
        return html;
    }

    document.addEventListener('contextmenu', (e) => {
        if (e.shiftKey || isTypingTarget(e.target)) return;
        e.preventDefault();
        _ctxTargetRow = e.target.closest('tr, .notif-item, .rownaa-notif-item, .timeline-item');
        const menu = ensureContextMenu();
        if (!menu) return;
        menu.innerHTML = buildContextMenuHtml(Boolean(_ctxTargetRow));
        menu.classList.add('is-open');

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const mw = menu.offsetWidth || 245;
        const mh = menu.offsetHeight || 280;
        const left = Math.min(e.clientX, vw - mw - 12);
        const top = Math.min(e.clientY, vh - mh - 12);
        menu.style.left = `${Math.max(8, left)}px`;
        menu.style.top = `${Math.max(8, top)}px`;

        menu.querySelectorAll('.rcm-item').forEach(item => {
            item.addEventListener('click', async () => {
                const action = item.dataset.rcm;
                closeContextMenu();
                if (action === 'open-row' && _ctxTargetRow) {
                    const btn = _ctxTargetRow.querySelector('a.btn, button.btn-primary, button.btn-accent, button.btn, a');
                    if (btn) btn.click();
                    else _ctxTargetRow.click();
                } else if (action === 'copy-row' && _ctxTargetRow) {
                    const txt = (_ctxTargetRow.innerText || _ctxTargetRow.textContent || '').replace(/\s+/g, ' ').trim();
                    try {
                        await navigator.clipboard.writeText(txt);
                        showPortalActionToast('Copied row details to clipboard', 'success');
                    } catch (_) {
                        showPortalActionToast('Could not access clipboard', 'error');
                    }
                } else if (action === 'refresh') {
                    triggerCurrentViewRefresh();
                } else if (action === 'prev-tab' || action === 'next-tab') {
                    const tabs = getVisibleTabs();
                    if (tabs.length > 1) {
                        const curIdx = tabs.findIndex(t => t.classList.contains('active'));
                        const delta = action === 'next-tab' ? 1 : -1;
                        const nextIdx = curIdx >= 0 ? (curIdx + delta + tabs.length) % tabs.length : 0;
                        tabs[nextIdx].click();
                    }
                } else if (action === 'go-notifs') {
                    window.location.href = '/notifications.html';
                } else if (action === 'go-cust') {
                    window.location.href = '/customer-profile.html';
                } else if (action === 'go-drv') {
                    window.location.href = '/driver-profile.html';
                } else if (action === 'top') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            });
        });
    });

    document.addEventListener('click', (e) => {
        const menu = document.getElementById('rownaa-context-menu');
        if (menu && menu.classList.contains('is-open') && !menu.contains(e.target)) {
            closeContextMenu();
        }
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeContextMenu();
    });

    // Show top progress bar automatically during API mutations (POST/PUT/PATCH/DELETE)
    if (typeof window.fetch === 'function' && !window.fetch.__rownaaMotionWrapped) {
        const origFetch = window.fetch.bind(window);
        let activeMutations = 0;
        const wrappedFetch = async function (input, init) {
            const method = String(init?.method || 'GET').toUpperCase();
            const url = typeof input === 'string' ? input : (input?.url || '');
            const isMutation = method !== 'GET' && method !== 'HEAD' && url.includes('/api/');
            if (isMutation) {
                activeMutations++;
                window.RownaaMotion.startProgress();
            }
            try {
                return await origFetch(input, init);
            } finally {
                if (isMutation) {
                    activeMutations = Math.max(0, activeMutations - 1);
                    if (activeMutations === 0) {
                        setTimeout(() => {
                            if (activeMutations === 0) window.RownaaMotion.stopProgress();
                        }, 180);
                    }
                }
            }
        };
        wrappedFetch.__rownaaMotionWrapped = true;
        window.fetch = wrappedFetch;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            injectMotionStyles();
            ensureProgressBar();
        });
    } else {
        injectMotionStyles();
        ensureProgressBar();
    }
})();
