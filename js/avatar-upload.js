(function (global) {
    'use strict';

    function isSafeImageSrc(src) {
        if (!src || typeof src !== 'string') return false;
        const trimmed = src.trim();
        return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
            /^https?:\/\//i.test(trimmed) ||
            trimmed.startsWith('/uploads/');
    }

    function applyToElement(el, avatarUrl, fallbackInitials) {
        if (!el) return;
        if (isSafeImageSrc(avatarUrl)) {
            el.textContent = '';
            el.style.overflow = 'hidden';
            const img = document.createElement('img');
            img.src = avatarUrl.trim();
            img.alt = 'Profile picture';
            img.style.width = '100%';
            img.style.height = '100%';
            img.style.objectFit = 'cover';
            img.style.borderRadius = 'inherit';
            img.style.display = 'block';
            img.onerror = function () {
                el.textContent = fallbackInitials || 'U';
            };
            el.appendChild(img);
        } else {
            el.textContent = fallbackInitials || 'U';
        }
    }

    function applyToIds(ids, avatarUrl, fallbackInitials) {
        (ids || []).forEach(function (id) {
            applyToElement(document.getElementById(id), avatarUrl, fallbackInitials);
        });
    }

    function compressFile(file, maxDim) {
        maxDim = maxDim || 256;
        return new Promise(function (resolve, reject) {
            if (!file || !String(file.type || '').startsWith('image/')) {
                return reject(new Error('Please select a valid image file (PNG, JPG, or WebP).'));
            }
            if (file.size > 10 * 1024 * 1024) {
                return reject(new Error('Image file is too large (max 10 MB).'));
            }
            const reader = new FileReader();
            reader.onerror = function () { reject(new Error('Failed to read image file.')); };
            reader.onload = function (ev) {
                const img = new Image();
                img.onerror = function () { reject(new Error('Invalid or corrupted image file.')); };
                img.onload = function () {
                    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                    const w = Math.max(1, Math.round((img.width || maxDim) * scale));
                    const h = Math.max(1, Math.round((img.height || maxDim) * scale));
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve(canvas.toDataURL('image/jpeg', 0.82));
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(file);
        });
    }

    async function saveAvatar(avatarValue, extraHeaders) {
        const headers = Object.assign({ 'Content-Type': 'application/json' }, extraHeaders || {});
        if (!headers.Authorization) {
            try {
                const tok = localStorage.getItem('rownaa_token') || localStorage.getItem('rownaa_session_token');
                if (tok && !tok.startsWith('demo-token-')) {
                    headers.Authorization = 'Bearer ' + tok;
                }
            } catch (_) { }
        }
        const res = await fetch('/api/users/profile', {
            method: 'PUT',
            credentials: 'include',
            headers: headers,
            body: JSON.stringify({ avatar: avatarValue })
        });
        const data = await res.json().catch(function () { return {}; });
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'Failed to update profile picture.');
        }
        if (global.AppState && global.AppState.user && data.user) {
            global.AppState.user.avatar = data.user.avatar || null;
        }
        return data.user;
    }

    global.RownaaAvatar = {
        applyToElement: applyToElement,
        applyToIds: applyToIds,
        compressFile: compressFile,
        saveAvatar: saveAvatar
    };
})(window);
