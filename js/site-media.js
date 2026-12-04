(function (global) {
    'use strict';

    const SLOT_ASSET_MAP = [
        { key: 'logo', match: 'assets/rownaa-logo.png' },
        { key: 'heroLineup', match: 'assets/hero-cars-lineup.png' },
        { key: 'doorstepPhoto', match: 'assets/step-through-door.jpg' },
        { key: 'doorstepCutout', match: 'assets/step-through-door-cutout.png' },
        { key: 'earnDriver', match: 'assets/rownaa-earn-driver.jpg' },
        { key: 'earnOwner', match: 'assets/rownaa-earn-owner.jpg' },
        { key: 'nationwideMap', match: 'assets/real/nationwide-corporate-bd.png' },
        { key: 'fleetAxio', match: 'assets/real/toyota-axio.jpg' },
        { key: 'fleetPremio', match: 'assets/real/toyota-premio.jpg' },
        { key: 'fleetNoah', match: 'assets/real/toyota-noah.jpg' },
        { key: 'fleetHiace', match: 'assets/real/toyota-hiace.jpg' },
        { key: 'fleetPrado', match: 'assets/real/toyota-prado.jpg' }
    ];

    function applySitePhotos(sitePhotos) {
        if (!sitePhotos || typeof sitePhotos !== 'object') return;
        const imgs = document.querySelectorAll('img');
        imgs.forEach((img) => {
            const origSrc = img.dataset.origSrc || img.getAttribute('src') || '';
            if (!origSrc) return;
            for (const slot of SLOT_ASSET_MAP) {
                if (origSrc.includes(slot.match)) {
                    if (!img.dataset.origSrc) img.dataset.origSrc = origSrc;
                    const customUrl = sitePhotos[slot.key];
                    if (customUrl && typeof customUrl === 'string' && (customUrl.startsWith('/assets/') || customUrl.startsWith('https://'))) {
                        img.src = customUrl;
                    }
                    break;
                }
            }
        });
    }

    async function hydrateSiteMedia() {
        if (global.location.protocol === 'file:') return;
        try {
            const res = await fetch('/api/settings', { credentials: 'include' });
            if (!res.ok) return;
            const data = await res.json();
            if (data?.settings?.sitePhotos) {
                applySitePhotos(data.settings.sitePhotos);
            }
        } catch (_) { }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', hydrateSiteMedia);
    } else {
        hydrateSiteMedia();
    }
    global.addEventListener('settingsUpdated', hydrateSiteMedia);

    global.RownaaSiteMedia = { applySitePhotos, hydrateSiteMedia, SLOT_ASSET_MAP };
})(window);
