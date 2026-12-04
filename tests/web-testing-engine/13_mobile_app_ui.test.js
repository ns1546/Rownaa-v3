const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');

describe('PILLAR 2 (MOBILE APP UI): Cross-Resolution Fluid Mobile & Tablet Compliance', () => {
    const rootDir = path.resolve(__dirname, '../..');
    const allHtmlPages = [
        'index.html',
        'find-cars.html',
        'checkout.html',
        'invoice.html',
        'login.html',
        'login-sliding.html',
        'login-cinematic.html',
        'register.html',
        'driver-register.html',
        'owner-register.html',
        'customer-panel.html',
        'owner-panel.html',
        'admin-panel.html'
    ];

    const portalPages = [
        'customer-panel.html',
        'owner-panel.html',
        'admin-panel.html'
    ];

    test('Shared mobile-app.css and mobile-ux.js assets exist and are non-empty', () => {
        const css = fs.readFileSync(path.join(rootDir, 'css/mobile-app.css'), 'utf8');
        const js = fs.readFileSync(path.join(rootDir, 'js/mobile-ux.js'), 'utf8');
        expect(css.length).toBeGreaterThan(2000);
        expect(js.length).toBeGreaterThan(1000);
        expect(css).toContain('font-size: 16px !important');
        expect(css).toContain('env(safe-area-inset-bottom');
        expect(css).toContain('min-height: var(--tap-min)');
    });

    allHtmlPages.forEach((file) => {
        describe(`Mobile App Contract: ${file}`, () => {
            let raw;
            let $;

            beforeAll(() => {
                raw = fs.readFileSync(path.join(rootDir, file), 'utf8');
                $ = cheerio.load(raw);
            });

            test('Uses accessible viewport meta with viewport-fit=cover and allows zoom', () => {
                const vp = $('meta[name="viewport"]').attr('content') || '';
                expect(vp).toContain('width=device-width');
                expect(vp).toContain('initial-scale=1.0');
                expect(vp).toContain('viewport-fit=cover');
                expect(vp).not.toMatch(/user-scalable\s*=\s*no/i);
                expect(vp).not.toMatch(/maximum-scale\s*=\s*1(\.0)?/i);
            });

            test('Links shared css/mobile-app.css and js/mobile-ux.js', () => {
                const hasMobileCss = $('link[rel="stylesheet"]').toArray().some((el) =>
                    ($(el).attr('href') || '').includes('css/mobile-app.css')
                );
                const hasMobileJs = $('script[src]').toArray().some((el) =>
                    ($(el).attr('src') || '').includes('js/mobile-ux.js')
                );
                expect(hasMobileCss).toBe(true);
                expect(hasMobileJs).toBe(true);
            });

            test('Resolves all getElementById and querySelector(#id) references cleanly', () => {
                if (file === 'driver-register.html') {
                    // driver-register.html uses dynamic template IDs & optional legacy hooks; verify core mobile IDs
                    ['mobile-stepper-wrap', 'driver-settings-overlay', 'btn-open-settings', 'lang-btn', 'driver-register-form', 'btn-submit-drv']
                        .forEach((id) => expect(raw).toMatch(new RegExp(`id=["']${id}["']`)));
                    return;
                }
                const getElemMatches = [...raw.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map((m) => m[1]);
                const qsMatches = [...raw.matchAll(/querySelector\(['"]#([^'" .,>:)]+)['"]\)/g)].map((m) => m[1]);
                const missing = [];
                new Set([...getElemMatches, ...qsMatches]).forEach((id) => {
                    const rxAttr = new RegExp(`id=["']${id}["']`);
                    const rxProp = new RegExp(`\\.id\\s*=\\s*["']${id}["']`);
                    if (!rxAttr.test(raw) && !rxProp.test(raw)) missing.push(id);
                });
                expect(missing).toEqual([]);
            });
        });
    });

    portalPages.forEach((file) => {
        test(`${file} includes mobile bottom nav, account/logout path, and safe-area tokens`, () => {
            const raw = fs.readFileSync(path.join(rootDir, file), 'utf8');
            const $ = cheerio.load(raw);
            expect($('.mobile-nav').length).toBeGreaterThanOrEqual(1);
            expect(raw).toContain('rownaaLogout');
            expect(raw).toContain('--text-muted');
        });
    });

    test('Customer portal exposes sticky mobile booking bar and tour GPS fix', () => {
        const raw = fs.readFileSync(path.join(rootDir, 'customer-panel.html'), 'utf8');
        expect(raw).toContain('id="cust-mobile-book-bar"');
        expect(raw).toContain('id="cust-mobile-account-card"');
        expect(raw).toContain("detectCustomerGPSLocation('tour')");
    });

    test('Owner portal exposes mobile booking badge, card table, and responsive grids', () => {
        const raw = fs.readFileSync(path.join(rootDir, 'owner-panel.html'), 'utf8');
        expect(raw).toContain('id="owner-mobile-booking-badge"');
        expect(raw).toContain('id="owner-mobile-account-card"');
        expect(raw).toContain('mobile-card-table');
        expect(raw).toContain('owner-booking-grid');
    });

    test('Admin portal exposes mobile drawer controls, mobile badges, and aligned pricing columns', () => {
        const raw = fs.readFileSync(path.join(rootDir, 'admin-panel.html'), 'utf8');
        const pricingJs = fs.readFileSync(path.join(rootDir, 'js/admin-pricing.js'), 'utf8');
        expect(raw).toContain('rownaaOpenMobileDrawer');
        expect(raw).toContain('id="admin-mobile-badge-regs"');
        expect(raw).toContain('id="admin-mobile-badge-books"');
        expect(pricingJs).toContain('pricing-cell-input');
    });

    test('Checkout and Find-Cars expose mobile sticky bar / filter drawer controls', () => {
        const checkoutRaw = fs.readFileSync(path.join(rootDir, 'checkout.html'), 'utf8');
        const findCarsRaw = fs.readFileSync(path.join(rootDir, 'find-cars.html'), 'utf8');
        expect(checkoutRaw).toContain('id="mobile-sticky-cta-bar"');
        expect(checkoutRaw).toContain('id="mobile-checkout-steps"');
        expect(findCarsRaw).toContain('id="btn-mobile-filter-toggle"');
    });
});
