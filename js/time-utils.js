(function (global) {
    'use strict';

    function parseMs(raw) {
        if (!raw) return 0;
        if (typeof raw === 'number' && !Number.isNaN(raw)) return raw;
        const s = String(raw).trim();
        if (!s) return 0;
        const cleaned = s.replace(/-\d{10,}.*$/, '').replace(/\s+\d{12,}.*$/, '').trim();
        let ms = Date.parse(cleaned);
        if (!Number.isNaN(ms)) return ms;
        const m = cleaned.match(/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/);
        if (m) {
            ms = Date.parse(`${m[1]}T${m[2]}:00`);
            if (!Number.isNaN(ms)) return ms;
        }
        return 0;
    }

    function formatExact(raw) {
        const ms = parseMs(raw);
        if (!ms) return String(raw || 'Not set');
        try {
            return new Date(ms).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit'
            });
        } catch (_) {
            return new Date(ms).toLocaleString();
        }
    }

    function formatDuration(absMs) {
        const mins = Math.floor(absMs / 60000);
        if (mins < 1) return 'just now';
        if (mins < 60) return `${mins}m`;
        const hrs = Math.floor(mins / 60);
        const remM = mins % 60;
        if (hrs < 24) return remM > 0 ? `${hrs}h ${remM}m` : `${hrs}h`;
        const days = Math.floor(hrs / 24);
        const remH = hrs % 24;
        return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
    }

    function formatElapsed(raw) {
        const ms = parseMs(raw);
        if (!ms) return '';
        const diff = Date.now() - ms;
        if (diff < 60000) return 'Just now';
        return `${formatDuration(diff)} ago`;
    }

    function formatCountdown(raw, status) {
        const st = String(status || '').toLowerCase();
        if (st === 'completed' || st === 'cancelled') return '';
        const ms = parseMs(raw);
        if (!ms) return '';
        const diff = ms - Date.now();
        if (diff > 60000) return `In ${formatDuration(diff)}`;
        if (diff >= -60 * 60000) return 'Due now';
        return `${formatDuration(Math.abs(diff))} ago`;
    }

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function renderBookingTimesHtml(b) {
        const reqRaw = b.createdAt || '';
        const pickRaw = b.dateTime || '';
        const reqText = reqRaw ? formatExact(reqRaw) : 'N/A';
        const reqElapsed = reqRaw ? formatElapsed(reqRaw) : '';
        const pickText = pickRaw ? formatExact(String(pickRaw).replace(/-\d{10,}.*$/, '').replace(/\s+\d{12,}.*$/, '').trim()) : 'Immediate';
        const countdown = pickRaw ? formatCountdown(pickRaw, b.status) : '';

        return `
          <div style="display:flex;flex-direction:column;gap:3px;font-size:0.75rem;line-height:1.35;">
            <div>
              <span style="color:#94a3b8;font-weight:600;">Pickup:</span>
              <span style="color:#f8fafc;font-weight:700;">${esc(pickText)}</span>
              ${countdown ? `<span class="rn-live-time" data-rn-mode="countdown" data-rn-raw="${esc(pickRaw)}" data-rn-status="${esc(b.status || '')}" style="margin-left:5px;padding:1px 6px;border-radius:4px;font-size:0.68rem;font-weight:700;background:rgba(204,255,0,0.14);color:#ccff00;">${esc(countdown)}</span>` : ''}
            </div>
            ${reqRaw ? `
            <div>
              <span style="color:#94a3b8;font-weight:600;">Requested:</span>
              <span style="color:#cbd5e1;">${esc(reqText)}</span>
              <span class="rn-live-time" data-rn-mode="elapsed" data-rn-raw="${esc(reqRaw)}" style="margin-left:5px;color:#38bdf8;font-weight:600;">(${esc(reqElapsed)})</span>
            </div>` : ''}
          </div>
        `;
    }

    function tickLiveTimes() {
        document.querySelectorAll('.rn-live-time').forEach((el) => {
            const mode = el.getAttribute('data-rn-mode');
            const raw = el.getAttribute('data-rn-raw');
            if (!raw) return;
            if (mode === 'elapsed') {
                const txt = formatElapsed(raw);
                if (txt) el.textContent = `(${txt})`;
            } else if (mode === 'countdown') {
                const status = el.getAttribute('data-rn-status') || '';
                const txt = formatCountdown(raw, status);
                if (txt) el.textContent = txt;
            }
        });
    }

    setInterval(tickLiveTimes, 30000);

    global.RownaaTime = {
        parseMs,
        formatExact,
        formatElapsed,
        formatCountdown,
        renderBookingTimesHtml,
        tickLiveTimes
    };
})(window);
