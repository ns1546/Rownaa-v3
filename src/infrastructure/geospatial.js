// ============================================================================
// ROWNAA ENTERPRISE GEOSPATIAL, GEOCODING & ROAD-ROUTING ENGINE
// Real Road Distance (OSRM), Multi-Provider POI Geocoding (Photon + Nominatim),
// Curated Bangladesh Landmark Atlas & Fleet-to-Customer Proximity Matching
// ============================================================================

const cache = require('./cache');

const EARTH_RADIUS_KM = 6371;
const BD_BOUNDS = { minLat: 20.3, maxLat: 26.8, minLng: 87.9, maxLng: 92.8 };

// Verified Geospatial Coordinates for Bangladesh Hubs & Dhaka Mega-Zones
const BASE_ZONES = {
    'airport':      { id: 'airport', zone: 'Dhaka Airport', name: 'Hazrat Shahjalal International Airport (DAC)', lat: 23.8433, lng: 90.4043, trafficFactor: 1.15 },
    'gulshan':      { id: 'gulshan', zone: 'Gulshan 2', name: 'Gulshan Diplomatic Zone & Circle 2', lat: 23.7936, lng: 90.4137, trafficFactor: 1.35 },
    'banani':       { id: 'banani', zone: 'Banani', name: 'Banani Commercial Area', lat: 23.7937, lng: 90.4043, trafficFactor: 1.3 },
    'uttara':       { id: 'uttara', zone: 'Uttara', name: 'Uttara Residential Model Town', lat: 23.8759, lng: 90.3795, trafficFactor: 1.2 },
    'dhanmondi':    { id: 'dhanmondi', zone: 'Dhanmondi', name: 'Dhanmondi 27 & Satmasjid Road', lat: 23.7511, lng: 90.3775, trafficFactor: 1.45 },
    'mirpur':       { id: 'mirpur', zone: 'Mirpur', name: 'Mirpur 10 Circle & DOHS', lat: 23.8071, lng: 90.3686, trafficFactor: 1.3 },
    'motijheel':    { id: 'motijheel', zone: 'Motijheel', name: 'Motijheel Commercial Area (Shapla Chattar)', lat: 23.7290, lng: 90.4180, trafficFactor: 1.55 },
    'bashundhara':  { id: 'bashundhara', zone: 'Bashundhara', name: 'Bashundhara R/A', lat: 23.8160, lng: 90.4280, trafficFactor: 1.2 },
    'mohammadpur':  { id: 'mohammadpur', zone: 'Mohammadpur', name: 'Mohammadpur Town Hall & Bosila', lat: 23.7658, lng: 90.3584, trafficFactor: 1.4 },
    'baridhara':    { id: 'baridhara', zone: 'Baridhara', name: 'Baridhara Diplomatic Zone & DOHS', lat: 23.8027, lng: 90.4215, trafficFactor: 1.25 },
    'mohakhali':    { id: 'mohakhali', zone: 'Mohakhali', name: 'Mohakhali DOHS & Flyover', lat: 23.7829, lng: 90.3941, trafficFactor: 1.4 },
    'tejgaon':      { id: 'tejgaon', zone: 'Tejgaon', name: 'Tejgaon / Farmgate / Karwan Bazar', lat: 23.7540, lng: 90.3920, trafficFactor: 1.45 },
    'badda':        { id: 'badda', zone: 'Badda', name: 'Badda / Rampura / Aftabnagar', lat: 23.7760, lng: 90.4250, trafficFactor: 1.4 },
    'old_dhaka':    { id: 'old_dhaka', zone: 'Old Dhaka', name: 'Old Dhaka / Wari / Lalbagh / Sadarghat', lat: 23.7165, lng: 90.4025, trafficFactor: 1.6 },
    'savar':        { id: 'savar', zone: 'Savar', name: 'Savar / Ashulia / DEPZ', lat: 23.8583, lng: 90.2667, trafficFactor: 1.2 },
    'gazipur':      { id: 'gazipur', zone: 'Gazipur', name: 'Gazipur Chowrasta & Tongi', lat: 23.9999, lng: 90.4203, trafficFactor: 1.2 },
    'narayanganj':  { id: 'narayanganj', zone: 'Narayanganj', name: 'Narayanganj Chashara', lat: 23.6238, lng: 90.5000, trafficFactor: 1.25 },
    'chittagong':   { id: 'chittagong', zone: 'Chittagong', name: 'Chattogram (GEC Circle / Agrabad)', lat: 22.3569, lng: 91.8215, trafficFactor: 1.1 },
    'sylhet':       { id: 'sylhet', zone: 'Sylhet', name: 'Sylhet Zindabazar & Airport', lat: 24.8949, lng: 91.8687, trafficFactor: 1.05 },
    'coxsbazar':    { id: 'coxsbazar', zone: "Cox's Bazar", name: "Cox's Bazar Marine Drive & Kolatoli", lat: 21.4272, lng: 91.9800, trafficFactor: 1.05 },
    'rajshahi':     { id: 'rajshahi', zone: 'Rajshahi', name: 'Rajshahi Zero Point & Padma', lat: 24.3636, lng: 88.6241, trafficFactor: 1.05 },
    'khulna':       { id: 'khulna', zone: 'Khulna', name: 'Khulna Shibbari More', lat: 22.8456, lng: 89.5403, trafficFactor: 1.05 },
    'barisal':      { id: 'barisal', zone: 'Barisal', name: 'Barisal Nathullabad & Sadar', lat: 22.7010, lng: 90.3535, trafficFactor: 1.05 },
    'rangpur':      { id: 'rangpur', zone: 'Rangpur', name: 'Rangpur Jahaj Company More', lat: 25.7439, lng: 89.2752, trafficFactor: 1.05 },
    'mymensingh':   { id: 'mymensingh', zone: 'Mymensingh', name: 'Mymensingh Town Hall', lat: 24.7471, lng: 90.4203, trafficFactor: 1.05 },
    'cumilla':      { id: 'cumilla', zone: 'Cumilla', name: 'Cumilla Kandirpar & Paduar Bazar', lat: 23.4607, lng: 91.1809, trafficFactor: 1.05 }
};

