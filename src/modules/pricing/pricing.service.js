const pricingRepo = require('./pricing.repository');
const vouchersService = require('../vouchers/vouchers.service');
const platformRepo = require('../platform/platform.repository');
const cache = require('../../infrastructure/cache');
const { AppError } = require('../../middlewares/errorHandler');

class PricingService {
    async getConfig() {
        return await cache.getOrSet('pricing:master_config', async () => {
            return await pricingRepo.getConfig();
        }, 300);
    }

    getPublicSafeConfig(config) {
        if (!config) return config;
        return {
            ...config,
            ambulance: {
                roundTripUsesIntercityRules: Boolean(config.ambulance?.roundTripUsesIntercityRules ?? true),
                categories: (config.ambulance?.categories || [])
                    .filter(c => c.active !== false)
                    .map(c => ({
                        id: c.id,
                        name: c.name,
                        active: c.active !== false,
                        defaultEquipment: Array.isArray(c.defaultEquipment) ? c.defaultEquipment : []
                    }))
            }
        };
    }

    async updateConfig(newConfig) {
        const saved = await pricingRepo.saveConfig(newConfig);
        await cache.del('pricing:master_config');
        return saved;
    }

    _normalizeCategory(id) {
        if (!id) return 'sedan_economy';
        const s = String(id).toLowerCase().replace(/[_-]/g, ' ').trim();
        if (s.includes('economy') || s === 'sedan economy') return 'sedan_economy';
        if (s === 'sedan standard' || s === 'standard sedan' || s === 'standard') return 'sedan_standard';
        if (s.includes('premium') || s.includes('executive')) return 'sedan_premium';
        if (s.includes('noah') || s.includes('voxy')) return 'noah';
        if (s.includes('chander') || s.includes('gari')) return 'chander_gari';
        if (s.includes('hiace') || s.includes('microbus') || s.includes('minibus')) return 'hiace';
        if (s.includes('luxury') || s.includes('prado') || s.includes('camry')) return 'luxury_prado';
        if (s === 'sedan') return 'sedan_standard';
        return id;
    }

    _normalizeZone(id) {
        if (!id) return 'zone3';
        const s = String(id).toLowerCase().trim();
        if (s === 'zone1' || s === 'z1' || s.includes('core') || s.includes('uttara') || s.includes('diabari') || s.includes('nikunja')) return 'zone1';
        if (s === 'zone2' || s === 'z2' || s.includes('khilkhet') || s.includes('tongi') || s.includes('dakshinkhan')) return 'zone2';
        if (s === 'zone3' || s === 'z3' || s.includes('gulshan') || s.includes('banani') || s.includes('bashundhara') || s === 'dhaka_north') return 'zone3';
        if (s === 'zone4' || s === 'z4' || s.includes('badda') || s.includes('tejgaon') || s.includes('rampura') || s.includes('hatirjheel')) return 'zone4';
        if (s === 'zone5' || s === 'z5' || s.includes('mirpur') || s.includes('pallabi') || s.includes('kafrul')) return 'zone5';
        if (s === 'zone6' || s === 'z6' || s.includes('motijheel') || s.includes('dhanmondi') || s.includes('shahbagh') || s.includes('mohammadpur') || s === 'dhaka_south') return 'zone6';
        if (s === 'zone7' || s === 'z7' || s.includes('old dhaka') || s.includes('lalbagh') || s.includes('wari') || s.includes('jatrabari') || s.includes('sadarghat')) return 'zone7';
        if (s === 'zone8' || s === 'z8' || s.includes('savar') || s.includes('ashulia') || s.includes('narayanganj') || s.includes('keraniganj') || s.includes('outskirts')) return 'zone8';
        return id;
    }

