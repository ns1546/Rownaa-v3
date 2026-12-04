const db = require('../../config/db');

const DEFAULT_CONFIG = {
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
      { id: 'general_ambulance', name: 'General Ambulance', baseFare: 2500, perKm: 30, active: true, defaultEquipment: ['Stretcher', 'First Aid Kit'] },
      { id: 'ac_ambulance', name: 'AC Ambulance', baseFare: 3500, perKm: 35, active: true, defaultEquipment: ['AC Cabin', 'Stretcher', 'First Aid Kit'] },
      { id: 'icu_oxygen_ambulance', name: 'ICU / Oxygen Ambulance', baseFare: 5000, perKm: 50, active: true, defaultEquipment: ['Oxygen Cylinder', 'ICU Monitor', 'Ventilator Support', 'Stretcher'] },
      { id: 'freezer_van', name: 'Freezer Van (Deceased)', baseFare: 4500, perKm: 45, active: true, defaultEquipment: ['Deep Freezer Unit', 'Temperature Control'] }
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

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

class PricingRepository {
    _backfillDefaults(target, defaults) {
        let changed = false;
        for (const key of Object.keys(defaults)) {
            if (target[key] === undefined || target[key] === null) {
                target[key] = clone(defaults[key]);
                changed = true;
            } else if (
                typeof defaults[key] === 'object' &&
                !Array.isArray(defaults[key]) &&
                typeof target[key] === 'object' &&
                !Array.isArray(target[key])
            ) {
                if (this._backfillDefaults(target[key], defaults[key])) {
                    changed = true;
                }
            }
        }
        return changed;
    }

    async getConfig() {
        const row = await db.queryOne("SELECT configData FROM pricing_config WHERE configKey = 'master_pricing'");
        if (!row || !row.configData) {
            const initial = clone(DEFAULT_CONFIG);
            await this._writeConfig(initial);
            return initial;
        }
        try {
            const parsed = JSON.parse(row.configData);
            // Migrate only if stored config is ancient pre-v1 schema
            if (!parsed.hourly || !parsed.hourly.categories || parsed.hourly.categories.length < 7 || 
                !parsed.airport || !parsed.airport.zones || parsed.airport.zones.length < 8 || 
                parsed.hourly.includedDistance <= 10 || 
                (parsed.corporate?.rates?.sedan_economy && parsed.corporate.rates.sedan_economy[0] > 10000)) {
                const migrated = clone(DEFAULT_CONFIG);
                await this._writeConfig(migrated);
                return migrated;
            }

            // Non-destructive backfill for v2 keys without wiping existing custom rates
            let changed = this._backfillDefaults(parsed, DEFAULT_CONFIG);
            if (parsed.intercity && Array.isArray(parsed.intercity.tiers)) {
                if (!parsed.intercity.tiers.some(t => t.id === 'luxury_prado')) {
                    const pradoTier = DEFAULT_CONFIG.intercity.tiers.find(t => t.id === 'luxury_prado');
                    if (pradoTier) {
                        parsed.intercity.tiers.push(clone(pradoTier));
                        changed = true;
                    }
                }
            }

            if (changed) {
                await this._writeConfig(parsed);
            }
            return parsed;
        } catch (e) {
            return clone(DEFAULT_CONFIG);
        }
    }

    _deepMerge(target, source) {
        const out = { ...target };
        for (const key of Object.keys(source || {})) {
            if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
            if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
                out[key] = this._deepMerge(target[key] || {}, source[key]);
            } else {
                out[key] = source[key];
            }
        }
        return out;
    }

    async _writeConfig(configObj) {
        const jsonStr = JSON.stringify(configObj);
        const now = new Date().toISOString();
        await db.execute(
            `INSERT INTO pricing_config (id, configKey, configData, updatedAt)
             VALUES ('cfg-1', 'master_pricing', ?, ?)
             ON CONFLICT(configKey) DO UPDATE SET
                configData = excluded.configData,
                updatedAt = excluded.updatedAt`,
            [jsonStr, now]
        );
        return configObj;
    }

    async saveConfig(partialConfig) {
        let current = {};
        try {
            const row = await db.queryOne("SELECT configData FROM pricing_config WHERE configKey = 'master_pricing'");
            if (row && row.configData) {
                current = JSON.parse(row.configData);
            } else {
                current = clone(DEFAULT_CONFIG);
            }
        } catch (e) {
            current = clone(DEFAULT_CONFIG);
        }

        const merged = this._deepMerge(this._deepMerge(clone(DEFAULT_CONFIG), current), partialConfig);
        return await this._writeConfig(merged);
    }
}

module.exports = new PricingRepository();