// Detailed Verified Bangladesh POI & Street Atlas (Instant 0ms match + fallback)
const LANDMARKS_DB = [
    { name: 'Hazrat Shahjalal International Airport (Terminal 1 & 2)', area: 'Airport Road, Kurmitola, Dhaka', category: 'Airport', lat: 23.8433, lng: 90.4048, zone: 'Dhaka Airport' },
    { name: 'Hazrat Shahjalal International Airport (Terminal 3)', area: 'Ashkona, Kurmitola, Dhaka', category: 'Airport', lat: 23.8512, lng: 90.4036, zone: 'Dhaka Airport' },
    { name: 'Gulshan 2 Circle', area: 'Gulshan Avenue, Dhaka 1212', category: 'Hub', lat: 23.7936, lng: 90.4137, zone: 'Gulshan 2' },
    { name: 'Gulshan 1 Circle', area: 'Gulshan South Avenue, Dhaka 1212', category: 'Hub', lat: 23.7785, lng: 90.4158, zone: 'Gulshan 2' },
    { name: 'Police Plaza Concord', area: 'Gulshan 1, Hatirjheel, Dhaka', category: 'Mall', lat: 23.7747, lng: 90.4167, zone: 'Gulshan 2' },
    { name: 'Banani Road 11', area: 'Block D, Banani, Dhaka 1213', category: 'Street', lat: 23.7937, lng: 90.4043, zone: 'Banani' },
    { name: 'Kemal Ataturk Avenue', area: 'Banani Commercial Area, Dhaka', category: 'Street', lat: 23.7930, lng: 90.4060, zone: 'Banani' },
    { name: 'Banani DOHS', area: 'Road 1-8, Banani, Dhaka', category: 'Residential', lat: 23.8023, lng: 90.3958, zone: 'Banani' },
    { name: 'Evercare Hospital Dhaka', area: 'Plot 81, Block E, Bashundhara R/A, Dhaka', category: 'Hospital', lat: 23.8101, lng: 90.4312, zone: 'Bashundhara' },
    { name: 'Jamuna Future Park', area: 'KA-244, Kuril, Progoti Sarani, Dhaka', category: 'Mall', lat: 23.8133, lng: 90.4245, zone: 'Bashundhara' },
    { name: 'North South University (NSU)', area: 'Block B, Bashundhara R/A, Dhaka', category: 'University', lat: 23.8151, lng: 90.4255, zone: 'Bashundhara' },
    { name: 'United Hospital Limited', area: 'Plot 15, Road 71, Gulshan 2, Dhaka', category: 'Hospital', lat: 23.8049, lng: 90.4157, zone: 'Gulshan 2' },
    { name: 'Baridhara Diplomatic Zone', area: 'Park Road, Baridhara, Dhaka', category: 'Diplomatic', lat: 23.8027, lng: 90.4215, zone: 'Baridhara' },
    { name: 'Baridhara DOHS', area: 'Kalachandpur, Dhaka 1206', category: 'Residential', lat: 23.8118, lng: 90.4128, zone: 'Baridhara' },
    { name: 'Uttara Sector 3 (Rabindra Sarani)', area: 'Uttara, Dhaka 1230', category: 'Residential', lat: 23.8669, lng: 90.3988, zone: 'Uttara' },
    { name: 'Uttara Sector 7 (Rajlakshmi)', area: 'Dhaka-Mymensingh Hwy, Uttara, Dhaka', category: 'Hub', lat: 23.8692, lng: 90.4000, zone: 'Uttara' },
    { name: 'Uttara Sector 11 (Sonargaon Janapath)', area: 'Uttara, Dhaka 1230', category: 'Residential', lat: 23.8794, lng: 90.3886, zone: 'Uttara' },
    { name: 'Uttara North Metro Station (Diabari)', area: 'Diabari, Uttara, Dhaka', category: 'Metro Station', lat: 23.8691, lng: 90.3676, zone: 'Uttara' },
    { name: 'Milestone College & Campus', area: 'Uttara Sector 11 / Diabari, Dhaka', category: 'Campus', lat: 23.8757, lng: 90.3802, zone: 'Uttara' },
    { name: 'Dhanmondi 27 (Rapa Plaza / Mirpur Rd)', area: 'Dhanmondi, Dhaka 1209', category: 'Hub', lat: 23.7534, lng: 90.3770, zone: 'Dhanmondi' },
    { name: 'Dhanmondi 32 (Lakeside)', area: 'Mirpur Road, Dhanmondi, Dhaka', category: 'Landmark', lat: 23.7513, lng: 90.3774, zone: 'Dhanmondi' },
    { name: 'Square Hospital Limited', area: '18/F Bir Uttam Qazi Nuruzzaman Sarak, Panthapath, Dhaka', category: 'Hospital', lat: 23.7529, lng: 90.3816, zone: 'Dhanmondi' },
    { name: 'Labaid Specialized Hospital', area: 'House 06, Road 04, Dhanmondi, Dhaka', category: 'Hospital', lat: 23.7418, lng: 90.3831, zone: 'Dhanmondi' },
    { name: 'Shimanto Square & Rifles Square', area: 'Dhanmondi Road 2, Dhaka', category: 'Mall', lat: 23.7389, lng: 90.3749, zone: 'Dhanmondi' },
    { name: 'Bashundhara City Shopping Complex', area: 'Panthapath, Karwan Bazar, Dhaka', category: 'Mall', lat: 23.7509, lng: 90.3905, zone: 'Tejgaon' },
    { name: 'Karwan Bazar Metro & CA Bhaban', area: 'Kazi Nazrul Islam Ave, Dhaka', category: 'Commercial', lat: 23.7510, lng: 90.3930, zone: 'Tejgaon' },
    { name: 'Farmgate Metro Station & Overbridge', area: 'Tejgaon, Dhaka 1215', category: 'Metro Station', lat: 23.7561, lng: 90.3895, zone: 'Tejgaon' },
    { name: 'Dhaka Medical College Hospital (DMCH)', area: 'Secretariat Rd, Shahbagh, Dhaka', category: 'Hospital', lat: 23.7259, lng: 90.3976, zone: 'Motijheel' },
    { name: 'BSMMU (PG Hospital) Shahbagh', area: 'Shahbagh Circle, Dhaka 1000', category: 'Hospital', lat: 23.7391, lng: 90.3955, zone: 'Dhanmondi' },
    { name: 'University of Dhaka (TSC)', area: 'Shahbagh, Dhaka 1000', category: 'University', lat: 23.7337, lng: 90.3956, zone: 'Motijheel' },
    { name: 'Motijheel Shapla Chattar', area: 'Motijheel C/A, Dhaka 1000', category: 'Commercial', lat: 23.7290, lng: 90.4180, zone: 'Motijheel' },
    { name: 'Kamalapur Railway Station', area: 'Motijheel, Dhaka 1217', category: 'Transit', lat: 23.7314, lng: 90.4253, zone: 'Motijheel' },
    { name: 'Mirpur 10 Circle & Metro Station', area: 'Begum Rokeya Sarani, Mirpur, Dhaka', category: 'Metro Station', lat: 23.8071, lng: 90.3686, zone: 'Mirpur' },
    { name: 'Mirpur 11 Metro Station', area: 'Mirpur, Dhaka 1216', category: 'Metro Station', lat: 23.8185, lng: 90.3652, zone: 'Mirpur' },
    { name: 'Mirpur DOHS', area: 'Pallabi, Mirpur, Dhaka 1216', category: 'Residential', lat: 23.8340, lng: 90.3690, zone: 'Mirpur' },
    { name: 'Sher-e-Bangla National Cricket Stadium', area: 'Mirpur 2, Dhaka 1216', category: 'Stadium', lat: 23.8069, lng: 90.3636, zone: 'Mirpur' },
    { name: 'Mohakhali Inter-District Bus Terminal', area: 'Shaheed Tajuddin Ahmed Sarani, Dhaka', category: 'Transit', lat: 23.7764, lng: 90.4002, zone: 'Mohakhali' },
    { name: 'Mohakhali DOHS', area: 'Mohakhali, Dhaka 1206', category: 'Residential', lat: 23.7829, lng: 90.3941, zone: 'Mohakhali' },
    { name: 'BRAC University Merul Badda', area: 'Kha 224 Bir Uttam Rafiqul Islam Ave, Badda, Dhaka', category: 'University', lat: 23.7729, lng: 90.4255, zone: 'Badda' },
    { name: 'Hatirjheel Amphitheatre & Police Plaza', area: 'Hatirjheel Link Rd, Dhaka', category: 'Landmark', lat: 23.7679, lng: 90.4094, zone: 'Badda' },
    { name: 'Mohammadpur Town Hall Market', area: 'Asad Avenue, Mohammadpur, Dhaka', category: 'Hub', lat: 23.7658, lng: 90.3584, zone: 'Mohammadpur' },
    { name: 'Gabtoli Inter-District Bus Terminal', area: 'Mirpur Rd, Gabtoli, Dhaka', category: 'Transit', lat: 23.7834, lng: 90.3446, zone: 'Mohammadpur' },
    { name: 'Sadarghat River Launch Terminal', area: 'Buriganga Riverfront, Old Dhaka', category: 'Transit', lat: 23.7050, lng: 90.4110, zone: 'Old Dhaka' },
    { name: 'Lalbagh Fort', area: 'Lalbagh Rd, Old Dhaka 1211', category: 'Landmark', lat: 23.7190, lng: 90.3880, zone: 'Old Dhaka' },
    { name: 'Jatrabari Flyover Plaza', area: 'Jatrabari, Dhaka 1204', category: 'Transit', lat: 23.7104, lng: 90.4354, zone: 'Old Dhaka' },
    { name: 'Savar City Centre & EPZ', area: 'Dhaka-Aricha Hwy, Savar', category: 'Outskirts', lat: 23.8583, lng: 90.2667, zone: 'Savar' },
    { name: 'Gazipur Chowrasta', area: 'Joydebpur, Gazipur', category: 'Outskirts', lat: 23.9888, lng: 90.3826, zone: 'Gazipur' },
    { name: 'Narayanganj Chashara Square', area: 'Bangabandhu Rd, Narayanganj', category: 'Outskirts', lat: 23.6238, lng: 90.4995, zone: 'Narayanganj' },
    { name: 'Chattogram GEC Circle', area: 'CDA Avenue, Nasirabad, Chattogram', category: 'Intercity', lat: 22.3587, lng: 91.8215, zone: 'Chittagong' },
    { name: 'Chattogram Agrabad Commercial Area', area: 'Double Mooring, Chattogram', category: 'Intercity', lat: 22.3240, lng: 91.8120, zone: 'Chittagong' },
    { name: 'Shah Amanat International Airport (CGP)', area: 'Patenga, Chattogram', category: 'Airport', lat: 22.2496, lng: 91.8133, zone: 'Chittagong' },
    { name: 'Sylhet Zindabazar Point', area: 'Sylhet Sadar, Sylhet', category: 'Intercity', lat: 24.8949, lng: 91.8687, zone: 'Sylhet' },
    { name: 'Osmani International Airport (ZYL)', area: 'Airport Rd, Sylhet', category: 'Airport', lat: 24.9632, lng: 91.8668, zone: 'Sylhet' },
    { name: "Cox's Bazar Kolatoli Beach Circle", area: "Marine Drive, Cox's Bazar", category: 'Intercity', lat: 21.4270, lng: 91.9800, zone: "Cox's Bazar" },
    { name: 'Rajshahi Zero Point (Shaheb Bazar)', area: 'Rajshahi City', category: 'Intercity', lat: 24.3636, lng: 88.6001, zone: 'Rajshahi' },
    { name: 'Khulna Shibbari More', area: 'KDA Avenue, Khulna', category: 'Intercity', lat: 22.8200, lng: 89.5535, zone: 'Khulna' },
    { name: 'Cumilla Kandirpar', area: 'Cumilla Sadar, Cumilla', category: 'Intercity', lat: 23.4607, lng: 91.1809, zone: 'Cumilla' },
    { name: 'Sreemangal Tea Resort & BTRI', area: 'Sreemangal, Moulvibazar', category: 'Tour', lat: 24.3065, lng: 91.7296, zone: 'Sylhet' },
    { name: 'Sajek Valley (Ruilui Para)', area: 'Baghaichhari, Rangamati', category: 'Tour', lat: 23.3820, lng: 92.2938, zone: 'Chittagong' },
    { name: 'Bandarban Nilgiri & Town', area: 'Bandarban Hill District', category: 'Tour', lat: 22.1953, lng: 92.2184, zone: 'Chittagong' },
    { name: 'Rangamati Kaptai Lake & Hanging Bridge', area: 'Rangamati Sadar', category: 'Tour', lat: 22.6533, lng: 92.1789, zone: 'Chittagong' },
    { name: 'Kuakata Sea Beach', area: 'Kalapara, Patuakhali', category: 'Tour', lat: 21.8167, lng: 90.1194, zone: 'Barisal' },
    { name: 'Jaflong Zero Point', area: 'Gowainghat, Sylhet', category: 'Tour', lat: 25.1636, lng: 92.0175, zone: 'Sylhet' },
    { name: "Cox's Bazar Inani Beach", area: "Ukhia, Cox's Bazar", category: 'Tour', lat: 21.2248, lng: 92.0493, zone: "Cox's Bazar" },
    { name: 'Purbachal 300 Feet Express Highway', area: 'Sector 1, Purbachal, Dhaka', category: 'Hub', lat: 23.8358, lng: 90.4785, zone: 'Bashundhara' },
    { name: 'Independent University Bangladesh (IUB)', area: 'Plot 16, Block B, Bashundhara R/A, Dhaka', category: 'University', lat: 23.8155, lng: 90.4275, zone: 'Bashundhara' },
    { name: 'Bangladesh University of Engineering & Technology (BUET)', area: 'Palashi, Dhaka 1000', category: 'University', lat: 23.7266, lng: 90.3927, zone: 'Motijheel' },
    { name: 'Agargaon Metro Station & IDB Bhaban', area: 'Sher-e-Bangla Nagar, Dhaka', category: 'Metro Station', lat: 23.7785, lng: 90.3797, zone: 'Mirpur' },
    { name: 'Shyamoli Square', area: 'Mirpur Road, Shyamoli, Dhaka', category: 'Hub', lat: 23.7717, lng: 90.3638, zone: 'Mohammadpur' },
    { name: 'Badda Link Road & Middle Badda', area: 'Progoti Sarani, Badda, Dhaka', category: 'Hub', lat: 23.7805, lng: 90.4260, zone: 'Badda' },
    { name: 'Rampura Bridge & Aftabnagar Gate', area: 'Dit Project Rd, Rampura, Dhaka', category: 'Hub', lat: 23.7634, lng: 90.4212, zone: 'Badda' },
    { name: 'Malibagh Railgate & Mouchak', area: 'New Circular Rd, Dhaka', category: 'Hub', lat: 23.7485, lng: 90.4126, zone: 'Motijheel' },
    { name: 'Bangladesh Secretariat & Press Club', area: 'Topkhana Rd, Paltan, Dhaka', category: 'Commercial', lat: 23.7302, lng: 90.4090, zone: 'Motijheel' },
    { name: 'CMH (Combined Military Hospital) Dhaka', area: 'Dhaka Cantonment, Dhaka', category: 'Hospital', lat: 23.8152, lng: 90.3976, zone: 'Mohakhali' },
    { name: 'Bogura Satmatha Zero Point', area: 'Bogura Sadar, Rajshahi Div', category: 'Intercity', lat: 24.8481, lng: 89.3730, zone: 'Rajshahi' },
    { name: 'Barishal Launch Terminal & Town', area: 'Barishal Sadar', category: 'Intercity', lat: 22.7010, lng: 90.3535, zone: 'Barisal' },
    { name: 'Mymensingh Town Hall', area: 'Mymensingh Sadar', category: 'Intercity', lat: 24.7471, lng: 90.4203, zone: 'Mymensingh' },
    { name: 'Rangpur Jahaj Company More', area: 'Rangpur Sadar', category: 'Intercity', lat: 25.7439, lng: 89.2752, zone: 'Rangpur' }
];