    async _evaluatePromoDiscount(amount, promoCode, service = '', userId = null) {
        const cleanCode = promoCode ? String(promoCode).trim().toUpperCase() : '';
        if (!cleanCode) return { discount: 0, promoValid: false, promoError: null, voucher: null };
        const res = await vouchersService.evaluateVoucher(cleanCode, { amount, service, userId });
        return {
            discount: res.valid ? res.discountAmount : 0,
            promoValid: res.valid,
            promoError: res.valid ? null : res.error,
            voucher: res.voucher || null
        };
    }

    _matchesInsideDhakaArea(locationStr, areas) {
        if (!locationStr || !String(locationStr).trim()) return null;
        const loc = String(locationStr).toLowerCase().trim();
        const outsideKeywords = [
            'outside dhaka', 'out of dhaka', 'savar', 'ashulia', 'keraniganj',
            'narayanganj', 'gazipur', 'dhamrai', 'highway', 'chittagong', 'chattogram',
            'sylhet', 'cox', 'rajshahi', 'khulna', 'barisal', 'rangpur',
            'mymensingh', 'comilla', 'cumilla', 'bogra', 'bogura', 'jessore', 'jashore'
        ];
        if (outsideKeywords.some(kw => loc.includes(kw))) return false;
        if (loc === 'dhaka' || loc === 'dhaka city' || loc === 'dhaka metro') return true;
        return areas.some(area => {
            const a = String(area).toLowerCase().trim();
            return a && a !== 'dhaka' && loc.includes(a);
        });
    }

    _resolveIsInsideDhaka(pickupLocation, dropoffLocation, explicitFlag, insideDhakaAreas) {
        const areas = Array.isArray(insideDhakaAreas) ? insideDhakaAreas : [];
        const pickupTrimmed = pickupLocation ? String(pickupLocation).trim() : '';
        const dropoffTrimmed = dropoffLocation ? String(dropoffLocation).trim() : '';
        const dropoffLower = dropoffTrimmed.toLowerCase();
        const isGenericDropoff = !dropoffTrimmed || dropoffLower === 'as directed' || dropoffLower === 'destination';

        const hasPickup = Boolean(pickupTrimmed);
        const hasDropoff = !isGenericDropoff;

        if (!hasPickup && !hasDropoff) {
            return explicitFlag !== undefined ? Boolean(explicitFlag) : true;
        }
        if (hasPickup && hasDropoff) {
            return Boolean(this._matchesInsideDhakaArea(pickupTrimmed, areas)) &&
                Boolean(this._matchesInsideDhakaArea(dropoffTrimmed, areas));
        }
        return Boolean(this._matchesInsideDhakaArea(hasPickup ? pickupTrimmed : dropoffTrimmed, areas));
    }

    _computeDistanceTierFare(tier, ruleCfg, distance, isRoundTrip, nights) {
        const extraKmEnabled = ruleCfg.extraKmEnabled !== false;
        const distanceCharge = extraKmEnabled ? (distance * (tier.perKm || 0)) : 0;
        const oneWayPrice = (tier.baseFare || 0) + distanceCharge;

        if (!isRoundTrip) {
            return { oneWayPrice, total: oneWayPrice, isSameDay: false, effectiveNights: 0, surcharge: 0, waitCharge: 0 };
        }

        const maxSameDay = ruleCfg.maxSameDayDistance ?? 250;
        const sameDayPercent = ruleCfg.sameDayReturnChargePercent ?? 50;
        const waitChargePerDay = ruleCfg.dailyWaitingCharge ?? 2000;
        const requestedNights = Number(nights) || 0;

        if (distance <= maxSameDay && requestedNights === 0) {
            const surcharge = Math.round((tier.baseFare || 0) * (sameDayPercent / 100));
            return { oneWayPrice, total: oneWayPrice + surcharge, isSameDay: true, effectiveNights: 0, surcharge, waitCharge: 0 };
        }

        const effectiveNights = distance > maxSameDay ? Math.max(1, requestedNights) : requestedNights;
        const waitCharge = effectiveNights * waitChargePerDay;
        return { oneWayPrice, total: oneWayPrice + waitCharge, isSameDay: false, effectiveNights, surcharge: 0, waitCharge };
    }