const QUERY_ALIASES = [
    [/chittagong|ctg/g, 'chattogram'],
    [/bogra/g, 'bogura'],
    [/comilla/g, 'cumilla'],
    [/barisal/g, 'barishal'],
    [/jessore/g, 'jashore'],
    [/coxs\s*bazar|cox\s+bazar/g, "cox's bazar"],
    [/uttora/g, 'uttara'],
    [/gulsan/g, 'gulshan'],
    [/dhanmandi/g, 'dhanmondi'],
    [/bashundhora/g, 'bashundhara'],
    [/banany/g, 'banani'],
    [/kamlapur/g, 'kamalapur'],
    [/hsia|\bdac\b|biman\s*bandar|shahjalal/g, 'hazrat shahjalal international airport'],
    [/pg\s*hospital/g, 'bsmmu'],
    [/\bdmc\b|\bdmch\b/g, 'dhaka medical college hospital'],
    [/\btsc\b|\bdu\b/g, 'university of dhaka'],
    [/\bnsu\b/g, 'north south university']
];

function expandQueryTerms(q) {
    const base = String(q || '').toLowerCase().trim();
    const forms = new Set([base]);
    let aliased = base;
    for (const [rx, rep] of QUERY_ALIASES) {
        aliased = aliased.replace(rx, rep);
    }
    forms.add(aliased);
    return [...forms];
}