    async calculate(params = {}) {
        const {
            service,
            category,
            ambulanceCategoryId,
            vehicleType,
            zone,
            is10Hour = false,
            extraHours = 0,
            isRoundTrip = false,
            nights = 0,
            days = 1,
            direction = 'Airport Drop-off',
            isLateNight = false,
            routeId = 'rt_cox',
            extraDays = 0,
            promoCode,
            subType = 'wedding_groom',
            pickupLocation,
            dropoffLocation,
            isInsideDhaka: explicitInsideDhaka,
            decorationTier = 'none',
            rows,
            vehicleRows
        } = params;

        const distance = Number(params.distance ?? params.distanceKm ?? 0) || 0;
        const rawCategory = category || vehicleType;
        const config = await this.getConfig();
        const normCat = this._normalizeCategory(rawCategory);
        let result = null;

        if (service === 'ambulance') {
            const requestedId = ambulanceCategoryId || rawCategory;
            const cat = (config.ambulance?.categories || []).find(c => c.id === requestedId);
            if (!cat || cat.active === false) {
                throw new AppError('Selected ambulance category is unavailable', 400);
            }

            const intercityRules = config.intercity || {};
            const calc = this._computeDistanceTierFare(cat, { ...intercityRules, extraKmEnabled: true }, distance, isRoundTrip, nights);
            const promoEval = await this._evaluatePromoDiscount(calc.total, promoCode, 'ambulance', params.userId || null);
            const discount = promoEval.discount;
            const netPayable = Math.max(0, calc.total - discount);

            return {
                service: 'Ambulance Service',
                categoryId: cat.id,
                category: cat.name,
                total: calc.total,
                discount,
                vat: 0,
                netPayable,
                hideBreakdown: true
            };
        }

        if (service === 'event_wedding') {
            const ew = config.eventWedding || {};
            const activeRows = Array.isArray(rows) && rows.length > 0
                ? rows
                : (Array.isArray(vehicleRows) && vehicleRows.length > 0
                    ? vehicleRows
                    : [{ category: rawCategory || 'sedan_economy', quantity: Number(params.quantity) || 1 }]);

            const totalCars = activeRows.reduce((sum, r) => sum + (Number(r.quantity) || 0), 0);
            const isInsideDhaka = this._resolveIsInsideDhaka(pickupLocation, dropoffLocation, explicitInsideDhaka, ew.insideDhakaAreas);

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
            if (decTier !== 'none') {
                if (subType !== 'wedding_groom' || !isInsideDhaka) {
                    throw new AppError('Decoration is only available for Wedding Groom Car inside Dhaka', 400);
                }
                if (!['standard', 'premium'].includes(decTier)) {
                    throw new AppError('Invalid decoration tier', 400);
                }
            }

            const rowCat = this._normalizeCategory(activeRows[0]?.category || rawCategory);
            let rawCarFare = 0;
            let pricingSource = '';
            let eventHourlyDetails = {};

            if (!isInsideDhaka) {
                const intercityCfg = config.intercity || {};
                const tiers = intercityCfg.tiers || [];
                const tier = tiers.find(t => t.id === rowCat && t.active !== false) || tiers.find(t => t.id === rowCat) || tiers[0];
                const calc = this._computeDistanceTierFare(tier, intercityCfg, distance, isRoundTrip, nights);
                rawCarFare = calc.total;
                pricingSource = 'intercity_outside_dhaka';
            } else if (subType === 'event') {
                const hCfg = ew.eventInsideDhakaHourly || config.hourly;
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
                eventHourlyDetails = {
                    baseFare: base,
                    includedDistance: includedDist,
                    extraHours: extraHoursRounded,
                    extraHourCharge,
                    extraKm,
                    extraKmCharge
                };
            } else {
                const tableCfg = subType === 'wedding_groom' ? ew.groomInsideDhaka : ew.guestInsideDhaka;
                const tiers = tableCfg?.tiers || config.intercity.tiers;
                const tier = tiers.find(t => t.id === rowCat && t.active !== false) || tiers.find(t => t.id === rowCat) || tiers[0];
                const calc = this._computeDistanceTierFare(tier, tableCfg || config.intercity, distance, isRoundTrip, nights);
                rawCarFare = calc.total;
                pricingSource = subType === 'wedding_groom' ? 'groom_inside_dhaka' : 'guest_inside_dhaka';
            }

            const promoEval = await this._evaluatePromoDiscount(rawCarFare, promoCode, 'event_wedding', params.userId || null);
            const discount = promoEval.discount;
            const carFare = Math.max(0, rawCarFare - discount);
            const decorationCharge = (subType === 'wedding_groom' && isInsideDhaka && decTier !== 'none')
                ? Number(ew.decoration?.[decTier] || 0)
                : 0;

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
                ...eventHourlyDetails,
                rawCarFare,
                carFare,
                decorationTier: decTier,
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

        if (service === 'hourly') {
            const cat = config.hourly.categories.find(c => c.id === normCat) || config.hourly.categories[0];
            const base = is10Hour ? cat.rate10h : cat.rate4h;
            const extraHoursRounded = Math.ceil(Math.max(0, extraHours));
            const extraHourCharge = extraHoursRounded * (cat.extraHour || 250);
            const includedDist = config.hourly.includedDistance || 40;
            const extraKm = distance > includedDist ? distance - includedDist : 0;
            const extraKmCharge = extraKm * (cat.extraKm || 12);
            result = {
                service: 'Hourly Rental',
                category: cat.name,
                package: is10Hour ? '10 Hours' : '4 Hours',
                includedDistance: includedDist,
                baseFare: base,
                extraHours: extraHoursRounded,
                extraHourCharge,
                extraKm,
                extraKmCharge,
                total: base + extraHourCharge + extraKmCharge
            };
        } else if (service === 'intercity') {
            const tier = config.intercity.tiers.find(t => t.id === normCat) || config.intercity.tiers[0];
            const calc = this._computeDistanceTierFare(tier, config.intercity, distance, isRoundTrip, nights);
            if (!isRoundTrip) {
                result = { service: 'Intercity (One-Way)', baseFare: tier.baseFare, distance, perKm: tier.perKm, distanceCharge: distance * tier.perKm, total: calc.oneWayPrice };
            } else if (calc.isSameDay) {
                result = { service: 'Intercity (Round-Trip Same Day)', oneWayPrice: calc.oneWayPrice, returnSurcharge: calc.surcharge, total: calc.total };
            } else {
                result = { service: `Intercity (Round-Trip ${calc.effectiveNights} Nights)`, oneWayPrice: calc.oneWayPrice, nights: calc.effectiveNights, waitCharge: calc.waitCharge, total: calc.total };
            }
        } else if (service === 'airport') {
            const normZone = this._normalizeZone(zone);
            const z = config.airport.zones.find(item => item.id === normZone) || config.airport.zones[0];
            const baseFare = (z.rates && z.rates[normCat] !== undefined) ? z.rates[normCat] : (z.rates?.sedan_economy || 500);
            const roundTripSurcharge = direction === 'Round Trip' ? (config.airport.roundTripSurcharge || 500) : 0;
            const lateNightCharge = isLateNight ? (config.airport.lateNightSurcharge || 300) : 0;
            result = {
                service: 'Airport Transfer',
                zone: z.name,
                category: normCat,
                direction,
                baseFare,
                roundTripSurcharge,
                lateNightCharge,
                freeWaitMinutes: direction === 'Airport Pickup' ? config.airport.freeWaitReceiveInt : config.airport.freeWaitSendOff,
                total: baseFare + roundTripSurcharge + lateNightCharge
            };
        } else if (service === 'corporate') {
            const rates = config.corporate.rates[normCat] || config.corporate.rates['sedan_economy'] || [3000, 2600, 2400, 2150];
            let dailyRate = 0;
            if (days >= 1 && days <= 6) dailyRate = rates[0];
            else if (days >= 7 && days <= 14) dailyRate = rates[1];
            else if (days >= 15 && days <= 29) dailyRate = rates[2];
            else dailyRate = rates[3];

            const maxDays = config.corporate.maxBookingDays || 30;
            const inquiryRequired = days > maxDays;
            result = {
                service: 'Corporate Transport',
                dailyRate,
                days,
                maxBookingDays: maxDays,
                inquiryRequired,
                message: inquiryRequired ? 'For bookings exceeding this limit, our team will contact you to discuss the details and confirm the booking.' : null,
                total: dailyRate * days
            };
        } else if (service === 'tour') {
            const preset = routeId && routeId !== 'custom'
                ? config.tour.routes.find(r => r.id === routeId)
                : null;
            if (preset) {
                const baseFare = (preset.rates && preset.rates[normCat] !== undefined) ? preset.rates[normCat] : 24000;
                const hCat = config.hourly.categories.find(c => c.id === normCat);
                const extraDayRate = hCat ? hCat.rate10h : 2800;
                const extraCharge = extraDays * extraDayRate;
                result = {
                    service: 'Travel & Tour',
                    route: preset.name,
                    days: preset.days,
                    baseFare,
                    extraDays,
                    extraCharge,
                    total: baseFare + extraCharge
                };
            } else {
                const tourDist = Math.max(20, Number(distance) || 180);
                const tourDays = Math.max(1, Number(days) || (1 + Math.max(0, Number(extraDays) || 0)));
                const tourNights = Math.max(0, tourDays - 1);
                const tier = config.intercity.tiers.find(t => t.id === normCat) || config.intercity.tiers[0];
                const calc = this._computeDistanceTierFare(tier, config.intercity, tourDist, true, tourNights);
                const hCat = config.hourly.categories.find(c => c.id === normCat);
                const extraDayRate = hCat ? hCat.rate10h : 2800;
                const extraCharge = extraDays * extraDayRate;
                result = {
                    service: 'Travel & Tour (Custom Route)',
                    route: `${pickupLocation || 'Origin'} ↔ ${dropoffLocation || 'Custom Destination'}`,
                    days: tourDays,
                    distance: tourDist,
                    baseFare: calc.total,
                    extraDays,
                    extraCharge,
                    total: calc.total + extraCharge
                };
            }
        }

        if (!result) {
            result = { service: service || 'Standard', total: 2000 };
        }

        // Apply Admin-managed DB Voucher Code + Configurable Financials (VAT %)
        const promoEval = await this._evaluatePromoDiscount(result.total, promoCode, service, params.userId || null);
        const discount = Math.min(result.total, promoEval.discount);
        const rawSettings = await platformRepo.getAllSettings().catch(() => ({}));
        const finCfg = rawSettings.financials || {};
        const vatEnabled = finCfg.vatEnabled !== false;
        const vatPct = vatEnabled ? (Number(finCfg.vatPercent) >= 0 ? Number(finCfg.vatPercent) : 5) : 0;
        const subtotalAfterDisc = Math.max(0, result.total - discount);
        const vat = vatEnabled ? Math.round(subtotalAfterDisc * (vatPct / 100)) : 0;

        return {
            ...result,
            discount,
            vat,
            vatPercent: vatPct,
            netPayable: Math.max(0, subtotalAfterDisc + vat),
            promoValid: promoCode ? promoEval.promoValid : undefined,
            promoError: promoCode ? promoEval.promoError : undefined,
            appliedVoucher: promoEval.voucher ? { id: promoEval.voucher.id, code: promoEval.voucher.code, title: promoEval.voucher.title } : undefined
        };
    }
}

module.exports = new PricingService();