const ZONES = { ...BASE_ZONES };
for (const [, item] of Object.entries(BASE_ZONES)) {
    ZONES[item.zone] = item;
    ZONES[item.name] = item;
}

function isInBangladesh(lat, lng) {
    return Number.isFinite(lat) && Number.isFinite(lng) &&
        lat >= BD_BOUNDS.minLat && lat <= BD_BOUNDS.maxLat &&
        lng >= BD_BOUNDS.minLng && lng <= BD_BOUNDS.maxLng;
}

class GeospatialEngine {
    constructor() {
        this.GEO_ZONES = ZONES;
        this.LANDMARKS = LANDMARKS_DB;
    }

    /**
     * Compute Great-Circle Distance (Haversine formula) in kilometers
     */
    calculateDistanceKm(lat1, lon1, lat2, lon2) {
        if (lat1 === null || lat1 === undefined || lon1 === null || lon1 === undefined ||
            lat2 === null || lat2 === undefined || lon2 === null || lon2 === undefined ||
            !Number.isFinite(Number(lat1)) || !Number.isFinite(Number(lon1)) ||
            !Number.isFinite(Number(lat2)) || !Number.isFinite(Number(lon2))) {
            return 10.0;
        }
        const la1 = Number(lat1);
        const lo1 = Number(lon1);
        const la2 = Number(lat2);
        const lo2 = Number(lon2);
        if (Math.abs(la1 - la2) < 0.00001 && Math.abs(lo1 - lo2) < 0.00001) return 0;

        const dLat = (la2 - la1) * (Math.PI / 180);
        const dLon = (lo2 - lo1) * (Math.PI / 180);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(la1 * (Math.PI / 180)) * Math.cos(la2 * (Math.PI / 180)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return parseFloat((EARTH_RADIUS_KM * c).toFixed(2));
    }

    haversineDistance(lat1, lon1, lat2, lon2) {
        return this.calculateDistanceKm(lat1, lon1, lat2, lon2);
    }

    /**
     * Road-network-adjusted distance when OSRM is unavailable
     * Dhaka urban grid averages ~1.28x crow-flies; highways ~1.22x
     */
    estimateRoadAdjustedKm(lat1, lon1, lat2, lon2) {
        const straight = this.calculateDistanceKm(lat1, lon1, lat2, lon2);
        const factor = straight > 35 ? 1.22 : 1.28;
        return parseFloat(Math.max(1.0, straight * factor).toFixed(2));
    }

    /**
     * Estimate driving duration in minutes factoring city traffic density
     */
    estimateDurationMinutes(distKm, trafficFactor = 1.25) {
        const d = Math.max(1, Number(distKm) || 1);
        const avgSpeedKmh = d > 45 ? 52 : 21;
        const rawHours = d / avgSpeedKmh;
        const minutes = Math.round(rawHours * 60 * trafficFactor);
        return Math.max(8, minutes);
    }

    estimateDrivingETA(distKm, zoneOrFactor = 1.25) {
        let factor = 1.25;
        if (typeof zoneOrFactor === 'number') {
            factor = zoneOrFactor;
        } else if (typeof zoneOrFactor === 'string') {
            const z = this.resolveLocation(zoneOrFactor);
            factor = z.trafficFactor || 1.25;
        }
        return this.estimateDurationMinutes(distKm, factor);
    }

    /**
     * Fuzzy geocode any freeform location query to verified landmarks / zone coordinates
     */
    resolveLocation(queryText) {
        if (!queryText || typeof queryText !== 'string') {
            return { ...BASE_ZONES['gulshan'], matched: 'default' };
        }
        const s = queryText.toLowerCase().trim();

        // Check exact/partial match on 57 curated landmarks first
        for (const lm of LANDMARKS_DB) {
            const lmLower = lm.name.toLowerCase();
            const shortToken = lmLower.split('(')[0].trim();
            if (s.includes(lmLower) || (shortToken.length > 4 && s.includes(shortToken))) {
                const base = Object.values(BASE_ZONES).find(z => z.zone === lm.zone) || BASE_ZONES['gulshan'];
                return {
                    ...base,
                    name: lm.name,
                    lat: lm.lat,
                    lng: lm.lng,
                    zone: lm.zone,
                    matched: 'landmark'
                };
            }
        }

        for (const [key, zone] of Object.entries(BASE_ZONES)) {
            if (s.includes(key) || s.includes(zone.name.toLowerCase()) || s.includes(zone.zone.toLowerCase())) {
                return { ...zone, matched: key };
            }
        }

        if (s.includes('airport') || s.includes('biman') || s.includes('terminal') || s.includes('flight') || s.includes('shahjalal')) {
            return { ...BASE_ZONES['airport'], matched: 'airport' };
        }
        if (s.includes('gulshan') || s.includes('niketan') || s.includes('hatirjheel')) {
            return { ...BASE_ZONES['gulshan'], matched: 'gulshan' };
        }
        if (s.includes('baridhara')) return { ...BASE_ZONES['baridhara'], matched: 'baridhara' };
        if (s.includes('bashundhara') || s.includes('jamuna') || s.includes('evercare') || s.includes('kuril')) {
            return { ...BASE_ZONES['bashundhara'], matched: 'bashundhara' };
        }
        if (s.includes('banani')) return { ...BASE_ZONES['banani'], matched: 'banani' };
        if (s.includes('mohakhali')) return { ...BASE_ZONES['mohakhali'], matched: 'mohakhali' };
        if (s.includes('tejgaon') || s.includes('farmgate') || s.includes('karwan') || s.includes('panthapath')) {
            return { ...BASE_ZONES['tejgaon'], matched: 'tejgaon' };
        }
        if (s.includes('badda') || s.includes('rampura') || s.includes('aftabnagar')) {
            return { ...BASE_ZONES['badda'], matched: 'badda' };
        }
        if (s.includes('uttara') || s.includes('diabari') || s.includes('khilkhet') || s.includes('kawla') || s.includes('airport road')) {
            return { ...BASE_ZONES['uttara'], matched: 'uttara' };
        }
        if (s.includes('dhanmondi') || s.includes('shahbagh') || s.includes('kalabagan') || s.includes('jigatola')) {
            return { ...BASE_ZONES['dhanmondi'], matched: 'dhanmondi' };
        }
        if (s.includes('mirpur') || s.includes('pallabi') || s.includes('kafrul') || s.includes('kazipara')) {
            return { ...BASE_ZONES['mirpur'], matched: 'mirpur' };
        }
        if (s.includes('mohammadpur') || s.includes('lalmatia') || s.includes('adabor') || s.includes('gabtoli')) {
            return { ...BASE_ZONES['mohammadpur'], matched: 'mohammadpur' };
        }
        if (s.includes('motijheel') || s.includes('paltan') || s.includes('shantinagar') || s.includes('kamalapur')) {
            return { ...BASE_ZONES['motijheel'], matched: 'motijheel' };
        }
        if (s.includes('wari') || s.includes('lalbagh') || s.includes('sadarghat') || s.includes('jatrabari') || s.includes('old dhaka')) {
            return { ...BASE_ZONES['old_dhaka'], matched: 'old_dhaka' };
        }
        if (s.includes('savar') || s.includes('ashulia')) return { ...BASE_ZONES['savar'], matched: 'savar' };
        if (s.includes('gazipur') || s.includes('tongi')) return { ...BASE_ZONES['gazipur'], matched: 'gazipur' };
        if (s.includes('narayanganj')) return { ...BASE_ZONES['narayanganj'], matched: 'narayanganj' };
        if (s.includes('ctg') || s.includes('chattogram') || s.includes('chittagong')) return { ...BASE_ZONES['chittagong'], matched: 'chittagong' };
        if (s.includes('sylhet')) return { ...BASE_ZONES['sylhet'], matched: 'sylhet' };
        if (s.includes('cox')) return { ...BASE_ZONES['coxsbazar'], matched: 'coxsbazar' };
        if (s.includes('rajshahi')) return { ...BASE_ZONES['rajshahi'], matched: 'rajshahi' };
        if (s.includes('khulna')) return { ...BASE_ZONES['khulna'], matched: 'khulna' };
        if (s.includes('barisal') || s.includes('barishal')) return { ...BASE_ZONES['barisal'], matched: 'barisal' };
        if (s.includes('cumilla') || s.includes('comilla')) return { ...BASE_ZONES['cumilla'], matched: 'cumilla' };

        return { ...BASE_ZONES['gulshan'], matched: 'fallback' };
    }

    /**
     * Detect closest zone given latitude and longitude coordinates
     */
    detectZone(lat, lng) {
        let closestZone = BASE_ZONES['gulshan'].zone;
        let minDistance = Infinity;
        for (const zone of Object.values(BASE_ZONES)) {
            const d = this.calculateDistanceKm(lat, lng, zone.lat, zone.lng);
            if (d < minDistance) {
                minDistance = d;
                closestZone = zone.zone;
            }
        }
        return closestZone;
    }

    /**
     * Live multi-provider POI & address geocoding (Local Landmarks + Photon + Nominatim + ArcGIS BGD)
     */
    async geocodeQuery(query, { biasLat = 23.7936, biasLng = 90.4137, limit = 8 } = {}) {
        const cleanQ = String(query || '').trim();
        if (!cleanQ) return LANDMARKS_DB.slice(0, limit);

        const qVariants = expandQueryTerms(cleanQ);
        const searchTerm = qVariants[qVariants.length - 1] || cleanQ;
        const cacheKey = `geo:search:v2:${searchTerm.toLowerCase()}:${limit}`;
        return await cache.getOrSet(cacheKey, async () => {
            const localMatches = LANDMARKS_DB.filter(item => {
                const hay = `${item.name} ${item.area} ${item.zone} ${item.category || ''}`.toLowerCase();
                return qVariants.some(qv => {
                    if (hay.includes(qv)) return true;
                    const tokens = qv.split(/[\s,.-]+/).filter(t => t.length >= 2);
                    return tokens.length > 0 && tokens.every(tok => hay.includes(tok));
                });
            }).map(item => ({ ...item, source: 'rownaa_atlas' }));

            const remoteMatches = [];
            const fetchWithTimeout = async (url, opts = {}, timeoutMs = 4200) => {
                if (typeof fetch !== 'function') return null;
                const ctrl = new AbortController();
                const t = setTimeout(() => ctrl.abort(), timeoutMs);
                try {
                    const res = await fetch(url, { ...opts, signal: ctrl.signal });
                    if (!res.ok) return null;
                    return await res.json();
                } catch (_) {
                    return null;
                } finally {
                    clearTimeout(t);
                }
            };

            const [photonData, nomData, arcgisData] = await Promise.all([
                fetchWithTimeout(
                    `https://photon.komoot.io/api/?q=${encodeURIComponent(searchTerm)}&lat=${biasLat}&lon=${biasLng}&limit=8&lang=en`,
                    { headers: { 'User-Agent': 'RownaaMobilityEngine/3.0' } }
                ),
                fetchWithTimeout(
                    `https://nominatim.openstreetmap.org/search?format=json&countrycodes=bd&addressdetails=1&limit=6&q=${encodeURIComponent(searchTerm)}`,
                    { headers: { 'User-Agent': 'RownaaMobilityEngine/3.0', 'Accept-Language': 'en' } }
                ),
                fetchWithTimeout(
                    `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&SingleLine=${encodeURIComponent(searchTerm)}&countryCode=BGD&location=${biasLng},${biasLat}&maxLocations=6&outFields=PlaceName,Place_addr,Type`,
                    { headers: { 'User-Agent': 'RownaaMobilityEngine/3.0' } }
                )
            ]);

            if (photonData && Array.isArray(photonData.features)) {
                for (const f of photonData.features) {
                    const coords = f.geometry?.coordinates;
                    const props = f.properties || {};
                    if (!Array.isArray(coords) || coords.length < 2) continue;
                    const lng = Number(coords[0]);
                    const lat = Number(coords[1]);
                    if (!isInBangladesh(lat, lng)) continue;
                    const nameParts = [props.name, props.street, props.housenumber].filter(Boolean);
                    const name = nameParts.join(' ').trim() || props.district || props.city || cleanQ;
                    const area = [props.suburb || props.district || props.locality, props.city || props.state].filter(Boolean).join(', ') || 'Bangladesh';
                    remoteMatches.push({
                        name,
                        area,
                        category: props.osm_value || props.type || 'Place',
                        lat,
                        lng,
                        zone: this.detectZone(lat, lng),
                        source: 'photon'
                    });
                }
            }

            if (Array.isArray(nomData)) {
                for (const r of nomData) {
                    const lat = parseFloat(r.lat);
                    const lng = parseFloat(r.lon);
                    if (!isInBangladesh(lat, lng)) continue;
                    const addr = r.address || {};
                    const primary = r.name || addr.road || addr.amenity || addr.building || String(r.display_name || '').split(',')[0];
                    const secondary = [addr.neighbourhood || addr.suburb || addr.quarter, addr.city || addr.town || addr.state_district].filter(Boolean).join(', ')
                        || String(r.display_name || '').split(',').slice(1, 4).join(',').trim();
                    remoteMatches.push({
                        name: String(primary || cleanQ).trim(),
                        area: secondary || 'Bangladesh',
                        category: r.type || r.class || 'Place',
                        lat,
                        lng,
                        zone: this.detectZone(lat, lng),
                        source: 'nominatim'
                    });
                }
            }

            if (arcgisData && Array.isArray(arcgisData.candidates)) {
                for (const c of arcgisData.candidates) {
                    const lat = Number(c.location?.y);
                    const lng = Number(c.location?.x);
                    if (!isInBangladesh(lat, lng)) continue;
                    const attrs = c.attributes || {};
                    const primary = attrs.PlaceName || String(c.address || '').split(',')[0] || cleanQ;
                    const secondary = attrs.Place_addr || String(c.address || '').split(',').slice(1).join(', ').trim() || 'Bangladesh';
                    remoteMatches.push({
                        name: String(primary).trim(),
                        area: String(secondary).trim(),
                        category: attrs.Type || 'Place',
                        lat,
                        lng,
                        zone: this.detectZone(lat, lng),
                        source: 'arcgis'
                    });
                }
            }

            // Rank & deduplicate by proximity (< 120m) or name
            const scoreItem = (it) => {
                let s = it.source === 'rownaa_atlas' ? 40 : (it.source === 'nominatim' ? 20 : 12);
                const nl = String(it.name || '').toLowerCase();
                if (qVariants.some(qv => nl.startsWith(qv))) s += 50;
                else if (qVariants.some(qv => nl.includes(qv))) s += 25;
                const distFromBias = this.calculateDistanceKm(biasLat, biasLng, it.lat, it.lng);
                if (distFromBias < 25) s += Math.max(0, 15 - distFromBias * 0.5);
                return s;
            };

            const combined = [...localMatches, ...remoteMatches].sort((a, b) => scoreItem(b) - scoreItem(a));
            const deduped = [];
            for (const item of combined) {
                const dup = deduped.some(existing =>
                    this.calculateDistanceKm(existing.lat, existing.lng, item.lat, item.lng) < 0.12 &&
                    existing.name.toLowerCase() === item.name.toLowerCase()
                );
                if (!dup) deduped.push(item);
                if (deduped.length >= limit) break;
            }
            return deduped;
        }, 600);
    }

    /**
     * Exact reverse geocoding (street, building, neighborhood, city + detected zone)
     */
    async reverseGeocode(lat, lng) {
        const la = Number(lat);
        const lo = Number(lng);
        if (!Number.isFinite(la) || !Number.isFinite(lo)) {
            return { name: 'Gulshan 2 Circle, Dhaka', area: 'Gulshan 2, Dhaka', lat: 23.7936, lng: 90.4137, zone: 'Gulshan 2', source: 'default' };
        }

        const cacheKey = `geo:rev:${la.toFixed(4)}:${lo.toFixed(4)}`;
        return await cache.getOrSet(cacheKey, async () => {
            const zone = this.detectZone(la, lo);
            let nearestLm = null;
            let nearestKm = Infinity;
            for (const lm of LANDMARKS_DB) {
                const d = this.calculateDistanceKm(la, lo, lm.lat, lm.lng);
                if (d < nearestKm) {
                    nearestKm = d;
                    nearestLm = lm;
                }
            }

            if (typeof fetch === 'function') {
                const fetchNom = async () => {
                    const ctrl = new AbortController();
                    const timer = setTimeout(() => ctrl.abort(), 3200);
                    try {
                        const res = await fetch(
                            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${la}&lon=${lo}&zoom=18&addressdetails=1`,
                            { headers: { 'User-Agent': 'RownaaMobilityEngine/2.0', 'Accept-Language': 'en' }, signal: ctrl.signal }
                        );
                        if (!res.ok) return null;
                        const data = await res.json();
                        if (data && data.address) {
                            const a = data.address;
                            const line1 = [a.house_number, a.road || a.amenity || a.building || a.shop].filter(Boolean).join(', ');
                            const line2 = [a.neighbourhood || a.suburb || a.quarter || a.village, a.city || a.town || a.county].filter(Boolean).join(', ');
                            const cleanTitle = line1 || line2 || String(data.display_name || '').split(',').slice(0, 3).join(', ');
                            if (cleanTitle) {
                                return {
                                    name: line2 && line1 ? `${line1}, ${line2}` : cleanTitle,
                                    shortName: cleanTitle,
                                    area: line2 || zone,
                                    nearestLandmark: nearestLm ? `${nearestLm.name} (${Math.round(nearestKm * 1000)}m)` : null,
                                    lat: la,
                                    lng: lo,
                                    zone,
                                    source: 'nominatim'
                                };
                            }
                        }
                    } catch (_) {
                    } finally {
                        clearTimeout(timer);
                    }
                    return null;
                };

                const fetchArcgis = async () => {
                    const ctrl = new AbortController();
                    const timer = setTimeout(() => ctrl.abort(), 3200);
                    try {
                        const res = await fetch(
                            `https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?location=${lo},${la}&langCode=en&f=json`,
                            { signal: ctrl.signal }
                        );
                        if (!res.ok) return null;
                        const data = await res.json();
                        const addr = data?.address;
                        if (addr && (addr.Match_addr || addr.Address || addr.Neighborhood || addr.District)) {
                            const primary = [addr.Address, addr.Neighborhood || addr.District].filter(Boolean).join(', ') || addr.Match_addr;
                            const area = [addr.Neighborhood || addr.District, addr.City].filter(Boolean).join(', ') || zone;
                            return {
                                name: primary,
                                shortName: addr.Address || addr.Neighborhood || primary,
                                area,
                                nearestLandmark: nearestLm ? `${nearestLm.name} (${Math.round(nearestKm * 1000)}m)` : null,
                                lat: la,
                                lng: lo,
                                zone,
                                source: 'arcgis'
                            };
                        }
                    } catch (_) {
                    } finally {
                        clearTimeout(timer);
                    }
                    return null;
                };

                const [nomRes, arcRes] = await Promise.all([fetchNom(), fetchArcgis()]);
                if (nomRes) return nomRes;
                if (arcRes) return arcRes;
            }

            if (nearestLm) {
                const distText = nearestKm < 1 ? `${Math.round(nearestKm * 1000)}m from` : `${nearestKm.toFixed(1)}km from`;
                return {
                    name: `${nearestKm < 0.25 ? '' : `Near `}${nearestLm.name}`,
                    shortName: nearestLm.name,
                    area: `${distText} ${nearestLm.name} (${zone})`,
                    lat: la,
                    lng: lo,
                    zone,
                    source: 'rownaa_atlas'
                };
            }

            return {
                name: `${zone}, Dhaka`,
                shortName: zone,
                area: `${la.toFixed(4)}° N, ${lo.toFixed(4)}° E`,
                lat: la,
                lng: lo,
                zone,
                source: 'fallback'
            };
        }, 600);
    }

    /**
     * Real Road-Network Driving Distance, ETA & GeoJSON Polyline via OSRM
     * Falls back seamlessly to Road-Adjusted Geodesic Distance
     */
    async calculateRoadRoute(lat1, lng1, lat2, lng2, zoneOrFactor = 1.25) {
        const la1 = Number(lat1);
        const lo1 = Number(lng1);
        const la2 = Number(lat2);
        const lo2 = Number(lng2);

        if (!Number.isFinite(la1) || !Number.isFinite(lo1) || !Number.isFinite(la2) || !Number.isFinite(lo2)) {
            return {
                distanceKm: 10.0,
                estimatedMinutes: 28,
                polyline: [],
                source: 'default_fallback'
            };
        }

        if (Math.abs(la1 - la2) < 0.0002 && Math.abs(lo1 - lo2) < 0.0002) {
            return {
                distanceKm: 1.0,
                estimatedMinutes: 8,
                polyline: [[la1, lo1], [la2, lo2]],
                source: 'same_spot'
            };
        }

        const cacheKey = `geo:route:v2:${la1.toFixed(4)},${lo1.toFixed(4)}:${la2.toFixed(4)},${lo2.toFixed(4)}`;
        return await cache.getOrSet(cacheKey, async () => {
            const straightLineKm = this.calculateDistanceKm(la1, lo1, la2, lo2);
            const routeUrls = [
                `https://router.project-osrm.org/route/v1/driving/${lo1},${la1};${lo2},${la2}?overview=full&geometries=geojson`,
                `https://routing.openstreetmap.de/routed-car/route/v1/driving/${lo1},${la1};${lo2},${la2}?overview=full&geometries=geojson`
            ];
            if (typeof fetch === 'function') {
                for (const url of routeUrls) {
                    const ctrl = new AbortController();
                    const timer = setTimeout(() => ctrl.abort(), 3800);
                    try {
                        const res = await fetch(url, { headers: { 'User-Agent': 'RownaaMobilityEngine/3.0' }, signal: ctrl.signal });
                        if (res.ok) {
                            const data = await res.json();
                            const route = data?.routes?.[0];
                            if (route && Number.isFinite(route.distance)) {
                                const distanceKm = parseFloat(Math.max(1.0, route.distance / 1000).toFixed(2));
                                const rawMin = Math.round((route.duration || 0) / 60);
                                const factor = typeof zoneOrFactor === 'number'
                                    ? zoneOrFactor
                                    : (this.resolveLocation(String(zoneOrFactor || '')).trafficFactor || 1.25);
                                const estimatedMinutes = Math.max(8, Math.round(rawMin * Math.min(1.4, Math.max(1.0, factor * 0.9))));
                                const polyline = Array.isArray(route.geometry?.coordinates)
                                    ? route.geometry.coordinates.map(([lng, lat]) => [lat, lng])
                                    : [[la1, lo1], [la2, lo2]];
                                return {
                                    distanceKm,
                                    straightLineKm,
                                    estimatedMinutes,
                                    polyline,
                                    source: 'osrm_road'
                                };
                            }
                        }
                    } catch (_) {
                    } finally {
                        clearTimeout(timer);
                    }
                }
            }

            const roadKm = this.estimateRoadAdjustedKm(la1, lo1, la2, lo2);
            const estimatedMinutes = this.estimateDrivingETA(roadKm, zoneOrFactor);
            return {
                distanceKm: roadKm,
                straightLineKm,
                estimatedMinutes,
                polyline: [[la1, lo1], [la2, lo2]],
                source: 'geodesic_road_adjusted'
            };
        }, 600);
    }

    /**
     * Uber/Pathao style Nearest Vehicle Matcher
     * Ranks available fleet vehicles by distance to pickup coordinate
     */
    findNearbyFleet(pickupLat, pickupLng, fleetCars, limitOrRadius = 10, maybeRadius = 25) {
        if (!Array.isArray(fleetCars) || fleetCars.length === 0) return [];

        let limit = 10;
        let radiusKm = 25;

        if (typeof limitOrRadius === 'number' && typeof maybeRadius === 'number') {
            limit = limitOrRadius;
            radiusKm = maybeRadius;
        } else if (typeof limitOrRadius === 'number') {
            radiusKm = limitOrRadius;
        }

        const assigned = fleetCars.map(car => {
            const fallbackZone = car.currentZone && ZONES[car.currentZone] ? ZONES[car.currentZone] : BASE_ZONES['gulshan'];
            const hasLiveGps = Boolean(car.lat && car.lng);
            const carLat = Number(car.lat || fallbackZone.lat);
            const carLng = Number(car.lng || fallbackZone.lng);

            const straightDist = this.calculateDistanceKm(pickupLat, pickupLng, carLat, carLng);
            const roadDist = this.estimateRoadAdjustedKm(pickupLat, pickupLng, carLat, carLng);
            const etaMinutes = this.estimateDurationMinutes(roadDist, fallbackZone.trafficFactor || 1.25);

            return {
                ...car,
                lat: carLat,
                lng: carLng,
                hasLiveGps,
                zone: car.currentZone || fallbackZone.zone,
                distanceKm: straightDist,
                roadDistanceKm: roadDist,
                estimatedMinutes: etaMinutes,
                etaMinutes,
                isWithinRadius: straightDist <= radiusKm
            };
        });

        const filtered = assigned.filter(c => c.isWithinRadius);
        const sorted = (filtered.length > 0 ? filtered : assigned).sort((a, b) => a.distanceKm - b.distanceKm);

        return sorted.slice(0, limit);
    }

    getAllZones() {
        return Object.values(BASE_ZONES);
    }
}

const instance = new GeospatialEngine();
instance.GEO_ZONES = ZONES;
instance.LANDMARKS = LANDMARKS_DB;
module.exports = instance;
module.exports.GEO_ZONES = ZONES;
module.exports.LANDMARKS = LANDMARKS_DB;
