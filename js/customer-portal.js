/* =====================================================================
   JP EXPRESS — CUSTOMER & PERSONAL ACCOUNT PORTAL
   ---------------------------------------------------------------------
   DEMO MODE: all data below is sample data kept in this browser only
   (localStorage). Nothing is sent anywhere until you set the endpoints
   in PORTAL_CONFIG. Connect every action to authenticated Laravel APIs
   and enforce permissions on the SERVER — UI checks here are for
   experience only, never for security.
   ===================================================================== */
(function () {
    'use strict';

    var PAGE_FILES = {
        dashboard: 'dashboard.html',
        shipments: 'shipments.html',
        create: 'create-shipment.html',
        tracking: 'track-shipment.html',
        quotes: 'quotes.html',
        contacts: 'contacts.html',
        family: 'family.html',
        documents: 'documents.html',
        billing: 'billing.html',
        notifications: 'notifications.html',
        support: 'support.html',
        profile: 'profile.html',
        activity: 'activity.html'
    };
    var IN_PORTAL_DIR = /\/portal\/[^/]*$/i.test(location.pathname);
    var ROOT = IN_PORTAL_DIR ? '../' : '';
    var PORTAL = IN_PORTAL_DIR ? '' : 'portal/';
    function pageUrl(id, query) {
        var file = PAGE_FILES[id] || PAGE_FILES.dashboard;
        return PORTAL + file + (query || '');
    }
    function detectPage() {
        var attr = document.documentElement.getAttribute('data-portal-page');
        if (attr && PAGE_FILES[attr]) return attr;
        var file = location.pathname.split('/').pop().toLowerCase();
        for (var k in PAGE_FILES) {
            if (PAGE_FILES[k].toLowerCase() === file) return k;
        }
        var h = location.hash.replace('#', '');
        return PAGE_FILES[h] ? h : 'dashboard';
    }

    /* TEMPORARY demo guard: replace with real server-side auth when the Laravel API is ready */
    var SESSION_KEY = 'jpx_session';
    var WIZ_KEY = 'jpx_portal_wiz';
    var FLASH_KEY = 'jpx_portal_flash';
    function hasSession() {
        try { return !!(localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY)); }
        catch (e) { return true; }
    }
    if (!hasSession()) { location.replace(ROOT + 'login.html'); return; }

    var PORTAL_CONFIG = {
        apiBase: '',                 /* e.g. '/api/portal'  ('' = demo mode, local sample data) */
        trackingEndpoint: '',        /* e.g. '/api/tracking/{id}' */
        storageKey: 'jpx_portal_demo_v3',
        hotline: '+8801681637836',
        whatsapp: '8801681637836'
    };

    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var viewEl = $('#view'), modalRoot = $('#modalRoot'), toastEl = $('#toast');

    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function uid(p) { return p + '-' + Math.random().toString(36).slice(2, 8).toUpperCase(); }
    function money(n) { return '৳ ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
    function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (x) { return x[0]; }).join('').toUpperCase(); }
    function nowStamp() {
        var d = new Date(), m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
        var h = d.getHours(), ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
        return m + ' ' + (d.getDate() < 10 ? '0' : '') + d.getDate() + ', ' + d.getFullYear() + ' · ' + h + ':' + ('0' + d.getMinutes()).slice(-2) + ' ' + ap;
    }
    function dateOnly() { return nowStamp().split(' · ')[0]; }

    /* ---------- Permissions & roles (UX only; server must enforce) ---------- */
    var PERMS = {
        'ship.view': 'View shipments', 'ship.create': 'Create shipments', 'track': 'Track shipments',
        'quote': 'Quotes & bookings', 'contacts': 'Manage saved contacts', 'docs.view': 'View documents',
        'docs.upload': 'Upload documents', 'billing.view': 'View invoices & payments', 'billing.pay': 'Make payments',
        'support': 'Contact support', 'members': 'Manage members', 'security': 'Security & ownership'
    };
    var ALL = Object.keys(PERMS);
    var ROLES = {
        'Owner': ALL,
        'Admin': ALL.filter(function (p) { return p !== 'security'; }),
        'Manager': ['ship.view', 'ship.create', 'track', 'quote', 'contacts', 'docs.view', 'docs.upload', 'billing.view', 'support'],
        'Operations': ['ship.view', 'ship.create', 'track', 'quote', 'contacts', 'docs.view', 'docs.upload', 'support'],
        'Finance': ['ship.view', 'track', 'docs.view', 'billing.view', 'billing.pay', 'support'],
        'Family member': ['ship.view', 'ship.create', 'track', 'quote', 'contacts', 'docs.view', 'docs.upload', 'support'],
        'Viewer': ['ship.view', 'track', 'support']
    };
    var GRANTABLE = ALL.filter(function (p) { return p !== 'members' && p !== 'security'; });
    var ROLE_NOTES = {
        'Owner': 'Full control, including members and security.',
        'Admin': 'Everything except ownership and security.',
        'Manager': 'Manage shipments and view billing.',
        'Operations': 'Create, manage and track shipments.',
        'Finance': 'Invoices and payments, view shipments.',
        'Family member': 'Create, view and track shipments for the account.',
        'Viewer': 'View and track shipments only.'
    };

    /* ---------- Status model ---------- */
    var STATUS = {
        booked: { label: 'Booked', cls: 'info', step: 0 },
        pickup: { label: 'Picked up', cls: 'info', step: 1 },
        transit: { label: 'In transit', cls: 'warn', step: 2 },
        customs: { label: 'Customs clearance', cls: 'violet', step: 3 },
        out: { label: 'Out for delivery', cls: 'info', step: 4 },
        delivered: { label: 'Delivered', cls: 'ok', step: 5 },
        exception: { label: 'Action needed', cls: 'bad', step: 2 }
    };
    var STEPS = ['Booked', 'Picked Up', 'In Transit', 'Customs', 'Out for Delivery', 'Delivered'];
    var COUNTRIES = {
        'United States': 1, 'United Kingdom': .95, 'Canada': 1, 'Australia': 1.05, 'United Arab Emirates': .8,
        'Saudi Arabia': .8, 'Italy': .95, 'Germany': .95, 'Malaysia': .85, 'Singapore': .85, 'Other country': 1.1
    };
    var SERVICES = {
        express: { name: 'Express Courier', eta: '3–5 business days', icon: 'fa-bolt', note: 'Fastest, for urgent items' },
        economy: { name: 'Standard / Economy', eta: '7–10 business days', icon: 'fa-box', note: 'Lower cost, longer transit' },
        door: { name: 'Door-to-Door', eta: 'Confirmed in quote', icon: 'fa-door-open', note: "Pickup to recipient's door" },
        air: { name: 'Air Freight', eta: 'Confirmed in quote', icon: 'fa-plane-departure', note: 'Commercial cargo by air' },
        sea: { name: 'Sea Freight', eta: 'Confirmed in quote', icon: 'fa-ship', note: 'Large cargo, priced by volume' },
        document: { name: 'Document Express', eta: '2–4 business days', icon: 'fa-file-lines', note: 'Documents' } /* old sample data only */
    };

    /* ---- Calculator rules: same source as quote.html (js/data.js) ---- */
    var PRC = JP_PRICING_CONFIG, COURIERS = JP_PRICING_COURIERS;
    var W_UNIT = { kg: 1, g: 0.001, lb: 0.45359237 }, D_UNIT = { cm: 1, 'in': 2.54 };
    var MODES = {
        Documents: { label: 'Documents', icon: 'fa-file-lines', services: ['express', 'economy'], dims: false, quote: false, hint: 'Letters and paperwork. Size is not needed.' },
        Parcel: { label: 'Parcel', icon: 'fa-box-open', services: ['express', 'economy', 'door'], dims: true, quote: false, hint: 'Personal parcels, gifts and small online orders.' },
        Commercial: { label: 'Commercial', icon: 'fa-boxes-stacked', services: ['express', 'economy', 'air', 'sea'], dims: true, quote: true, hint: 'Samples and business shipments are priced by quote.' },
        Freight: { label: 'Freight', icon: 'fa-plane-departure', services: ['air', 'sea'], dims: true, quote: true, hint: 'Larger cargo is priced by quote.' }
    };

    /* ---- Booking-form parity (same options as book-shipment.html) ---- */
    var KINDS = {
        Documents: ['Documents'],
        Parcel: ['Personal parcel', 'Gift', 'E-commerce order'],
        Commercial: ['Product sample', 'E-commerce order', 'Commercial cargo'],
        Freight: ['Commercial cargo']
    };
    var KIND_MODE = {
        'Documents': 'Documents',
        'Personal parcel': 'Parcel',
        'Gift': 'Parcel',
        'E-commerce order': 'Parcel',
        'Product sample': 'Commercial',
        'Commercial cargo': 'Commercial'
    };
    var KIND_LIST = Object.keys(KIND_MODE);

    var SIZE_SETS = {
        _default: [
            { n: 'A4 Envelope', d: [32, 24, 1], i: 'fa-envelope' },
            { n: 'One or two books', d: [23, 14, 4], i: 'fa-book' },
            { n: 'Shoe box', d: [35, 20, 15], i: 'fa-shoe-prints' },
            { n: 'Moving box', d: [75, 35, 35], i: 'fa-boxes-stacked' }
        ],
        'Documents': [
            { n: 'A4 Envelope', d: [32, 24, 1], i: 'fa-envelope' },
            { n: 'Large Envelope', d: [40, 30, 2], i: 'fa-file-lines' },
            { n: 'Document Folder', d: [35, 26, 5], i: 'fa-folder-open' },
            { n: 'Document Box', d: [36, 26, 12], i: 'fa-box-open' }
        ],
        'Personal parcel': [
            { n: 'One or two books', d: [23, 14, 4], i: 'fa-book' },
            { n: 'Shoe box', d: [35, 20, 15], i: 'fa-shoe-prints' },
            { n: 'Medium box', d: [45, 30, 25], i: 'fa-box' },
            { n: 'Moving box', d: [75, 35, 35], i: 'fa-boxes-stacked' }
        ],
        'Gift': [
            { n: 'One or two books', d: [23, 14, 4], i: 'fa-book' },
            { n: 'Shoe box', d: [35, 20, 15], i: 'fa-shoe-prints' },
            { n: 'Medium box', d: [45, 30, 25], i: 'fa-box' },
            { n: 'Moving box', d: [75, 35, 35], i: 'fa-boxes-stacked' }
        ],
        'Product sample': [
            { n: 'Small pack', d: [20, 15, 10], i: 'fa-box-open' },
            { n: 'Shoe box', d: [35, 20, 15], i: 'fa-shoe-prints' },
            { n: 'Medium box', d: [45, 30, 25], i: 'fa-box' },
            { n: 'Large carton', d: [60, 40, 40], i: 'fa-boxes-stacked' }
        ],
        'E-commerce order': [
            { n: 'Poly mailer', d: [30, 25, 5], i: 'fa-bag-shopping' },
            { n: 'Shoe box', d: [35, 20, 15], i: 'fa-shoe-prints' },
            { n: 'Medium box', d: [45, 30, 25], i: 'fa-box' },
            { n: 'Large carton', d: [60, 40, 40], i: 'fa-boxes-stacked' }
        ],
        'Commercial cargo': [
            { n: 'Small carton', d: [50, 40, 40], i: 'fa-box' },
            { n: 'Standard carton', d: [60, 40, 40], i: 'fa-box' },
            { n: 'Large carton', d: [70, 50, 50], i: 'fa-boxes-stacked' },
            { n: 'Pallet', d: [120, 80, 100], i: 'fa-pallet' }
        ]
    };
    var SVC_HINTS = {
        express: 'Fastest option, best for urgent documents and parcels.',
        economy: 'Lower cost with a longer transit time. Best for non-urgent shipments.',
        door: 'We pick up from your address and deliver to the recipient.',
        air: 'Commercial cargo by air. Faster than sea, priced by chargeable weight.',
        sea: 'Large or heavy cargo by sea. Lowest cost, longest transit.'
    };
    var CBADGE = { dhl: 'DH', fedex: 'FX', ups: 'UP', aramex: 'AR', jpex: 'JP', gpo: 'GP' };
    var PTIMES = [
        { v: 'anytime', l: 'Any time' },
        { v: 'morning', l: 'Morning (9 AM – 12 PM)' },
        { v: 'afternoon', l: 'Afternoon (12 PM – 4 PM)' },
        { v: 'evening', l: 'Evening (4 PM – 8 PM)' }
    ];

    /* ---------- Seed (sample) data ---------- */
    function ev(list) { return list.map(function (a) { return { t: a[0], title: a[1], loc: a[2] }; }); }
    function seed() {
        var personal = {
            id: 'personal', kind: 'personal', name: 'Personal account', owner: 'Rahim Khan', role: 'Owner',
            user: { name: 'Rahim Khan', email: 'rahim@example.com', phone: '+880 1712-345678', country: 'Bangladesh', address: 'House 12, Road 4, Banani, Dhaka 1213', since: 'Mar 2026' },
            senders: [
                { id: 's1', label: 'Home', name: 'Rahim Khan', phone: '+880 1712-345678', email: 'rahim@example.com', addr: 'House 12, Road 4, Banani', city: 'Dhaka', postal: '1213', country: 'Bangladesh', def: true },
                { id: 's2', label: 'Mother – Dhaka', name: 'Momina Khan', phone: '+880 1811-223344', email: 'momina@example.com', addr: 'Flat 5B, Green Road', city: 'Dhaka', postal: '1205', country: 'Bangladesh' },
                { id: 's3', label: 'Father – Chattogram', name: 'Karim Khan', phone: '+880 1911-556677', email: '', addr: '22 Agrabad C/A', city: 'Chattogram', postal: '4100', country: 'Bangladesh' }
            ],
            receivers: [
                { id: 'r1', label: 'Arif – New York', name: 'Arif Khan', phone: '+1 212-555-0134', email: 'arif@example.com', addr: '25 Broadway, Manhattan', city: 'New York', postal: '10004', country: 'United States', def: true },
                { id: 'r2', label: 'Asma – Chicago', name: 'Asma Khan', phone: '+1 312-555-0188', email: '', addr: '410 N Michigan Ave', city: 'Chicago', postal: '60611', country: 'United States' },
                { id: 'r3', label: 'Office – London', name: 'Nadia Rahman', phone: '+44 20 7946 0958', email: 'nadia@example.com', addr: '14 Brick Lane', city: 'London', postal: 'E1 6RF', country: 'United Kingdom' },
                { id: 'r4', label: 'Cousin – Toronto', name: 'Imran Hossain', phone: '+1 416-555-0112', email: '', addr: '88 King St W', city: 'Toronto', postal: 'M5H 1A1', country: 'Canada' }
            ],
            shipments: [
                { id: 'JPX-2049-7740', from: 'Dhaka', to: 'Chicago', toCountry: 'United States', weight: 6, kind: 'Parcel', service: 'express', status: 'booked', date: 'Oct 10, 2026', eta: 'Pickup pending', desc: 'Gift items (clothes, spices)', sender: 's2', receiver: 'r2', by: 'Momina Khan', events: ev([['Oct 10, 2026 · 6:20 PM', 'Booking confirmed', 'Dhaka, BD'], ['Oct 10, 2026 · 6:20 PM', 'Pickup request received', 'Dhaka, BD']]) },
                { id: 'JPX-2048-6192', from: 'Dhaka', to: 'New York', toCountry: 'United States', weight: 2.5, kind: 'Parcel', service: 'express', status: 'transit', date: 'Oct 06, 2026', eta: 'Est. Oct 14', desc: 'Clothing and gifts', sender: 's1', receiver: 'r1', by: 'Rahim Khan', events: ev([['Oct 10, 2026 · 8:35 AM', 'Departed international hub', 'Dhaka, BD'], ['Oct 08, 2026 · 2:10 PM', 'Arrived at export facility', 'Dhaka, BD'], ['Oct 06, 2026 · 5:45 PM', 'Picked up from sender', 'Banani, Dhaka'], ['Oct 06, 2026 · 11:00 AM', 'Booking confirmed', 'Dhaka, BD']]) },
                { id: 'JPX-2047-5108', from: 'Dhaka', to: 'London', toCountry: 'United Kingdom', weight: .4, kind: 'Documents', service: 'document', status: 'delivered', date: 'Oct 02, 2026', eta: 'Delivered Oct 08', desc: 'Academic documents', sender: 's1', receiver: 'r3', by: 'Rahim Khan', events: ev([['Oct 08, 2026 · 11:42 AM', 'Delivered to recipient', 'London, UK'], ['Oct 07, 2026 · 9:05 AM', 'Out for delivery', 'London, UK'], ['Oct 05, 2026 · 4:30 PM', 'Customs cleared', 'London, UK'], ['Oct 03, 2026 · 7:15 AM', 'Departed international hub', 'Dhaka, BD'], ['Oct 02, 2026 · 3:00 PM', 'Picked up from sender', 'Banani, Dhaka']]) },
                { id: 'JPX-2046-3821', from: 'Chattogram', to: 'Toronto', toCountry: 'Canada', weight: 4, kind: 'Parcel', service: 'economy', status: 'customs', date: 'Sep 29, 2026', eta: 'Awaiting customs', desc: 'Handicrafts', sender: 's3', receiver: 'r4', by: 'Rahim Khan', events: ev([['Oct 11, 2026 · 9:15 AM', 'Customs documents under review', 'Toronto, CA'], ['Oct 09, 2026 · 6:00 AM', 'Arrived at destination country', 'Toronto, CA'], ['Oct 02, 2026 · 1:20 PM', 'Departed origin country', 'Dhaka, BD'], ['Sep 29, 2026 · 12:10 PM', 'Picked up from sender', 'Chattogram, BD']]) },
                { id: 'JPX-2044-9034', from: 'Dhaka', to: 'New York', toCountry: 'United States', weight: 1.2, kind: 'Parcel', service: 'express', status: 'delivered', date: 'Sep 12, 2026', eta: 'Delivered Sep 18', desc: 'Medicine & books', sender: 's1', receiver: 'r1', by: 'Sadia Khan', events: ev([['Sep 18, 2026 · 2:25 PM', 'Delivered to recipient', 'New York, US'], ['Sep 12, 2026 · 10:00 AM', 'Picked up from sender', 'Banani, Dhaka']]) },
                { id: 'JPX-2043-1182', from: 'Dhaka', to: 'Rome', toCountry: 'Italy', weight: 3.1, kind: 'Parcel', service: 'economy', status: 'exception', stage: 3, date: 'Oct 04, 2026', eta: 'On hold', desc: 'Dry food items', sender: 's1', receiver: 'r3', by: 'Rahim Khan', note: 'The delivery address is incomplete. Please confirm the apartment number and postal code so we can release your parcel.', events: ev([['Oct 10, 2026 · 4:05 PM', 'Delivery on hold: address incomplete', 'Rome, IT'], ['Oct 09, 2026 · 10:30 AM', 'Arrived at destination country', 'Rome, IT'], ['Oct 04, 2026 · 2:00 PM', 'Picked up from sender', 'Banani, Dhaka']]) }
            ],
            quotes: [
                { id: 'QT-2026-0184', to: 'New York', toCountry: 'United States', from: 'Dhaka', weight: 3, kind: 'Parcel', service: 'express', price: 6150, valid: 'Oct 16, 2026', status: 'open', requested: 'Oct 09, 2026', sender: 's1', receiver: 'r1', desc: 'Personal parcel' },
                { id: 'QT-2026-0179', to: 'London', toCountry: 'United Kingdom', from: 'Dhaka', weight: .4, kind: 'Documents', service: 'document', price: 1940, valid: 'Oct 05, 2026', status: 'booked', requested: 'Sep 30, 2026', sender: 's1', receiver: 'r3', desc: 'Academic documents', shipmentId: 'JPX-2047-5108' },
                { id: 'QT-2026-0171', to: 'Toronto', toCountry: 'Canada', from: 'Chattogram', weight: 8, kind: 'Parcel', service: 'economy', price: 9040, valid: 'Sep 25, 2026', status: 'expired', requested: 'Sep 18, 2026', sender: 's3', receiver: 'r4', desc: 'Handicrafts' }
            ],
            members: [
                { id: 'm1', name: 'Momina Khan', email: 'momina@example.com', rel: 'Mother', role: 'Family member', status: 'active', perms: ['ship.view', 'ship.create', 'track', 'quote'] },
                { id: 'm2', name: 'Sadia Khan', email: 'sadia@example.com', rel: 'Wife', role: 'Family member', status: 'active', perms: ['ship.view', 'ship.create', 'track', 'docs.view', 'docs.upload'] },
                { id: 'm3', name: 'Asma Khan', email: 'asma@example.com', rel: 'Sister', role: 'Viewer', status: 'invited', perms: ROLES['Viewer'].slice() }
            ],
            documents: [
                { id: 'd1', name: 'Commercial-invoice.pdf', type: 'Invoice', ship: 'JPX-2048-6192', added: 'Oct 07, 2026', size: '184 KB', by: 'Rahim Khan' },
                { id: 'd2', name: 'AWB-JPX-2048-6192.pdf', type: 'AWB', ship: 'JPX-2048-6192', added: 'Oct 06, 2026', size: '92 KB', by: 'JP Express' },
                { id: 'd3', name: 'Proof-of-delivery-JPX-2047-5108.pdf', type: 'POD', ship: 'JPX-2047-5108', added: 'Oct 08, 2026', size: '146 KB', by: 'JP Express' },
                { id: 'd4', name: 'Packing-list.pdf', type: 'Packing list', ship: 'JPX-2046-3821', added: 'Sep 29, 2026', size: '71 KB', by: 'Rahim Khan' },
                { id: 'd5', name: 'Customs-declaration.pdf', type: 'Customs', ship: 'JPX-2046-3821', added: 'Oct 09, 2026', size: '120 KB', by: 'JP Express' }
            ],
            invoices: [
                { id: 'INV-2026-0420', ship: 'JPX-2049-7740', amount: 11250, status: 'unpaid', date: 'Oct 10, 2026', due: 'Oct 20, 2026' },
                { id: 'INV-2026-0412', ship: 'JPX-2048-6192', amount: 5430, status: 'unpaid', date: 'Oct 06, 2026', due: 'Oct 18, 2026' },
                { id: 'INV-2026-0398', ship: 'JPX-2047-5108', amount: 1940, status: 'paid', date: 'Oct 02, 2026', due: 'Oct 12, 2026', paidOn: 'Oct 03, 2026', method: 'bKash' },
                { id: 'INV-2026-0377', ship: 'JPX-2046-3821', amount: 4980, status: 'paid', date: 'Sep 29, 2026', due: 'Oct 09, 2026', paidOn: 'Sep 29, 2026', method: 'Card' },
                { id: 'INV-2026-0361', ship: 'JPX-2044-9034', amount: 3120, status: 'paid', date: 'Sep 12, 2026', due: 'Sep 22, 2026', paidOn: 'Sep 13, 2026', method: 'Nagad' }
            ],
            notifications: [
                { id: 'n1', icon: 'fa-triangle-exclamation', tone: 'bad', title: 'Action needed on JPX-2043-1182', text: 'Delivery is on hold because the address is incomplete.', time: 'Oct 10 · 4:05 PM', ship: 'JPX-2043-1182', unread: true },
                { id: 'n2', icon: 'fa-box', tone: 'info', title: 'Booking confirmed', text: 'JPX-2049-7740 was booked by Momina Khan. Pickup is pending.', time: 'Oct 10 · 6:20 PM', ship: 'JPX-2049-7740', unread: true },
                { id: 'n3', icon: 'fa-plane-departure', tone: 'warn', title: 'Your shipment is in transit', text: 'JPX-2048-6192 departed the international hub.', time: 'Oct 10 · 8:35 AM', ship: 'JPX-2048-6192', unread: true },
                { id: 'n4', icon: 'fa-file-invoice', tone: 'violet', title: 'Invoice issued', text: 'INV-2026-0412 is due on Oct 18, 2026.', time: 'Oct 06 · 11:05 AM', unread: false },
                { id: 'n5', icon: 'fa-circle-check', tone: 'ok', title: 'Delivery completed', text: 'JPX-2047-5108 was delivered successfully.', time: 'Oct 08 · 11:42 AM', ship: 'JPX-2047-5108', unread: false }
            ],
            tickets: [
                { id: 'TKT-1042', subject: 'Tracking has not updated for 2 days', cat: 'Tracking', ship: 'JPX-2046-3821', status: 'open', created: 'Oct 10, 2026', msgs: [{ who: 'You', t: 'Oct 10, 2026 · 9:02 AM', text: 'My shipment has not been updated for 2 days. Could you check the customs status?' }, { who: 'JP Express Support', t: 'Oct 10, 2026 · 11:40 AM', text: 'Thanks for contacting us. Our customs desk is checking the documents and will update you today.' }] }
            ]
        };

        var business = {
            id: 'business', kind: 'business', name: 'ABC Garments Ltd.', owner: 'Md Rahman', role: 'Operations',
            user: personal.user,
            senders: [{ id: 'bs1', label: 'Head office', name: 'ABC Garments Ltd.', phone: '+880 2-5566-7788', email: 'export@abcgarments.example', addr: 'Plot 14, Tejgaon I/A', city: 'Dhaka', postal: '1208', country: 'Bangladesh', def: true }],
            receivers: [
                { id: 'br1', label: 'USA Buyer A', name: 'Northwind Apparel', phone: '+1 646-555-0101', email: '', addr: '350 5th Ave', city: 'New York', postal: '10118', country: 'United States', def: true },
                { id: 'br2', label: 'UK Buyer', name: 'Harlow & Co', phone: '+44 20 7946 0001', email: '', addr: '9 Carnaby St', city: 'London', postal: 'W1F 9PS', country: 'United Kingdom' }
            ],
            shipments: [
                { id: 'JPX-3012-4471', from: 'Dhaka', to: 'New York', toCountry: 'United States', weight: 18.5, kind: 'Commercial', service: 'express', status: 'out', date: 'Oct 08, 2026', eta: 'Arriving today', desc: 'Garment samples', sender: 'bs1', receiver: 'br1', by: 'Karim (Operations)', events: ev([['Oct 10, 2026 · 7:10 AM', 'Departed international hub', 'Dhaka, BD'], ['Oct 08, 2026 · 3:00 PM', 'Picked up from sender', 'Tejgaon, Dhaka']]) },
                { id: 'JPX-3011-0968', from: 'Dhaka', to: 'London', toCountry: 'United Kingdom', weight: 12, kind: 'Commercial', service: 'economy', status: 'delivered', date: 'Sep 28, 2026', eta: 'Delivered Oct 07', desc: 'Fabric swatches', sender: 'bs1', receiver: 'br2', by: 'Karim (Operations)', events: ev([['Oct 07, 2026 · 10:20 AM', 'Delivered to recipient', 'London, UK'], ['Sep 28, 2026 · 2:00 PM', 'Picked up from sender', 'Tejgaon, Dhaka']]) },
                { id: 'JPX-3010-7720', from: 'Dhaka', to: 'New York', toCountry: 'United States', weight: 7.2, kind: 'Commercial', service: 'express', status: 'booked', date: 'Oct 11, 2026', eta: 'Pickup pending', desc: 'Buyer samples', sender: 'bs1', receiver: 'br1', by: 'Karim (Operations)', events: ev([['Oct 11, 2026 · 9:00 AM', 'Booking confirmed', 'Dhaka, BD']]) }
            ],
            quotes: [{ id: 'QT-2026-0190', to: 'London', toCountry: 'United Kingdom', from: 'Dhaka', weight: 25, kind: 'Commercial', service: 'economy', price: 25150, valid: 'Oct 18, 2026', status: 'open', requested: 'Oct 10, 2026', sender: 'bs1', receiver: 'br2', desc: 'Garment cartons' }],
            members: [
                { id: 'bm1', name: 'Md Rahman', email: 'owner@abcgarments.example', rel: 'Owner', role: 'Owner', status: 'active', perms: ALL.slice() },
                { id: 'bm2', name: 'Jannat Akter', email: 'finance@abcgarments.example', rel: 'Finance', role: 'Finance', status: 'active', perms: ROLES['Finance'].slice() }
            ],
            documents: [
                { id: 'bd1', name: 'Packing-list-JPX-3012.pdf', type: 'Packing list', ship: 'JPX-3012-4471', added: 'Oct 08, 2026', size: '96 KB', by: 'Karim' },
                { id: 'bd2', name: 'Export-invoice-JPX-3011.pdf', type: 'Invoice', ship: 'JPX-3011-0968', added: 'Sep 28, 2026', size: '210 KB', by: 'Karim' }
            ],
            invoices: [],
            notifications: [
                { id: 'bn1', icon: 'fa-plane-departure', tone: 'warn', title: 'Your shipment is in transit', text: 'JPX-3012-4471 departed the international hub.', time: 'Oct 10 · 7:10 AM', ship: 'JPX-3012-4471', unread: true },
                { id: 'bn2', icon: 'fa-circle-check', tone: 'ok', title: 'Delivery completed', text: 'JPX-3011-0968 was delivered successfully.', time: 'Oct 07 · 10:20 AM', ship: 'JPX-3011-0968', unread: false }
            ],
            tickets: []
        };
        /* Corporate account is a separate account context with isolated demo data.
           Production data and authorization must be enforced by the Laravel API. */
        var corporate = JSON.parse(JSON.stringify(business));
        corporate.id = 'corporate';
        corporate.kind = 'corporate';
        corporate.name = 'JPX Corporate Group';
        corporate.owner = 'Rahim Khan';
        corporate.role = 'Owner';
        corporate.user = JSON.parse(JSON.stringify(personal.user));
        corporate.user.name = 'Rahim Khan';
        corporate.user.email = 'rahim@example.com';
        corporate.branches = [
            { id: 'br-dhk', name: 'Dhaka Head Office', city: 'Dhaka', users: 8 },
            { id: 'br-ctg', name: 'Chattogram Branch', city: 'Chattogram', users: 4 },
            { id: 'br-uk', name: 'United Kingdom Office', city: 'London', users: 3 }
        ];
        corporate.departments = ['Export Operations', 'Finance & Billing', 'Customer Service', 'Sales'];
        corporate.credit = { limit: 500000, used: 180000, approved: false };
        corporate.apiReady = true;
        return { active: 'personal', accounts: { personal: personal, business: business, corporate: corporate } };
    }

    /* ---------- State + persistence ---------- */
    var DB;
    function load() {
        try { var raw = localStorage.getItem(PORTAL_CONFIG.storageKey); if (raw) { var d = JSON.parse(raw); if (d && d.accounts) return d; } } catch (e) { }
        return seed();
    }
    function save() { try { localStorage.setItem(PORTAL_CONFIG.storageKey, JSON.stringify(DB)); } catch (e) { } }
    DB = load();
    /* Upgrade existing browser demo data so the newly introduced Corporate
       account appears without deleting a customer's saved demo workspace. */
    if (!DB.accounts.corporate && DB.accounts.business) {
        DB.accounts.corporate = JSON.parse(JSON.stringify(DB.accounts.business));
        DB.accounts.corporate.id = 'corporate';
        DB.accounts.corporate.kind = 'corporate';
        DB.accounts.corporate.name = 'JPX Corporate Group';
        DB.accounts.corporate.owner = DB.accounts.corporate.owner || 'Account Owner';
        DB.accounts.corporate.role = 'Owner';
        DB.accounts.corporate.branches = [
            { id: 'br-dhk', name: 'Dhaka Head Office', city: 'Dhaka', users: 8 },
            { id: 'br-ctg', name: 'Chattogram Branch', city: 'Chattogram', users: 4 },
            { id: 'br-uk', name: 'United Kingdom Office', city: 'London', users: 3 }
        ];
        DB.accounts.corporate.departments = ['Export Operations', 'Finance & Billing', 'Customer Service', 'Sales'];
        DB.accounts.corporate.credit = { limit: 500000, used: 180000, approved: false };
        DB.accounts.corporate.apiReady = true;
        save();
    }
    function A() { return DB.accounts[DB.active]; }
    function can(p) { var a = A(); return ROLES[a.role] ? ROLES[a.role].indexOf(p) > -1 : false; }
    function isBiz() { return A().kind === 'business' || A().kind === 'corporate'; }
    function accountTypeLabel(kind) { return kind === 'corporate' ? 'Corporate' : kind === 'business' ? 'Business' : 'Personal'; }
    function accountIcon(kind) { return kind === 'personal' ? 'fa-user' : kind === 'corporate' ? 'fa-city' : 'fa-building'; }
    function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0]; }
    function findShip(id) { return A().shipments.filter(function (s) { return s.id.toUpperCase() === String(id).trim().toUpperCase(); })[0]; }
    function unreadCount() { return A().notifications.filter(function (n) { return n.unread; }).length; }
    function outstanding() { return A().invoices.filter(function (i) { return i.status === 'unpaid'; }).reduce(function (s, i) { return s + i.amount; }, 0); }

    /* Hook for your Laravel API. Demo mode just resolves. */
    function sync(action, payload) {
        if (!PORTAL_CONFIG.apiBase) return Promise.resolve({ demo: true });
        var token = $('meta[name="csrf-token"]');
        return fetch(PORTAL_CONFIG.apiBase + '/' + action, {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': token ? token.content : '' },
            body: JSON.stringify({ account: DB.active, data: payload })
        }).then(function (r) { return r.json().catch(function () { return {}; }); });
    }

    /* ---------- UI primitives ---------- */
    function toast(msg, tone) {
        toastEl.className = 'toast show' + (tone ? ' ' + tone : '');
        toastEl.textContent = msg;
        clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.classList.remove('show'); }, 3400);
    }
    function setFlash(obj) { try { sessionStorage.setItem(FLASH_KEY, JSON.stringify(obj)); } catch (e) { } }
    function popFlash() {
        try {
            var raw = sessionStorage.getItem(FLASH_KEY);
            if (!raw) return null;
            sessionStorage.removeItem(FLASH_KEY);
            return JSON.parse(raw);
        } catch (e) { return null; }
    }
    function toastOrFlash(msg, tone, targetRoute) {
        if (!targetRoute || targetRoute === route) toast(msg, tone);
        else setFlash({ toast: { msg: msg, tone: tone || '' } });
    }
    function saveWiz() {
        try {
            if (wiz) sessionStorage.setItem(WIZ_KEY, JSON.stringify({ account: DB.active, wiz: wiz }));
            else sessionStorage.removeItem(WIZ_KEY);
        } catch (e) { }
    }
    function loadWiz() {
        try {
            var raw = sessionStorage.getItem(WIZ_KEY);
            if (!raw) return null;
            var d = JSON.parse(raw);
            if (d && d.account === DB.active && d.wiz) return d.wiz;
        } catch (e) { }
        return null;
    }
    function badge(status) { var s = STATUS[status] || STATUS.booked; return '<span class="badge ' + s.cls + '"><i class="dot"></i>' + esc(s.label) + '</span>'; }

    /* ---------- 6-step shipment progress (same stages as track-shipment.html) ---------- */
    function stepOf(s) {
        if (typeof s.stage === 'number') return Math.min(Math.max(s.stage, 0), STEPS.length - 1);
        return (STATUS[s.status] || STATUS.booked).step;
    }
    function stepperHtml(s) {
        var step = stepOf(s), bad = s.status === 'exception';
        return '<div class="stepper-wrap">' +
            '<div class="step-meta"><b>' + (bad ? 'Action needed' : 'Step ' + (step + 1) + ' of ' + STEPS.length) + '</b><span>' + esc(STEPS[step]) + '</span></div>' +
            '<ol class="stepper' + (bad ? ' is-bad' : '') + (!bad && step === STEPS.length - 1 ? ' is-complete' : '') + '" aria-label="Shipment progress: ' + esc(STEPS[step]) + ', step ' + (step + 1) + ' of ' + STEPS.length + '">' +
            STEPS.map(function (l, i) {
                var c = i < step ? 'done' : i === step ? (bad ? 'cur' : 'done cur') : '';
                return '<li class="' + c + '"' + (i === step ? ' aria-current="step"' : '') + '><span><i class="fa-solid ' + (bad && i === step ? 'fa-exclamation' : 'fa-check') + '" aria-hidden="true"></i></span><b>' + esc(l).replace(/^(Picked|In|Out for)\s/, '$1<br>') + '</b></li>';
            }).join('') + '</ol></div>';
    }

    /* ---------- Tracking history: every logged event is a completed milestone ---------- */
    function tlHtml(s) {
        var bad = s.status === 'exception', done = s.status === 'delivered';
        return '<ol class="tl tl-pro' + (bad ? ' is-bad' : '') + (done ? ' is-complete' : '') + '" aria-label="Tracking history, ' + s.events.length + ' updates">' +
            s.events.map(function (e, i) {
                return '<li class="done' + (i === 0 ? ' cur' : '') + '"><span class="tl-dot"><i class="fa-solid ' + (i === 0 && bad ? 'fa-exclamation' : 'fa-check') + '" aria-hidden="true"></i></span>' +
                    '<div class="tl-body"><div class="tl-row"><b>' + esc(e.title) + '</b>' + (i === 0 ? '<em class="tl-new">Latest</em>' : '') + '</div>' +
                    '<small>' + esc(e.t) + ' · ' + esc(e.loc) + '</small></div></li>';
            }).join('') + '</ol>';
    }

    var lastFocus = null, modalCount = 0;
    function openModal(o) {
        lastFocus = document.activeElement;
        var el = document.createElement('div');
        el.className = 'modal' + (o.wide ? ' wide' : '');
        el.setAttribute('role', 'presentation');
        el.innerHTML = '<div class="modal-back" data-action="closeModal"></div>' +
            '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="mTitle">' +
            '<div class="sheet-grab" aria-hidden="true"></div>' +
            '<header class="sheet-head"><div><h2 id="mTitle">' + esc(o.title) + '</h2>' + (o.sub ? '<p>' + esc(o.sub) + '</p>' : '') + '</div>' +
            '<button class="icon-btn" data-action="closeModal" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></header>' +
            '<div class="sheet-body">' + o.body + '</div>' + (o.footer ? '<footer class="sheet-foot">' + o.footer + '</footer>' : '') + '</div>';
        modalRoot.appendChild(el);
        modalCount++; document.body.classList.add('lock');
        requestAnimationFrame(function () { el.classList.add('in'); });
        var f = $('input:not([type=hidden]),select,textarea,button.btn', $('.sheet-body', el)) || $('.sheet-head .icon-btn', el);
        if (f && !window.matchMedia('(pointer: coarse)').matches) f.focus(); else $('.sheet', el).setAttribute('tabindex', '-1');
        if (o.onMount) o.onMount(el);
        return el;
    }
    function closeModal() {
        var all = $$('.modal', modalRoot), el = all[all.length - 1];
        if (!el) return;
        el.classList.remove('in');
        setTimeout(function () { el.remove(); }, reduced ? 0 : 220);
        modalCount = Math.max(0, modalCount - 1);
        if (!modalCount) document.body.classList.remove('lock');
        if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { }
    }
    function confirmBox(o) {
        var el = openModal({
            title: o.title, body: '<p class="muted-p">' + esc(o.text) + '</p>',
            footer: '<button class="btn btn-ghost" data-action="closeModal">Cancel</button><button class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" id="cfmOk">' + esc(o.ok || 'Confirm') + '</button>'
        });
        $('#cfmOk', el).addEventListener('click', function () { closeModal(); o.onOk(); });
    }
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { closeProfile(); if (modalCount) closeModal(); else closeNav(); }
        if (e.key === 'Tab' && modalCount) {
            var all = $$('.modal', modalRoot), sheet = $('.sheet', all[all.length - 1]);
            var f = $$('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])', sheet).filter(function (x) { return x.offsetParent !== null; });
            if (!f.length) return;
            var first = f[0], last = f[f.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    });

    function openNav() { $('#sidebar').classList.add('open'); $('#scrim').classList.add('show'); document.body.classList.add('lock'); }
    function closeNav() { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show'); if (!modalCount) document.body.classList.remove('lock'); }

    /* ---------- Profile dropdown ---------- */
    function closeProfile() {
        var w = $('#profileWrap'); if (!w) return;
        w.classList.remove('open'); w.classList.add('shut');
        var b = $('#profileBtn'); if (b) b.setAttribute('aria-expanded', 'false');
    }
    function toggleProfile() {
        var w = $('#profileWrap'); if (!w) return;
        if (w.classList.contains('open')) { closeProfile(); return; }
        w.classList.remove('shut'); w.classList.add('open');
        $('#profileBtn').setAttribute('aria-expanded', 'true');
    }

    /* ---------- Field helpers ---------- */
    function field(label, name, o) {
        o = o || {};
        var id = 'f_' + name + (o.suffix || '');
        var ctl;
        if (o.type === 'select') {
            ctl = '<select id="' + id + '" name="' + name + '"' + (o.req ? ' required' : '') + '>' + o.options.map(function (op) {
                var v = typeof op === 'object' ? op.v : op, l = typeof op === 'object' ? op.l : op;
                return '<option value="' + esc(v) + '"' + (String(o.value) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>';
            }).join('') + '</select>';
        } else if (o.type === 'textarea') {
            ctl = '<textarea id="' + id + '" name="' + name + '" rows="' + (o.rows || 4) + '" placeholder="' + esc(o.ph || '') + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + '>' + esc(o.value || '') + '</textarea>';
        } else {
            ctl = '<input id="' + id + '" name="' + name + '" type="' + (o.type || 'text') + '" value="' + esc(o.value == null ? '' : o.value) + '" placeholder="' + esc(o.ph || '') + '"' +
                (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') + (o.step ? ' step="' + o.step + '"' : '') + (o.min != null ? ' min="' + o.min + '"' : '') +
                (o.max ? ' maxlength="' + o.max + '"' : '') + (o.ac ? ' autocomplete="' + o.ac + '"' : '') + '>';
        }
        return '<div class="fld' + (o.span ? ' span2' : '') + '" data-f="' + name + '"><label for="' + id + '">' + esc(label) + (o.req ? ' <i class="req">*</i>' : '') + '</label>' + ctl +
            (o.hint ? '<small class="hint">' + esc(o.hint) + '</small>' : '') + '<small class="err" role="alert"></small></div>';
    }
    function setErr(form, name, msg) {
        var f = $('[data-f="' + name + '"]', form); if (!f) return;
        f.classList.toggle('has-error', !!msg);
        var er = $('.err', f); if (er) er.textContent = msg || '';
        var c = $('input,select,textarea', f); if (c) { if (msg) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid'); }
    }
    function formData(form) { var o = {}; $$('input,select,textarea', form).forEach(function (c) { if (!c.name) return; o[c.name] = c.type === 'checkbox' ? c.checked : c.value.trim(); }); return o; }
    function firstBad(form) { return $('.has-error input,.has-error select,.has-error textarea', form); }
    function phoneOk(v) { var d = String(v).replace(/\D/g, ''); return /^\+?[0-9\s().-]+$/.test(v) && d.length >= 7 && d.length <= 15; }
    var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    document.addEventListener('input', function (e) { var f = e.target.closest && e.target.closest('.fld.has-error'); if (f) { f.classList.remove('has-error'); var er = $('.err', f); if (er) er.textContent = ''; } });

    /* =====================================================================
       VIEWS
       ===================================================================== */
    var NAV = [
        { id: 'dashboard', label: 'Dashboard', icon: 'fa-table-cells-large' },
        { id: 'shipments', label: 'My shipments', icon: 'fa-box', perm: 'ship.view', count: true },
        { id: 'create', label: 'Create shipment', icon: 'fa-circle-plus', perm: 'ship.create' },
        { id: 'tracking', label: 'Track shipment', icon: 'fa-location-crosshairs', perm: 'track' },
        { id: 'quotes', label: 'Quotes & bookings', icon: 'fa-file-invoice-dollar', perm: 'quote' },
        { id: 'contacts', label: 'Address book', icon: 'fa-address-book', perm: 'contacts' },
        { id: 'family', label: 'Family & access', alt: 'Team & access', icon: 'fa-people-roof', perm: 'members' },
        { id: 'documents', label: 'Documents', icon: 'fa-folder-open', perm: 'docs.view' },
        { id: 'billing', label: 'Invoices & payments', icon: 'fa-wallet', perm: 'billing.view' },
        { id: 'notifications', label: 'Notifications', icon: 'fa-bell', badge: true },
        { id: 'support', label: 'Help & support', icon: 'fa-headset', perm: 'support' },
        { id: 'profile', label: 'Profile & security', icon: 'fa-user-shield' }
    ];
    var TITLES = {}; NAV.forEach(function (n) { TITLES[n.id] = n.label; });
    TITLES.activity = 'Activity Log';
    var route = 'dashboard', filterState = { status: 'all', q: '' }, docFilter = 'all', contactTab = 'receivers', wiz = null;

    function pageHead(eyebrow, title, sub, actionHtml) {
        return '<div class="page-head"><div><div class="eyebrow">' + esc(eyebrow) + '</div><h1>' + esc(title) + '</h1>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>' + (actionHtml ? '<div class="ph-actions">' + actionHtml + '</div>' : '') + '</div>';
    }
    function locked(id) {
        var n = NAV.filter(function (x) { return x.id === id; })[0];
        return '<div class="panel empty"><span class="empty-ico lock"><i class="fa-solid fa-lock"></i></span><h3>Not available for your role</h3>' +
            '<p>Your role in <b>' + esc(A().name) + '</b> (' + esc(A().role) + ') does not include “' + esc(n ? (isBiz() && n.alt ? n.alt : n.label) : id) + '”. Ask the account owner if you need access.</p>' +
            '<button class="btn btn-primary" data-nav="dashboard">Back to dashboard</button></div>';
    }
    function emptyState(icon, title, text, cta) {
        return '<div class="empty"><span class="empty-ico"><i class="fa-solid ' + icon + '"></i></span><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' + (cta || '') + '</div>';
    }
    function ctaBtn(label, attrs, icon) { return '<button class="btn btn-primary" ' + attrs + '>' + (icon ? '<i class="fa-solid ' + icon + '"></i> ' : '') + esc(label) + '</button>'; }
    function shipLabel(s) { return esc(s.from) + ' <i class="fa-solid fa-arrow-right-long arrow"></i> ' + esc(s.to); }

    /* ---------- Dashboard hero: rotating dotted world map + flying plane ---------- */
    var WORLD = [
        '..........#########..####..............#############....',
        '...#######################...#########################..',
        '...######################....#########################..',
        '....#################......###########################..',
        '.....#################....############################..',
        '.....################.....#############################.',
        '......##############......############################..',
        '.......###########........##########################....',
        '.......##########.........###########################...',
        '..........######...........########################.....',
        '.............########......###########......###.###.#...',
        '...............#########....###########........####.....',
        '...............#########....##########........#######...',
        '................########.....#########.........########.',
        '................#########....#########..........########',
        '.................########....########.........########..',
        '..................#######.....#######........##########.',
        '..................######.......#####.........##########.',
        '..................#####.......................#######...',
        '..................####................................##',
        '..................###...................................'
    ];
    var PLANE = [[9, 0], [3, -1.8], [-1, -8], [-3.5, -8], [-1.8, -1.6], [-6, -1.2], [-7.5, -3.6], [-9, -3.6], [-8, 0], [-9, 3.6], [-7.5, 3.6], [-6, 1.2], [-1.8, 1.6], [-3.5, 8], [-1, 8], [3, 1.8]];
    /* ship: hull (bow = +x), deck cabin, funnel, containers */
    var SHIP_HULL = [[10, -1.2], [7, 3.4], [-8, 3.4], [-10.5, -3.8], [6.5, -3.8]];
    var SHIP_CABIN = [[-6.6, -3.8], [-6.6, -7.4], [-2.6, -7.4], [-2.6, -3.8]];
    var SHIP_BOX = [[1.2, '#F26323'], [3.7, '#ffd08a'], [6.2, '#8ea2ff']];
    var heroRAF = 0;

    function stopHero() { if (heroRAF) cancelAnimationFrame(heroRAF); heroRAF = 0; }

    function startHero() {
        stopHero();
        var cv = $('#heroCanvas'); if (!cv || !cv.getContext) return;
        var ctx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2), W = 0;
        var D = Math.PI / 180, TAU = Math.PI * 2, TILT = .42, STEP = 6.4, pts = [];
        WORLD.forEach(function (row, r) {
            for (var c = 0; c < 56; c++) if (row.charAt(c) === '#') pts.push([(80 - (r + .5) * STEP) * D, ((c + .5) * STEP - 180) * D]);
        });
        var HUB = [23.8 * D, 90.4 * D]; /* Dhaka */
        var RINGS = [
            { rx: .47, ry: .17, rot: -26, sp: .00055, ph: .6, kind: 'plane', col: 'rgba(184,196,255,.38)' },
            { rx: .40, ry: .27, rot: 36, sp: -.0004, ph: 2.2, kind: 'ship', col: 'rgba(255,177,139,.34)' }
        ];

        function size() {
            W = cv.clientWidth; if (!W) return;
            cv.width = cv.height = Math.round(W * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        function proj(lat, lon, rot) {
            var l = lon - 1.58 + rot, cl = Math.cos(lat), x = cl * Math.sin(l), y = Math.sin(lat), z = cl * Math.cos(l);
            return [x, y * Math.cos(TILT) - z * Math.sin(TILT), y * Math.sin(TILT) + z * Math.cos(TILT)];
        }
        function ring(g, fn) { ctx.save(); ctx.translate(W / 2, W / 2); ctx.rotate(g.rot * D); fn(); ctx.restore(); }
        function orbiter(g, th, k) {
            var rx = g.rx * W, ry = g.ry * W, dir = g.sp < 0 ? -1 : 1;
            ring(g, function () {
                var i, a, f;
                if (g.kind === 'plane') {
                    for (i = 18; i > 0; i--) {
                        a = th - dir * i * .05; f = 1 - i / 18;
                        ctx.globalAlpha = f * .6; ctx.fillStyle = '#ff9a6b';
                        ctx.beginPath(); ctx.arc(rx * Math.cos(a), ry * Math.sin(a), 2.4 * k * f + .4, 0, TAU); ctx.fill();
                    }
                    ctx.globalAlpha = 1;
                    ctx.translate(rx * Math.cos(th), ry * Math.sin(th));
                    ctx.rotate(Math.atan2(dir * ry * Math.cos(th), -dir * rx * Math.sin(th)));
                    ctx.scale(1.15 * k, 1.15 * k);
                    ctx.shadowColor = 'rgba(242,99,35,.95)'; ctx.shadowBlur = 12;
                    ctx.fillStyle = '#fff'; ctx.beginPath();
                    PLANE.forEach(function (p, n) { if (n) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
                    ctx.closePath(); ctx.fill();
                } else {
                    var sx = rx * Math.cos(th), sy = ry * Math.sin(th), bob = reduced ? 0 : Math.sin(th * 9) * .6 * k;

                    /* wake trail (water ripples behind the ship) */
                    for (i = 22; i > 0; i--) {
                        a = th - dir * i * .045; f = 1 - i / 22;
                        ctx.globalAlpha = f * .5; ctx.fillStyle = '#cfe0ff';
                        ctx.beginPath(); ctx.arc(rx * Math.cos(a), ry * Math.sin(a) + Math.sin(i * 1.3 + th * 6) * .9 * k, (1.9 * f + .4) * k, 0, TAU); ctx.fill();
                    }
                    ctx.globalAlpha = 1;

                    ctx.translate(sx, sy + bob);
                    var tan = Math.atan2(dir * ry * Math.cos(th), -dir * rx * Math.sin(th));
                    ctx.rotate(Math.cos(tan) < 0 ? tan + Math.PI : tan); /* ship kokhono ulta hobe na */
                    if (Math.cos(tan) < 0) ctx.scale(-1, 1);
                    ctx.scale(.95 * k, .95 * k);
                    ctx.shadowColor = 'rgba(242,99,35,.85)'; ctx.shadowBlur = 10;

                    /* containers */
                    SHIP_BOX.forEach(function (b) { ctx.fillStyle = b[1]; ctx.fillRect(b[0] - 1.1, -6.6, 2.2, 2.8); });
                    ctx.shadowBlur = 0;

                    /* cabin + funnel */
                    ctx.fillStyle = '#fff'; ctx.beginPath();
                    SHIP_CABIN.forEach(function (p, n) { if (n) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
                    ctx.closePath(); ctx.fill();
                    ctx.fillStyle = '#F26323'; ctx.fillRect(-5.3, -9.6, 1.9, 2.4);

                    /* hull */
                    ctx.shadowColor = 'rgba(242,99,35,.85)'; ctx.shadowBlur = 8;
                    ctx.fillStyle = '#F26323'; ctx.beginPath();
                    SHIP_HULL.forEach(function (p, n) { if (n) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
                    ctx.closePath(); ctx.fill();
                    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(-9.2, -1.4, 17, .9);
                }
            });
        }
        function frame(t) {
            if (!document.body.contains(cv)) { heroRAF = 0; return; }
            if (cv.clientWidth !== W) size();
            if (W) {
                var c = W / 2, R = W * .27, k = W / 300, rot = reduced ? 0 : t * .00014, i, p;
                var ang = function (g) { return g.ph + (reduced ? 0 : t * g.sp); };
                ctx.clearRect(0, 0, W, W);

                /* 1. orbit lines */
                RINGS.forEach(function (g) { ring(g, function () { ctx.beginPath(); ctx.ellipse(0, 0, g.rx * W, g.ry * W, 0, 0, TAU); ctx.strokeStyle = g.col; ctx.lineWidth = 1; ctx.stroke(); }); });
                /* 2. orbiters behind the globe */
                RINGS.forEach(function (g) { var th = ang(g); if (Math.sin(th) < 0) orbiter(g, th, k); });

                /* 3. globe */
                var gr = ctx.createRadialGradient(c - R * .35, c - R * .4, R * .1, c, c, R);
                gr.addColorStop(0, '#7d8fe6'); gr.addColorStop(.55, '#394ba8'); gr.addColorStop(1, '#1c286e');
                ctx.save(); ctx.shadowColor = 'rgba(120,140,255,.45)'; ctx.shadowBlur = 26 * k;
                ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(c, c, R, 0, TAU); ctx.fill(); ctx.restore();

                /* 4. rotating world map (dots) */
                var dr = Math.max(1.1, R * .03);
                ctx.fillStyle = '#dfe6ff';
                for (i = 0; i < pts.length; i++) {
                    p = proj(pts[i][0], pts[i][1], rot); if (p[2] <= 0) continue;
                    ctx.globalAlpha = .22 + .78 * p[2];
                    ctx.beginPath(); ctx.arc(c + R * p[0], c - R * p[1], dr * (.5 + .5 * p[2]), 0, TAU); ctx.fill();
                }
                ctx.globalAlpha = 1;

                /* 5. sphere shading */
                var sh = ctx.createRadialGradient(c - R * .3, c - R * .3, R * .4, c, c, R);
                sh.addColorStop(0, 'rgba(10,16,60,0)'); sh.addColorStop(1, 'rgba(10,16,60,.5)');
                ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(c, c, R, 0, TAU); ctx.fill();

                /* 6. Dhaka hub pulse */
                p = proj(HUB[0], HUB[1], rot);
                if (p[2] > .15) {
                    var pu = reduced ? .3 : (t % 2200) / 2200, px = c + R * p[0], py = c - R * p[1];
                    ctx.strokeStyle = 'rgba(255,138,87,' + (1 - pu) * .85 + ')'; ctx.lineWidth = 1.5;
                    ctx.beginPath(); ctx.arc(px, py, (3 + pu * 11) * k, 0, TAU); ctx.stroke();
                    ctx.fillStyle = '#F26323'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2;
                    ctx.beginPath(); ctx.arc(px, py, 3 * k, 0, TAU); ctx.fill(); ctx.stroke();
                }

                /* 7. front half of orbit lines + orbiters in front */
                RINGS.forEach(function (g) { ring(g, function () { ctx.beginPath(); ctx.ellipse(0, 0, g.rx * W, g.ry * W, 0, 0, Math.PI); ctx.strokeStyle = 'rgba(214,222,255,.5)'; ctx.lineWidth = 1.2; ctx.stroke(); }); });
                RINGS.forEach(function (g) { var th = ang(g); if (Math.sin(th) >= 0) orbiter(g, th, k); });
            }
            if (!reduced) heroRAF = requestAnimationFrame(frame);
        }
        size();
        if (reduced) frame(0); else heroRAF = requestAnimationFrame(frame);
    }

    /* ---------- Dashboard ---------- */
    function vDashboard() {
        var a = A(), sh = a.shipments, h = new Date().getHours();
        var greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
        var first = a.user.name.split(' ')[0];
        var cnt = function (f) { return sh.filter(f).length; };
        var active = cnt(function (s) { return s.status !== 'delivered'; });
        var stats = [
            { k: 'Total shipments', v: sh.length, ic: 'fa-boxes-stacked', t: 'blue', go: 'shipments', f: 'all' },
            { k: 'Active', v: active, ic: 'fa-bolt', t: 'orange', go: 'shipments', f: 'active' },
            { k: 'In transit', v: cnt(function (s) { return s.status === 'transit' || s.status === 'customs' || s.status === 'out'; }), ic: 'fa-truck-fast', t: 'violet', go: 'shipments', f: 'transit' },
            { k: 'Delivered', v: cnt(function (s) { return s.status === 'delivered'; }), ic: 'fa-circle-check', t: 'green', go: 'shipments', f: 'delivered' },
            { k: 'Pending', v: cnt(function (s) { return s.status === 'booked' || s.status === 'pickup' || s.status === 'exception'; }), ic: 'fa-hourglass-half', t: 'amber', go: 'shipments', f: 'pending' },
            can('billing.view') ? { k: 'Outstanding payment', v: money(outstanding()), ic: 'fa-wallet', t: outstanding() ? 'red' : 'green', go: 'billing', small: true }
                : { k: 'Open quotes', v: a.quotes.filter(function (q) { return q.status === 'open'; }).length, ic: 'fa-file-invoice-dollar', t: 'red', go: 'quotes' }
        ];
        var todo = [];
        sh.filter(function (s) { return s.status === 'exception'; }).forEach(function (s) { todo.push({ ic: 'fa-triangle-exclamation', t: 'bad', title: s.id + ' needs your attention', text: s.note || 'Open the shipment to see what is needed.', cta: 'View', attr: 'data-open-ship="' + esc(s.id) + '"' }); });
        if (can('billing.pay')) a.invoices.filter(function (i) { return i.status === 'unpaid'; }).slice(0, 2).forEach(function (i) { todo.push({ ic: 'fa-file-invoice', t: 'warn', title: 'Invoice ' + i.id + ' is unpaid', text: money(i.amount) + ' · due ' + i.due, cta: 'Pay now', attr: 'data-action="pay" data-id="' + esc(i.id) + '"' }); });
        a.quotes.filter(function (q) { return q.status === 'open'; }).slice(0, 1).forEach(function (q) { todo.push({ ic: 'fa-file-signature', t: 'info', title: 'Quote ' + q.id + ' is ready', text: q.from + ' → ' + q.to + ' · ' + priceTxt(q.price) + ' · valid until ' + q.valid, cta: 'Review', attr: 'data-nav="quotes"' }); });

        var quick = [
            { l: 'Create shipment', s: 'Book a pickup', ic: 'fa-circle-plus', t: 'orange', nav: 'create', p: 'ship.create' },
            { l: 'Track shipment', s: 'Live status', ic: 'fa-location-crosshairs', t: 'blue', nav: 'tracking', p: 'track' },
            { l: 'Get a quote', s: 'Estimate the cost', ic: 'fa-calculator', t: 'violet', link: ROOT + 'quote.html', p: 'quote' },
            { l: 'Add sender', s: 'Save pickup details', ic: 'fa-house-user', t: 'green', act: 'addContact', type: 'sender', p: 'contacts' },
            { l: 'Add receiver', s: 'Save delivery details', ic: 'fa-location-dot', t: 'green', act: 'addContact', type: 'receiver', p: 'contacts' },
            { l: 'Make payment', s: 'Pay open invoices', ic: 'fa-credit-card', t: 'amber', nav: 'billing', p: 'billing.pay' },
        ].filter(function (q) { return can(q.p); });

        var recent = sh.slice().sort(function (x, y) { return new Date(y.date) - new Date(x.date); }).slice(0, 4);

        return '<section class="welcome"><div><div class="eyebrow"><span class="pulse"></span>' + (isBiz() ? 'BUSINESS ACCOUNT · ' + esc(a.role).toUpperCase() : 'PERSONAL ACCOUNT') + '</div>' +
            '<h1>' + greet + ', ' + esc(first) + ' <span class="spark">✦</span></h1><p>Create your account once. Manage your shipments anytime.</p></div>' +
            (can('ship.create') ? '' : '') + '</section>' +

            '<section class="hero"><div class="hero-copy"><span class="hero-tag"><i class="fa-solid fa-earth-asia"></i> GLOBAL SHIPPING, MADE SIMPLE</span>' +
            '<h2>Your next shipment starts right here.</h2><p>Pick a saved sender and receiver, enter the weight, and book in under a minute.</p>' +
            '<div class="hero-actions">' + (can('ship.create') ? '<a class="btn btn-white" href="' + pageUrl('create') + '" data-nav="create">Book a shipment <i class="fa-solid fa-arrow-right"></i></a>' : '') +
            (can('track') ? '<a class="btn btn-outline-w" href="' + pageUrl('tracking') + '" data-nav="tracking"><i class="fa-solid fa-location-dot"></i> Track parcel</a>' : '') + '</div></div>' +
            '<div class="hero-art" aria-hidden="true"><canvas id="heroCanvas"></canvas></div></section>' +

            '<section class="stats">' + stats.map(function (s) {
                return '<button class="stat tone-' + s.t + '" data-action="statGo" data-go="' + s.go + '" data-f="' + (s.f || '') + '"><span class="stat-ico ' + s.t + '"><i class="fa-solid ' + s.ic + '"></i></span><span class="stat-k">' + esc(s.k) + '</span><strong class="' + (s.small ? 'sm' : '') + '">' + esc(s.v) + '</strong></button>';
            }).join('') + '</section>' +

            (todo.length ? '<section class="panel attention"><div class="panel-head"><div><h3>Needs your attention</h3><p>Things to review or complete.</p></div><span class="count-pill">' + todo.length + '</span></div>' +
                todo.map(function (t) { return '<div class="todo"><span class="todo-ico ' + t.t + '"><i class="fa-solid ' + t.ic + '"></i></span><div><b>' + esc(t.title) + '</b><p>' + esc(t.text) + '</p></div><button class="btn btn-soft btn-sm" ' + t.attr + '>' + esc(t.cta) + '</button></div>'; }).join('') + '</section>' : '') +

            '<div class="grid-2">' +
            '<section class="panel"><div class="panel-head"><div><h3>Recent shipments</h3><p>Stay up to date with your parcels.</p></div><button class="link-btn" data-nav="shipments">View all <i class="fa-solid fa-arrow-right"></i></button></div>' +
            (recent.length ? recent.map(shipRowCompact).join('') : emptyState('fa-box-open', 'No shipments yet', 'Create your first shipment to see it here.', can('ship.create') ? ctaBtn('Create shipment', 'data-nav="create"', 'fa-plus') : '')) + '</section>' +

            '<section class="panel"><div class="panel-head"><div><h3>Quick actions</h3><p>What would you like to do?</p></div></div><div class="quick">' +
            quick.map(function (q) {
                var inner = '<span class="q-ico ' + q.t + '"><i class="fa-solid ' + q.ic + '"></i></span><b>' + esc(q.l) + '</b><small>' + esc(q.s) + '</small>';
                if (q.link) return '<a class="q" href="' + q.link + '">' + inner + '</a>';
                if (q.nav) return '<button class="q" data-nav="' + q.nav + '">' + inner + '</button>';
                return '<button class="q" data-action="' + q.act + '" data-type="' + q.type + '">' + inner + '</button>';
            }).join('') + '</div></section></div>' +

            '<div class="grid-2">' + dashFamily() +
            '<section class="panel"><div class="panel-head"><div><h3>Latest activity</h3><p>Recent updates to your account.</p></div><button class="link-btn" data-nav="notifications">All <i class="fa-solid fa-arrow-right"></i></button></div>' +
            a.notifications.slice(0, 4).map(notifRow).join('') + '</section></div>';
    }
    function dashFamily() {
        var a = A();
        if (!can('members')) return '<section class="panel"><div class="panel-head"><div><h3>Your access</h3><p>Permissions in ' + esc(a.name) + '.</p></div></div><div class="perm-chips">' +
            ALL.filter(function (p) { return can(p); }).map(function (p) { return '<span class="chip ok"><i class="fa-solid fa-check"></i>' + esc(PERMS[p]) + '</span>'; }).join('') + '</div>' +
            '<div class="privacy-tip"><i class="fa-solid fa-lock"></i><span><b>Controlled by the account owner.</b> Billing, members and security stay private unless the owner grants access.</span></div></section>';
        return '<section class="panel"><div class="panel-head"><div><h3>' + (isBiz() ? 'Team & access' : 'Family & trusted access') + '</h3><p>People you have authorised to help.</p></div><button class="link-btn" data-nav="family">Manage <i class="fa-solid fa-arrow-right"></i></button></div>' +
            a.members.filter(function (m) { return m.role !== 'Owner'; }).slice(0, 3).map(function (m) {
                return '<div class="mini">' + avatarHtml(m.name) + '<div><b>' + esc(m.name) + '</b><small>' + esc(m.rel) + ' · ' + esc(m.role) + '</small></div>' + memberStatus(m.status) + '</div>';
            }).join('') + '<div class="privacy-tip"><i class="fa-solid fa-lock"></i><span><b>Your account stays yours.</b> Members only see what you authorise. They cannot change ownership or security.</span></div></section>';
    }
    function avTone(n) { return ['peach', 'lilac', 'mint', 'sky'][String(n).length % 4]; }

    /* ---------- Profile photos (assets/customer/) ---------- */
    var PHOTO_DIR = ROOT + 'assets/customer/';
    var PHOTO_POOL = ['01.jpg', '02.jpg', '06.jpg', '03.jpg', '04.jpg', '05.jpg', '07.jpg', '08.jpg'];
    var PHOTOS = {
        'rahim khan': '01.jpg',
        'sadia khan': '02.jpg',
        'nadia rahman': '06.jpg',
        'imran hossain': '03.jpg',
        'md rahman': '03.jpg',
        'arif khan': '04.jpg',
        'karim khan': '05.jpg',
        'asma khan': '07.jpg',
        'jannat akter': '08.jpg',
        'momina khan': '08.jpg'
    };
    var COMPANY = /\b(ltd|limited|inc|corp|co|company|apparel|garments|traders|enterprise)\b|&/i;

    function photoFor(name) {
        var n = String(name || '').trim().toLowerCase();
        if (!n) return '';
        var me = DB && DB.accounts && DB.accounts.personal && DB.accounts.personal.user;
        if (me && String(me.name).trim().toLowerCase() === n && me.photo !== undefined) return me.photo;
        if (PHOTOS[n]) return PHOTO_DIR + PHOTOS[n];
        if (COMPANY.test(n)) return '';
        var h = 0;
        for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
        return PHOTO_DIR + PHOTO_POOL[h % PHOTO_POOL.length];
    }
    function avatarHtml(name) {
        var src = photoFor(name);
        return '<span class="m-av ' + avTone(name) + '">' + esc(initials(name)) +
            (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()">' : '') + '</span>';
    }
    function memberStatus(s) { var m = { active: ['ok', 'Active'], invited: ['warn', 'Invited'], suspended: ['bad', 'Suspended'] }[s] || ['info', s]; return '<span class="badge ' + m[0] + '">' + m[1] + '</span>'; }
    function shipRowCompact(s) {
        var sv = SERVICES[s.service] || {};
        return '<button class="srow" data-open-ship="' + esc(s.id) + '"><span class="s-ico"><i class="fa-solid ' + (s.kind === 'Documents' ? 'fa-envelope' : s.kind === 'Commercial' ? 'fa-boxes-stacked' : 'fa-box') + '"></i></span>' +
            '<span class="s-main"><b>' + esc(s.id) + '</b><small>' + shipLabel(s) + '</small></span><span class="s-state">' + badge(s.status) + '<small>' + esc(s.eta) + '</small></span><i class="fa-solid fa-chevron-right chev"></i></button>';
    }
    function notifRow(n) {
        return '<button class="act ' + (n.unread ? 'unread' : '') + '" ' + (n.ship ? 'data-open-ship="' + esc(n.ship) + '"' : 'data-action="readNotif" data-id="' + esc(n.id) + '"') + '><span class="a-ico ' + n.tone + '"><i class="fa-solid ' + n.icon + '"></i></span><span><b>' + esc(n.title) + '</b><p>' + esc(n.text) + '</p><small>' + esc(n.time) + '</small></span>' + (n.unread ? '<i class="udot" aria-label="Unread"></i>' : '') + '</button>';
    }

    /* ---------- Shipments ---------- */
    function matchFilter(s) {
        var f = filterState.status, q = filterState.q.toLowerCase();
        var okS = f === 'all' || (f === 'active' && s.status !== 'delivered') || (f === 'transit' && (s.status === 'transit' || s.status === 'customs' || s.status === 'out')) || (f === 'delivered' && s.status === 'delivered') || (f === 'pending' && (s.status === 'booked' || s.status === 'pickup' || s.status === 'exception'));
        var rec = byId(A().receivers, s.receiver);
        var hay = (s.id + ' ' + s.from + ' ' + s.to + ' ' + s.desc + ' ' + (rec ? rec.name : '') + ' ' + (STATUS[s.status] || {}).label).toLowerCase();
        return okS && (!q || hay.indexOf(q) > -1);
    }
    function shipListHtml() {
        var list = A().shipments.filter(matchFilter);
        if (!list.length) return emptyState('fa-magnifying-glass', 'No shipments found', 'Try a different search or filter.', '<button class="btn btn-soft" data-action="clearFilters">Clear filters</button>');
        return '<div class="tbl-head"><span>Shipment</span><span>Route</span><span>Date</span><span>Service</span><span>Status</span><span></span></div>' + list.map(function (s) {
            var sv = SERVICES[s.service] || { name: '' }, rec = byId(A().receivers, s.receiver);
            return '<div class="trow" role="row"><button class="t-main" data-open-ship="' + esc(s.id) + '"><b>' + esc(s.id) + '</b><small>' + esc(s.kind) + ' · ' + esc(s.weight) + ' kg</small></button>' +
                '<div class="t-route" data-l="Route">' + shipLabel(s) + '<small>' + (rec ? 'To ' + esc(rec.name) : '') + '</small></div>' +
                '<div class="t-date" data-l="Ship date">' + esc(s.date) + '</div><div class="t-svc" data-l="Service">' + esc(sv.name) + '</div>' +
                '<div class="t-st" data-l="Status">' + badge(s.status) + '</div>' +
                '<div class="t-act"><button class="btn btn-soft btn-sm" data-action="trackShip" data-id="' + esc(s.id) + '"><i class="fa-solid fa-location-dot"></i> Track</button></div></div>';
        }).join('');
    }
    function vShipments() {
        if (!can('ship.view')) return locked('shipments');
        var sh = A().shipments, c = function (f) { var o = filterState.status; filterState.status = f; var n = sh.filter(matchFilter).length; filterState.status = o; return n; };
        var oldQ = filterState.q; filterState.q = ''; var counts = { all: c('all'), active: c('active'), transit: c('transit'), pending: c('pending'), delivered: c('delivered') }; filterState.q = oldQ;
        var chips = [['all', 'All'], ['active', 'Active'], ['transit', 'In transit'], ['pending', 'Pending'], ['delivered', 'Delivered']];
        return pageHead('SHIPMENT MANAGEMENT', 'My shipments', 'Every shipment in ' + A().name + ', in one place.', can('ship.create') ? '<a class="btn btn-primary" href="' + pageUrl('create') + '" data-nav="create"><i class="fa-solid fa-plus"></i> Create shipment</a>' : '') +
            '<div class="toolbar"><label class="search"><i class="fa-solid fa-magnifying-glass"></i><input id="shipSearch" type="search" placeholder="Search ID, city, receiver or item" value="' + esc(filterState.q) + '" aria-label="Search shipments"></label></div>' +
            '<div class="chips scroll-x" role="tablist" aria-label="Filter by status">' + chips.map(function (c2) { return '<button class="fchip' + (filterState.status === c2[0] ? ' on' : '') + '" data-action="filter" data-f="' + c2[0] + '">' + c2[1] + '<b>' + counts[c2[0]] + '</b></button>'; }).join('') + '</div>' +
            '<section class="panel flush" id="shipList">' + shipListHtml() + '</section>';
    }

    /* ---------- Shipment detail ---------- */
    function openShipment(id) {
        var s = findShip(id); if (!s) { toast('Shipment not found in this account.', 'bad'); return; }
        if (!can('ship.view')) { toast('Your role cannot view shipment details.', 'bad'); return; }
        var sv = SERVICES[s.service] || { name: '', eta: '' }, snd = byId(A().senders, s.sender), rcv = byId(A().receivers, s.receiver);
        var bad = s.status === 'exception';
        var docs = A().documents.filter(function (d) { return d.ship === s.id; });
        var body = '<div class="d-top"><div><span class="lbl">Shipment number</span><div class="d-id"><strong>' + esc(s.id) + '</strong><button class="copy" data-action="copy" data-text="' + esc(s.id) + '"><i class="fa-regular fa-copy"></i> Copy</button></div></div>' + badge(s.status) + '</div>' +
            (bad ? '<div class="alert bad"><i class="fa-solid fa-triangle-exclamation"></i><span>' + esc(s.note || 'This shipment needs your attention.') + '</span></div>' : '') +
            stepperHtml(s) +
            '<div class="facts"><div><small>Route</small><b>' + shipLabel(s) + '</b></div><div><small>Weight</small><b>' + esc(s.weight) + ' kg</b></div><div><small>Service</small><b>' + esc(sv.name) + '</b></div><div><small>Estimate</small><b>' + esc(s.eta) + '</b></div><div><small>Contents</small><b>' + esc(s.desc) + '</b></div><div><small>Created by</small><b>' + esc(s.by) + '</b></div></div>' +
            '<div class="parties"><div><span class="lbl">Sender</span><b>' + esc(snd ? snd.name : '—') + '</b><small>' + esc(snd ? snd.addr + ', ' + snd.city : '') + '</small></div><div><span class="lbl">Receiver</span><b>' + esc(rcv ? rcv.name : '—') + '</b><small>' + esc(rcv ? rcv.addr + ', ' + rcv.city + ', ' + rcv.country : '') + '</small></div></div>' +
            '<h3 class="sub-h">Tracking history</h3>' + tlHtml(s) +
            (can('docs.view') && docs.length ? '<h3 class="sub-h">Documents</h3>' + docs.map(function (d) { return '<div class="doc-line"><i class="fa-regular fa-file-pdf"></i><span>' + esc(d.name) + '</span><button class="btn btn-soft btn-sm" data-action="download" data-name="' + esc(d.name) + '">Download</button></div>'; }).join('') : '');
        openModal({
            title: 'Shipment details', sub: 'Private account tracking — richer than public tracking.', wide: true, body: body,
            footer: '<button class="btn btn-ghost" data-action="supportFor" data-id="' + esc(s.id) + '"><i class="fa-regular fa-comments"></i> Get help</button>' + (can('ship.create') ? '<button class="btn btn-primary" data-action="repeat" data-id="' + esc(s.id) + '"><i class="fa-solid fa-rotate-right"></i> Repeat shipment</button>' : '')
        });
    }

    /* ---------- Tracking ---------- */
    /* 4 sample chips: one shipment per status, so every chip shows a different progress */
    function sampleShips() {
        var list = A().shipments, seen = {}, out = [];
        list.forEach(function (s) { if (!seen[s.status]) { seen[s.status] = 1; out.push(s); } });
        list.forEach(function (s) { if (out.length < 4 && out.indexOf(s) < 0) out.push(s); });
        return out.slice(0, 4).sort(function (a, b) { return stepOf(a) - stepOf(b); });
    }
    function vTracking() {
        if (!can('track')) return locked('tracking');
        return pageHead('SHIPMENT VISIBILITY', 'Track your shipment', 'Account shipments show full details. For any other parcel use public tracking.') +
            '<section class="panel track-card"><span class="track-ico"><i class="fa-solid fa-location-crosshairs"></i></span><h2>Where is your parcel?</h2><p>Enter a JP Express shipment or AWB number.</p>' +
            '<form id="trackForm" class="track-form" novalidate><label class="track-field"><i class="fa-solid fa-barcode" aria-hidden="true"></i><input id="trackInput" placeholder="e.g. JPX-2048-6192" aria-label="Shipment or AWB number" autocomplete="off" autocapitalize="characters" spellcheck="false"></label><button class="btn btn-track" type="submit"><span>Track Shipment</span> <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button></form>' +
            '<div class="sample"><span class="sample-l">Your shipments:</span>' + sampleShips().map(function (s) {
                var st = stepOf(s), bad = s.status === 'exception';
                return '<button class="mini-chip' + (bad ? ' is-bad' : st === STEPS.length - 1 ? ' is-done' : '') + '" data-action="trackShip" data-id="' + esc(s.id) + '">' + esc(s.id) + '<em>' + (bad ? 'Action needed' : esc(STEPS[st])) + ' · ' + (st + 1) + '/' + STEPS.length + '</em></button>';
            }).join('') + '</div></section>' +
            '<div id="trackResult" aria-live="polite"></div>';
    }

    /* ---------- Track result: helpers (details, proof of delivery) ---------- */
    var STEP_NOTE = [
        'Your booking has been recorded by JP Express.',
        'Your shipment has been collected from the sender.',
        'Your shipment is moving through the international delivery network.',
        'Your shipment is going through customs processing.',
        'Your shipment is with the courier for final delivery.',
        'This shipment has been delivered to the recipient.'
    ];
    function evWhen(e) { return e ? String(e.t).replace(' · ', ', ') : ''; }
    function pickedEvent(s) {
        var l = s.events.filter(function (e) { return /picked up/i.test(e.title); });
        return l[l.length - 1];
    }
    function podOf(s) {
        if (s.status !== 'delivered' || !s.events.length) return null;
        var e = s.events[0], rc = byId(A().receivers, s.receiver);
        return {
            when: evWhen(e), loc: e.loc, by: rc ? rc.name : 'Recipient',
            doc: A().documents.filter(function (d) { return d.ship === s.id && d.type === 'POD'; })[0]
        };
    }
    function kvRow(l, v) { return v ? '<li><span>' + esc(l) + '</span><strong>' + esc(v) + '</strong></li>' : ''; }

    function trackResultHtml(s) {
        var sv = SERVICES[s.service] || { name: '' },
            sn = byId(A().senders, s.sender), rc = byId(A().receivers, s.receiver),
            bad = s.status === 'exception', done = s.status === 'delivered',
            top = s.events[0], pk = pickedEvent(s), pod = podOf(s),
            explain = bad ? (s.note || 'This shipment needs your attention.') : STEP_NOTE[stepOf(s)];

        /* summary: number, status, estimate, 6-step progress */
        var summary = '<article class="pt-card pt-summary' + (bad ? ' is-bad' : done ? ' is-done' : '') + '">' +
            '<div class="pt-top"><span class="lbl">Tracking number</span>' + badge(s.status) + '</div>' +
            '<div class="pt-idrow"><strong>' + esc(s.id) + '</strong>' +
            '<button type="button" class="copy" data-action="copy" data-text="' + esc(s.id) + '"><i class="fa-regular fa-copy"></i> Copy</button></div>' +
            '<p class="pt-explain">' + esc(explain) + '</p>' +
            '<div class="pt-facts"><div><span class="lbl">' + (done ? 'Delivered' : 'Estimated delivery') + '</span><strong>' + esc(s.eta) + '</strong>' + (done ? '' : '<small>Estimated, not guaranteed</small>') + '</div>' +
            '<div><span class="lbl">Last updated</span><strong>' + esc(top ? evWhen(top) : 'Not available') + '</strong></div></div>' +
            stepperHtml(s) + '</article>';

        /* latest update */
        var latest = top ? '<article class="pt-card pt-latest' + (bad ? ' is-bad' : done ? ' is-done' : '') + '"><span class="lbl">Latest update</span>' +
            '<h3>' + esc(top.title) + (top.loc ? ' · ' + esc(top.loc) : '') + '</h3>' +
            '<p class="pt-when"><i class="fa-regular fa-clock"></i> ' + esc(evWhen(top)) + '</p></article>' : '';

        /* action needed */
        var exc = bad ? '<div class="alert bad" role="alert"><i class="fa-solid fa-triangle-exclamation"></i><span><b>What to do:</b> ' + esc(s.note || 'Contact JP Express support.') +
            (can('support') ? '<br><button type="button" class="btn btn-primary btn-sm pt-exc-btn" data-action="supportFor" data-id="' + esc(s.id) + '"><i class="fa-regular fa-comments"></i> Contact support</button>' : '') + '</span></div>' : '';

        /* timeline */
        var tl = '<article class="pt-card"><h3 class="pt-h"><i class="fa-solid fa-clock-rotate-left"></i> Shipment timeline <span class="pt-count">' + s.events.length + '</span></h3>' + tlHtml(s) + '</article>';

        /* shipment details */
        var details = '<article class="pt-card"><h3 class="pt-h"><i class="fa-solid fa-box"></i> Shipment details</h3><ul class="pt-kv">' +
            kvRow('Service', sv.name) + kvRow('Shipment type', s.kind) + kvRow('Origin', s.from + (sn ? ', ' + sn.country : '')) +
            kvRow('Destination', s.to + (s.toCountry ? ', ' + s.toCountry : '')) + kvRow('Booked on', s.date) +
            kvRow('Picked up', pk ? evWhen(pk) : 'Pending') + kvRow('Weight', s.weight + ' kg') + kvRow('Contents', s.desc) +
            kvRow('Sender', sn ? sn.name : '') + kvRow('Receiver', rc ? rc.name : '') + kvRow('Created by', s.by) + '</ul></article>';

        /* proof of delivery (delivered shipments only) */
        var podCard = pod ? '<article class="pt-card pt-pod"><h3 class="pt-h"><i class="fa-solid fa-circle-check"></i> Proof of delivery</h3><ul class="pt-kv">' +
            kvRow('Delivered', pod.when) + kvRow('Location', pod.loc) + kvRow('Received by', pod.by) + '</ul>' +
            (pod.doc && can('docs.view') ? '<button type="button" class="btn btn-soft pt-pod-btn" data-action="download" data-name="' + esc(pod.doc.name) + '"><i class="fa-solid fa-download"></i> Download proof of delivery</button>' : '') + '</article>' : '';

        /* help + actions */
        var help = '<article class="pt-card pt-help"><h3 class="pt-h"><i class="fa-solid fa-headset"></i> Need help?</h3><p>Share this tracking number with our team and we will check for you.</p>' +
            '<div class="pt-actions">' + (can('support') ? '<button type="button" class="btn btn-soft" data-action="supportFor" data-id="' + esc(s.id) + '"><i class="fa-regular fa-comments"></i> Get help</button>' : '') +
            '<button type="button" class="btn btn-ghost" data-open-ship="' + esc(s.id) + '">Full details</button>' +
            (can('ship.create') ? '<button type="button" class="btn btn-ghost" data-action="repeat" data-id="' + esc(s.id) + '"><i class="fa-solid fa-rotate-right"></i> Repeat</button>' : '') + '</div></article>';

        return '<div class="pt-grid"><div class="pt-main">' + summary + latest + exc + tl + '</div><aside class="pt-side">' + details + podCard + help + '</aside></div>';
    }

    function showTrack(id) {
        id = String(id || '').trim(); var out = $('#trackResult'); if (!out) return;
        if (!id) { out.innerHTML = '<div class="alert warn"><i class="fa-solid fa-circle-info"></i><span>Enter a shipment number to track.</span></div>'; return; }
        var s = findShip(id);
        if (!s) { out.innerHTML = '<section class="panel"><div class="alert warn"><i class="fa-solid fa-circle-info"></i><span><b>' + esc(id.toUpperCase()) + '</b> is not in ' + esc(A().name) + '. Check the number, or use <a href="' + ROOT + 'track-shipment.html">public tracking</a> for any JP Express parcel.</span></div></section>'; return; }
        out.innerHTML = trackResultHtml(s);
        out.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }

    /* ---------- Create shipment wizard ---------- */
    function defContact(list) { var d = list.filter(function (c) { return c.def; })[0] || list[0]; return d ? d.id : ''; }
    function newWiz(base) {
        var a = A();
        var w = Object.assign({ step: 1, sender: defContact(a.senders), receiver: defContact(a.receivers), type: 'Parcel', kind: 'Personal parcel', weight: '', unit: 'kg', dUnit: 'cm', l: '', w: '', h: '', pcs: 1, desc: '', qty: '', value: '', insure: false, fragile: false, pickup: false, pdate: todayISO(), ptime: 'anytime', courier: 'all', service: 'express', updates: false, agree: false }, base || {});
        if (base && base.type && !base.kind) w.kind = '';
        return w;
    }

    /* ---------- Booking-form parity helpers ---------- */
    function todayISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function r1(n) { return Math.round(n * 10) / 10; }
    function svcFor(kind) {
        var base = MODES[KIND_MODE[kind] || 'Parcel'].services;
        return KIND_MODE[kind] === 'Parcel' ? base.concat(['air', 'sea']) : base;
    }
    function modeOf(kind, service) {
        var b = KIND_MODE[kind] || 'Parcel';
        return MODES[b].services.indexOf(service) > -1 ? b : 'Commercial';
    }
    function syncMode() {
        if (!KIND_MODE[wiz.kind]) wiz.kind = wiz.type === 'Documents' ? 'Documents' : (wiz.type === 'Commercial' || wiz.type === 'Freight') ? 'Commercial cargo' : 'Personal parcel';
        var list = svcFor(wiz.kind);
        if (list.indexOf(wiz.service) < 0) wiz.service = list[0];
        wiz.type = modeOf(wiz.kind, wiz.service);
    }
    function fixKind() { syncMode(); }
    function flagImg(name) {
        var c = (typeof JP_PRICING_FLAGS !== 'undefined') && JP_PRICING_FLAGS[name];
        return c ? '<img src="https://flagcdn.com/w40/' + c + '.png" alt="" width="34" height="34" loading="lazy">' : '<i class="fa-solid fa-earth-asia" aria-hidden="true"></i>';
    }
    function countryStat(name) {
        var list = (typeof JP_DELIVERY_HISTORY !== 'undefined' && JP_DELIVERY_HISTORY.countries) || [];
        var k = String(name || '').toLowerCase().trim();
        if (k === 'uae') k = 'united arab emirates';
        for (var i = 0; i < list.length; i++) { if (list[i].n.toLowerCase() === k) return list[i]; }
        return null;
    }
    function routeCard(sn, rc, cls) {
        return '<div class="wz-rt' + (cls ? ' ' + cls : '') + '">' +
            '<div class="wz-rt-pt"><span class="wz-flag">' + flagImg(sn.country) + '</span><span><small>From</small><b>' + esc(sn.city) + ', ' + esc(sn.country) + '</b></span></div>' +
            '<span class="wz-rt-arrow" aria-hidden="true"><i class="fa-solid fa-plane"></i></span>' +
            '<div class="wz-rt-pt to"><span class="wz-flag">' + flagImg(rc.country) + '</span><span><small>To</small><b>' + esc(rc.city) + ', ' + esc(rc.country) + '</b></span></div></div>';
    }
    function routeBoxHtml() {
        var a = A(), sn = byId(a.senders, wiz.sender), rc = byId(a.receivers, wiz.receiver);
        if (!sn || !rc) return '';
        var st = countryStat(rc.country), out = routeCard(sn, rc);
        if (st) out += '<div class="wz-stats"><div class="wz-stat"><strong>' + st.processing + '</strong><span>parcels processing to ' + esc(rc.country) + '</span></div>' +
            '<div class="wz-stat"><strong>' + st.count + '+</strong><span>parcels delivered</span></div></div>' +
            '<p class="note"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> Your booking joins an active route. We process and deliver parcels to this country every week.</p>';
        if (sn.country !== 'Bangladesh') out += '<p class="note"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> Pickup outside Bangladesh is confirmed by our team after you book.</p>';
        return out;
    }
    function curSizes() { return SIZE_SETS[wiz.kind] || SIZE_SETS._default; }
    function sizeHit() {
        var du = D_UNIT[wiz.dUnit] || 1, v = ['l', 'w', 'h'].map(function (k) { return parseFloat(wiz[k]) || 0; }), hit = -1;
        if (v[0] > 0 && v[1] > 0 && v[2] > 0) curSizes().forEach(function (s, i) { if (hit < 0 && s.d.every(function (n, k) { return Math.abs(n - v[k] * du) < 0.1; })) hit = i; });
        return hit;
    }
    function sizesBoxHtml() {
        var du = D_UNIT[wiz.dUnit] || 1, hit = sizeHit();
        return '<div class="wz-sizes-head"><b>Not sure about the sizes?</b><span class="wz-tag">For ' + esc(wiz.kind) + '</span></div><div class="wz-size-grid" role="group" aria-label="Quick sizes">' +
            curSizes().map(function (s, i) {
                return '<button type="button" class="wz-size' + (i === hit ? ' is-sel' : '') + '" data-action="pickSize" data-i="' + i + '" aria-pressed="' + (i === hit) + '">' +
                    '<span class="wz-size-ico"><i class="fa-solid ' + s.i + '" aria-hidden="true"></i></span>' +
                    '<span class="wz-size-txt"><b>' + esc(s.n) + '</b><small>' + s.d.map(function (n) { return r1(n / du); }).join(' × ') + ' ' + wiz.dUnit + '</small></span></button>';
            }).join('') + '</div>';
    }
    function wizSizesSync() {
        var g = $('#wzSizes'); if (!g) return;
        var hit = sizeHit();
        $$('.wz-size', g).forEach(function (b, i) { b.classList.toggle('is-sel', i === hit); b.setAttribute('aria-pressed', i === hit ? 'true' : 'false'); });
        ['l', 'w', 'h'].forEach(function (k) { var i = $('#f_' + k), f = i && i.closest('.fld'); if (f) f.classList.toggle('is-ok', parseFloat(i.value) > 0); });
    }

    /* ---------- Calculator engine (mirrors quote page) ---------- */
    function r2(n) { return Math.round(n * 100) / 100; }
    function kgTxt(n) { return r2(n).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' kg'; }
    function priceTxt(p) { return p ? money(p) : 'Quote pending'; }
    function canonDest(s) {
        var k = String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
        return PRC.aliases[k] || k;
    }
    function restrictedHit(text) {
        var t = String(text || '');
        for (var i = 0; i < PRC.restricted.length; i++) {
            var w = PRC.restricted[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (new RegExp('\\b' + w + '(s|es)?\\b', 'i').test(t)) return PRC.restricted[i];
        }
        return '';
    }
    function fixService() { syncMode(); }
    function calcW(w, courier) {
        var m = MODES[w.type] || MODES.Parcel, wu = W_UNIT[w.unit] || 1, du = D_UNIT[w.dUnit] || 1;
        var actual = (parseFloat(w.weight) || 0) * wu;
        var L = (parseFloat(w.l) || 0) * du, W = (parseFloat(w.w) || 0) * du, H = (parseFloat(w.h) || 0) * du;
        var pcs = Math.max(parseInt(w.pcs, 10) || 1, 1);
        var has = m.dims && L > 0 && W > 0 && H > 0;
        var cm3 = has ? L * W * H * pcs : 0;
        var div = (PRC.courierDivisors && PRC.courierDivisors[courier]) || PRC.divisors[w.service] || 0;
        var vol = has && div ? cm3 / div : 0;
        var cw = Math.max(actual, vol);
        if (PRC.roundStep > 0) cw = Math.ceil(cw / PRC.roundStep - 1e-9) * PRC.roundStep;
        return { actual: actual, vol: vol, cw: cw, has: has, cbm: cm3 / 1000000, div: div, pcs: pcs, maxSide: Math.max(L, W, H) };
    }
    function rateTotal(rate, cw) {
        var sub = (rate.base || 0) + (rate.perKg || 0) * cw;
        if (rate.minCharge && sub < rate.minCharge) sub = rate.minCharge;
        return { total: sub + sub * ((rate.fuelPct || 0) / 100) };
    }
    function calcQuote(w) {
        var m = MODES[w.type] || MODES.Parcel, a = A(), snd = byId(a.senders, w.sender), rcv = byId(a.receivers, w.receiver);
        var c = calcW(w, w.courier), reasons = [], hit = restrictedHit(w.desc);
        var from = snd ? snd.country : '', to = rcv ? rcv.country : '', dest = canonDest(to);
        var known = PRC.destinations.some(function (d) { return d.toLowerCase() === dest; });
        var courierSvc = ['express', 'economy', 'door'].indexOf(w.service) > -1;

        if (from !== 'Bangladesh') reasons.push('Shipments from outside Bangladesh are priced by quote.');
        if (hit) reasons.push('This shipment may require additional review. Please contact JP Express before booking.');
        if (!known) reasons.push('We could not match “' + to + '” to a destination in our list. We may still be able to ship there, so we will confirm in your quote.');
        if (m.quote) reasons.push('Commercial and freight shipments are priced by quote.');
        if (w.service === 'sea') reasons.push('Sea freight is priced by volume and route, so a quote is needed.');
        if (courierSvc && c.cw > PRC.maxCourierKg) reasons.push('Courier shipments over ' + PRC.maxCourierKg + ' kg need a manual review.');
        if (c.has && c.maxSide > PRC.maxSideCm) reasons.push('Large dimensions need a manual review.');

        var options = [];
        if (!reasons.length && PRC.rates && PRC.rates[w.service]) {
            var keys = w.courier && w.courier !== 'all' ? [w.courier] : Object.keys(COURIERS).filter(function (k) { return k !== 'all'; });
            keys.forEach(function (k) {
                var rate = PRC.rates[w.service][k] && PRC.rates[w.service][k][dest];
                if (!rate) return;
                var cw = calcW(w, k).cw, o = rateTotal(rate, cw);
                o.courier = k; o.cw = cw; o.transit = rate.transit || '';
                options.push(o);
            });
            options.sort(function (x, y) { return x.total - y.total; });
        }
        if (!reasons.length && !options.length) reasons.push('We need to review your shipment details to provide an accurate quote.');
        return { m: m, c: c, snd: snd, rcv: rcv, reasons: reasons, hit: hit, options: options, best: options[0] || null };
    }

    /* live weight line (step 2) */
    function wizLiveHtml() {
        if (!(parseFloat(wiz.weight) > 0)) return '';
        var c = calcW(wiz, wiz.courier), t;
        if (c.has && wiz.service === 'sea') t = 'Volume so far: <b>' + r2(c.cbm) + ' CBM</b>';
        else if (c.has) t = 'Chargeable weight so far: <b>' + kgTxt(c.cw) + '</b> (' + (c.vol > c.actual ? 'volumetric' : 'actual') + ' weight is higher)';
        else t = 'Actual weight: <b>' + kgTxt(c.actual) + '</b>' + ((MODES[wiz.type] || MODES.Parcel).dims ? '. Add size to check volumetric weight.' : '');
        return '<i class="fa-solid fa-scale-balanced" aria-hidden="true"></i><span>' + t + '</span>';
    }
    function wizLive() {
        var el = $('#wzLive'); if (!el) return;
        readWiz();
        var h = wizLiveHtml(); el.innerHTML = h; el.hidden = !h;
        wizSizesSync();
    }

    /* result box (step 3) */
    function svcInfoHtml() {
        var res = calcQuote(wiz), c = res.c, best = res.best, sea = wiz.service === 'sea', cw = best ? best.cw : c.cw;
        var route = res.snd && res.rcv ? '<p class="wz-route"><i class="fa-solid fa-route" aria-hidden="true"></i> ' + esc(res.snd.city) + ', ' + esc(res.snd.country) + ' <i class="fa-solid fa-arrow-right-long" aria-hidden="true"></i> ' + esc(res.rcv.city) + ', ' + esc(res.rcv.country) + '</p>' : '';
        return route +
            (res.hit ? '<div class="alert warn" role="alert"><i class="fa-solid fa-triangle-exclamation"></i><span>“' + esc(res.hit) + '” may need extra checks. Please contact JP Express before booking.</span></div>' : '') +
            '<div class="chg"><div><small>Actual</small><b>' + kgTxt(c.actual) + '</b></div>' +
            '<div><small>' + (sea ? 'Volume' : 'Volumetric') + '</small><b>' + (c.has ? (sea ? r2(c.cbm) + ' CBM' : kgTxt(c.vol)) : '—') + '</b></div>' +
            '<div class="hl"><small>' + (sea ? 'Billing' : 'Chargeable') + '</small><b>' + (sea ? 'By volume' : kgTxt(cw)) + '</b></div></div>' +
            (best
                ? '<div class="wz-res"><span class="wz-badge">Estimated</span><strong>' + money(best.total) + '</strong><small>Estimated shipping cost, not a final invoice. Duties and taxes are separate.</small></div>'
                : '<div class="wz-res quote"><span class="wz-badge">Quote required</span><strong>We will confirm your price</strong><small>' + esc(res.reasons[0]) + '</small></div>') +
            (c.has && !sea ? '<p class="note"><i class="fa-solid fa-circle-info"></i> Billed on the higher of actual and volumetric weight (L × W × H ÷ ' + c.div.toLocaleString('en-US') + ').</p>' : '');
    }
    function wizInfo() {
        var b = $('#wzSvcInfo'); if (b) b.innerHTML = svcInfoHtml();
        var cw = $('#wzCourier'); if (cw) cw.hidden = wiz.service === 'sea';
        var hs = $('#wzSvcHint span'); if (hs) hs.textContent = SVC_HINTS[wiz.service] || '';
    }
    var WSTEPS = ['Contacts', 'Package', 'Service', 'Review'];
    function stepsBar() {
        return '<ol class="wsteps" aria-label="Create shipment steps">' + WSTEPS.map(function (l, i) { var n = i + 1; return '<li class="' + (n < wiz.step ? 'done' : n === wiz.step ? 'cur' : '') + '"><span>' + (n < wiz.step ? '<i class="fa-solid fa-check"></i>' : n) + '</span><b>' + l + '</b></li>'; }).join('') + '</ol>';
    }
    function contactCards(list, kind, sel) {
        if (!list.length) return '<div class="alert warn"><i class="fa-solid fa-circle-info"></i><span>No saved ' + kind + 's yet. Add one to continue.</span></div>';
        return '<div class="pick contacts">' + list.map(function (c) {
            return '<label class="pickc contact">' +
                '<input type="radio" name="' + kind + '" value="' + esc(c.id) + '"' + (sel === c.id ? ' checked' : '') + '>' +
                avatarHtml(c.name) +
                '<span class="ct-txt"><b>' + esc(c.label) + (c.def ? ' <em>Default</em>' : '') + '</b>' +
                '<small>' + esc(c.name) + '</small>' +
                '<small class="ct-loc"><i class="fa-solid fa-location-dot"></i>' + esc(c.city) + ', ' + esc(c.country) + '</small></span>' +
                '<i class="fa-solid fa-circle-check"></i></label>';
        }).join('') + '</div>';
    }
    function vCreate() {
        if (!can('ship.create')) return locked('create');
        if (!wiz) wiz = loadWiz() || newWiz();
        var a = A(), body = '';
        if (wiz.step === 1) {
            body = '<h3 class="sub-h first">Who is sending?</h3>' + contactCards(a.senders, 'sender', wiz.sender) +
                (can('contacts') ? '<button class="link-btn add" data-action="addContact" data-type="sender" data-wiz="1"><i class="fa-solid fa-plus"></i> Add new sender</button>' : '') +
                '<h3 class="sub-h">Who is receiving?</h3>' + contactCards(a.receivers, 'receiver', wiz.receiver) +
                (can('contacts') ? '<button class="link-btn add" data-action="addContact" data-type="receiver" data-wiz="1"><i class="fa-solid fa-plus"></i> Add new receiver</button>' : '') +
                '<div id="wzRoute">' + routeBoxHtml() + '</div>';
        } else if (wiz.step === 2) {
            fixKind();
            var m = MODES[wiz.type] || MODES.Parcel, live = wizLiveHtml();
            var dim = function (label, k) {
                return '<div class="fld' + (parseFloat(wiz[k]) > 0 ? ' is-ok' : '') + '" data-f="' + k + '"><label for="f_' + k + '">' + label + '</label><input id="f_' + k + '" name="' + k + '" type="number" inputmode="decimal" step="any" min="0" placeholder="' + k.toUpperCase() + '" value="' + esc(wiz[k]) + '"><small class="err" role="alert"></small></div>';
            };
            var opts = function (list, cur) {
                return list.map(function (u) { return '<option value="' + u + '"' + (cur === u ? ' selected' : '') + '>' + (u === 'in' ? 'inch' : u) + '</option>'; }).join('');
            };
            body = '<h3 class="sub-h first">What are you shipping?</h3>' +
                '<div class="wz-pair">' +
                field('Shipping service', 'service', { type: 'select', options: svcFor(wiz.kind).map(function (k) { return { v: k, l: SERVICES[k].name }; }), value: wiz.service, req: 1 }) +
                field('Shipment type', 'kind', { type: 'select', options: KIND_LIST, value: wiz.kind, req: 1 }) +
                '</div>' +
                '<p class="wz-svc-hint" id="wzSvcHint"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>' + esc(SVC_HINTS[wiz.service] || '') + '</span></p>' +

                '<h3 class="sub-h">How heavy' + (m.dims ? ' and how big' : '') + '?</h3>' +
                '<div class="wz-wpv">' +
                '<div class="fld" data-f="weight"><label for="f_weight">Total weight <i class="req">*</i></label><div class="wz-ig"><input id="f_weight" name="weight" type="number" inputmode="decimal" step="any" min="0" placeholder="e.g. 2.5" value="' + esc(wiz.weight) + '"><select id="f_unit" name="unit" aria-label="Weight unit">' + opts(['kg', 'g', 'lb'], wiz.unit) + '</select></div><small class="err" role="alert"></small></div>' +
                '<div class="fld" data-f="pcs"><label for="f_pcs">Pieces</label><div class="wz-num"><button type="button" class="wz-num-btn" data-action="pcs" data-step="-1" aria-label="Decrease pieces"><i class="fa-solid fa-minus"></i></button><input id="f_pcs" name="pcs" type="number" inputmode="numeric" min="1" max="999" value="' + esc(wiz.pcs) + '"><button type="button" class="wz-num-btn" data-action="pcs" data-step="1" aria-label="Increase pieces"><i class="fa-solid fa-plus"></i></button></div><small class="err" role="alert"></small></div>' +
                field('Declared value (৳)', 'value', { value: wiz.value, type: 'number', inputmode: 'decimal', min: 0, ph: 'Optional' }) +
                '</div>' +

                (m.dims ? '<div class="wz-dims"><div class="wz-dims-head"><b>Size per piece <small>(optional)</small></b><select id="f_dUnit" name="dUnit" class="wz-mini" aria-label="Size unit">' + opts(['cm', 'in'], wiz.dUnit) + '</select></div>' +
                    '<div class="wz-dim-row">' + dim('Length', 'l') + dim('Width', 'w') + dim('Height', 'h') + '</div>' +
                    '<div class="wz-sizes" id="wzSizes">' + sizesBoxHtml() + '</div>' +
                    '<p class="note"><i class="fa-solid fa-circle-info"></i> Bulky parcels are priced on the space they take. Size is optional, but needed to check volumetric weight (sea freight needs it).</p></div>' : '') +

                '<div class="wz-live" id="wzLive" aria-live="polite"' + (live ? '' : ' hidden') + '>' + live + '</div>' +

                '<div class="form-grid wz-gap">' + field('What is inside?', 'desc', { value: wiz.desc, ph: 'e.g. clothes and gifts', max: 120, span: 1, req: 1 }) + '</div>' +

                '<div class="wz-extras">' +
                '<label class="check"><input type="checkbox" name="insure"' + (wiz.insure ? ' checked' : '') + '><span>Add cargo insurance (extra protection)</span></label>' +
                '<label class="check"><input type="checkbox" name="fragile"' + (wiz.fragile ? ' checked' : '') + '><span>Fragile item — handle with care</span></label></div>' +

                '<details class="wz-more"' + (wiz.qty || wiz.pickup ? ' open' : '') + '><summary><i class="fa-solid fa-circle-plus" aria-hidden="true"></i> Add item details <small>(optional, improves accuracy)</small></summary><div class="wz-more-body form-grid">' +
                field('Quantity', 'qty', { value: wiz.qty, type: 'number', inputmode: 'numeric', min: 1, ph: 'e.g. 20', span: 1 }) +
                '<label class="check wz-span"><input type="checkbox" name="pickup" id="f_pickup"' + (wiz.pickup ? ' checked' : '') + '><span>I need pickup from the sender address</span></label>' +
                '<div class="wz-when" id="wzWhen"' + (wiz.pickup ? '' : ' hidden') + '>' +
                field('Pickup date', 'pdate', { type: 'date', value: wiz.pdate, min: todayISO() }) +
                field('Pickup time', 'ptime', { type: 'select', options: PTIMES, value: wiz.ptime }) + '</div></div></details>';

        } else if (wiz.step === 3) {
            fixService();
            var svcs = svcFor(wiz.kind);
            body = '<div id="wzSvcInfo">' + svcInfoHtml() + '</div><h3 class="sub-h">Choose a service</h3>' +
                '<div class="pick svc" role="radiogroup" aria-label="Service" data-n="' + svcs.length + '">' + svcs.map(function (k) {
                    var s = SERVICES[k], q = calcQuote(Object.assign({}, wiz, { service: k, courier: 'all', type: modeOf(wiz.kind, k) })), sea = k === 'sea';
                    return '<label class="pickc"><input type="radio" name="service" value="' + k + '"' + (wiz.service === k ? ' checked' : '') + '><span><b><i class="fa-solid ' + s.icon + '"></i> ' + esc(s.name) + '</b><small>' + esc(s.note) + '</small><small>' +
                        (sea ? (q.c.has ? r2(q.c.cbm) + ' CBM' : 'Size needed') : kgTxt(q.c.cw) + ' chargeable') + ' · ' + esc(s.eta) + '</small></span>' +
                        '<strong class="price">' + (q.best ? money(q.best.total) : 'Quote') + '</strong><i class="fa-solid fa-circle-check"></i></label>';
                }).join('') + '</div>' +
                '<p class="wz-svc-hint" id="wzSvcHint"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>' + esc(SVC_HINTS[wiz.service] || '') + '</span></p>' +
                '<div class="wz-courier" id="wzCourier"' + (wiz.service === 'sea' ? ' hidden' : '') + '><span class="wz-lbl"><i class="fa-solid fa-truck-fast" aria-hidden="true"></i> Preferred courier <small>(optional)</small></span>' +
                '<div class="wz-cour-grid" role="radiogroup" aria-label="Preferred courier">' +
                Object.keys(COURIERS).map(function (k) {
                    var all = k === 'all';
                    return '<label class="wz-cour"><input type="radio" name="courier" value="' + k + '"' + ((wiz.courier || 'all') === k ? ' checked' : '') + '><span><em>' + (all ? '<i class="fa-solid fa-layer-group" aria-hidden="true"></i>' : CBADGE[k]) + '</em><span class="wz-ct"><b>' + esc(COURIERS[k]) + '</b>' + (all ? '<small>Best available rate</small>' : '') + '</span></span></label>';
                }).join('') + '</div>' +
                '<p class="note"><i class="fa-solid fa-circle-info"></i> Final courier is confirmed by our team based on destination and availability.</p></div>' +
                '<p class="note"><i class="fa-solid fa-circle-info"></i> Estimate from the details you entered. Duties, taxes and surcharges at the destination are usually separate. Your confirmed quote is the final price.</p>';

        } else {
            var sn = byId(a.senders, wiz.sender), rc = byId(a.receivers, wiz.receiver), sv = SERVICES[wiz.service];
            var res = calcQuote(wiz), sea = wiz.service === 'sea', cw = res.best ? res.best.cw : res.c.cw;
            var pt = PTIMES.filter(function (p) { return p.v === wiz.ptime; })[0];
            var det = [];
            if (res.c.has) det.push('Size per piece: ' + [wiz.l, wiz.w, wiz.h].join(' × ') + ' ' + wiz.dUnit);
            if (parseFloat(wiz.value) > 0) det.push('Declared value: ' + money(wiz.value));
            if (wiz.insure) det.push('Cargo insurance added');
            if (wiz.fragile) det.push('Fragile — handle with care');
            if (wiz.pickup) det.push('Pickup: ' + (wiz.pdate || '—') + ' · ' + (pt ? pt.l : 'Any time'));
            var rvc = function (lbl, st, inner) {
                return '<div class="rv"><div class="wz-rvh"><span class="lbl">' + lbl + '</span><button type="button" class="wz-edit" data-action="wizGoto" data-step="' + st + '" aria-label="Edit ' + lbl + '"><i class="fa-solid fa-pen" aria-hidden="true"></i> Edit</button></div>' + inner + '</div>';
            };
            var chips = '<span class="wz-chip"><i class="fa-solid fa-bolt" aria-hidden="true"></i>' + esc(sv.name) + '</span>' +
                (!sea && wiz.courier && wiz.courier !== 'all' ? '<span class="wz-chip"><i class="fa-solid fa-truck-fast" aria-hidden="true"></i>' + esc(COURIERS[wiz.courier]) + '</span>' : '') +
                '<span class="wz-chip"><i class="fa-solid fa-weight-hanging" aria-hidden="true"></i>' + kgTxt(res.c.actual) + '</span>' +
                '<span class="wz-chip"><i class="fa-solid fa-cubes" aria-hidden="true"></i>' + res.c.pcs + (res.c.pcs === 1 ? ' piece' : ' pieces') + '</span>';
            body = (res.hit ? '<div class="alert warn" role="alert"><i class="fa-solid fa-triangle-exclamation"></i><span>“' + esc(res.hit) + '” may need extra checks. Please contact JP Express before booking.</span></div>' : '') +
                routeCard(sn, rc, 'dark') + '<div class="wz-chips">' + chips + '</div>' +
                '<div class="review">' +
                rvc('Sender', 1, '<b>' + esc(sn.name) + '</b><small>' + esc(sn.addr) + ', ' + esc(sn.city) + '</small>') +
                rvc('Receiver', 1, '<b>' + esc(rc.name) + '</b><small>' + esc(rc.addr) + ', ' + esc(rc.city) + ', ' + esc(rc.country) + '</small>') +
                rvc('Package', 2, '<b>' + esc(wiz.kind || wiz.type) + ' · ' + (sea ? (res.c.has ? r2(res.c.cbm) + ' CBM' : 'By volume') : kgTxt(cw) + ' chargeable') + '</b><small>' + esc(wiz.desc) + (res.c.has && res.c.pcs > 1 ? ' · ' + res.c.pcs + ' pieces' : '') + (wiz.qty ? ' · Qty ' + esc(wiz.qty) : '') + '</small>') +
                (det.length ? rvc('Extras & pickup', 2, det.map(function (d, i) { return i ? '<small>' + esc(d) + '</small>' : '<b>' + esc(d) + '</b>'; }).join('')) : '') +
                rvc('Service', 3, '<b>' + esc(sv.name) + (!sea && wiz.courier && wiz.courier !== 'all' ? ' · ' + esc(COURIERS[wiz.courier]) : '') + '</b><small>' + esc(sv.eta) + (wiz.pickup ? ' · Pickup requested' : '') + '</small>') +
                '</div>' +
                (res.best
                    ? '<div class="total"><span>Estimated shipping cost</span><strong>' + money(res.best.total) + '</strong></div>'
                    : '<div class="total wz-pending"><span>Price</span><strong>Quote required</strong></div><p class="note"><i class="fa-solid fa-circle-info"></i> ' + esc(res.reasons[0]) + ' We confirm the exact price before pickup.</p>') +
                '<label class="check"><input type="checkbox" id="wAgree"' + (wiz.agree ? ' checked' : '') + '><span>I confirm these details are correct and the shipment has no restricted or prohibited items. <a href="' + ROOT + 'shipping-guides.html" target="_blank" rel="noopener">See restricted items</a></span></label><small class="err block" id="agreeErr" role="alert"></small>' +
                '<label class="check"><input type="checkbox" id="wUpdates"' + (wiz.updates ? ' checked' : '') + '><span>Send me shipping updates and offers</span></label>';
        }
        var last = wiz.step === 4;
        return pageHead('NEW SHIPMENT', 'Create a shipment', 'Account: ' + A().name) + '<section class="panel wiz">' + stepsBar() + '<form id="wizForm" novalidate>' + body + '</form>' +
            '<div class="wiz-actions">' + (wiz.step > 1 ? '<button class="btn btn-ghost" data-action="wizBack"><i class="fa-solid fa-arrow-left"></i> Back</button>' : '<button class="btn btn-ghost" data-action="wizCancel">Cancel</button>') +
            (last ? (can('quote') ? '<button class="btn btn-soft" data-action="wizQuote">Save as quote</button>' : '') + '<button class="btn btn-primary" data-action="wizConfirm"><i class="fa-solid fa-check"></i> Confirm booking</button>' : '<button class="btn btn-primary" data-action="wizNext">Continue <i class="fa-solid fa-arrow-right"></i></button>') + '</div></section>';
    }
    function readWiz() {
        var f = $('#wizForm'); if (!f) return;
        if (wiz.step === 1) { var s = $('input[name=sender]:checked', f), r = $('input[name=receiver]:checked', f); if (s) wiz.sender = s.value; if (r) wiz.receiver = r.value; }
        if (wiz.step === 2) {
            var d = formData(f);
            ['kind', 'service', 'weight', 'unit', 'dUnit', 'l', 'w', 'h', 'pcs', 'desc', 'qty', 'value', 'insure', 'fragile', 'pickup', 'pdate', 'ptime'].forEach(function (k) { if (d[k] != null) wiz[k] = d[k]; });
            syncMode();
        }
        if (wiz.step === 3) {
            var sv = $('input[name=service]:checked', f); if (sv) wiz.service = sv.value;
            var co = $('[name=courier]:checked', f); if (co) wiz.courier = co.value;
            syncMode();
        }
        saveWiz();
    }
    function wizValidate() {
        var f = $('#wizForm'); readWiz();
        if (wiz.step === 1) { if (!wiz.sender || !wiz.receiver) { toast('Choose a sender and a receiver to continue.', 'bad'); return false; } }
        if (wiz.step === 2) {
            var m = MODES[wiz.type] || MODES.Parcel, bad = false, w = parseFloat(wiz.weight), kg = w * (W_UNIT[wiz.unit] || 1);
            var wm = !(w > 0) ? 'Enter the shipment weight, for example 2.5 kg.' : kg < 0.01 ? 'That weight is too small. Enter at least 10 g.' : '';
            setErr(f, 'weight', wm); if (wm) bad = true;
            if (m.dims) {
                var filled = ['l', 'w', 'h'].filter(function (k) { return parseFloat(wiz[k]) > 0; }).length;
                ['l', 'w', 'h'].forEach(function (k) {
                    var e = filled > 0 && filled < 3 && !(parseFloat(wiz[k]) > 0) ? 'Required' : '';
                    setErr(f, k, e); if (e) bad = true;
                });
            }
            var pcs = Number(wiz.pcs), pm = pcs >= 1 && pcs <= 999 && pcs % 1 === 0 ? '' : '1–999';
            setErr(f, 'pcs', pm); if (pm) bad = true;
            var pdm = wiz.pickup && (!wiz.pdate || wiz.pdate < todayISO()) ? 'Choose today or a later date.' : '';
            setErr(f, 'pdate', pdm); if (pdm) bad = true;
            var dm = String(wiz.desc).length < 2 ? 'Tell us what is inside.' : '';
            setErr(f, 'desc', dm); if (dm) bad = true;
            if (bad) { var fb = firstBad(f); if (fb) fb.focus(); return false; }
            fixService();
        }
        if (wiz.step === 3) {
            if (!SERVICES[wiz.service] || MODES[wiz.type].services.indexOf(wiz.service) < 0) { toast('Choose a service.', 'bad'); return false; }
            if (wiz.service === 'sea' && !calcW(wiz, 'all').has) { toast('Sea freight is priced by volume (CBM). Go back and enter length, width and height.', 'bad'); return false; }
        }
        return true;
    }
    function makeShipment(status) {
        var a = A(), rc = byId(a.receivers, wiz.receiver), sn = byId(a.senders, wiz.sender);
        var n = a.shipments.length, id = 'JPX-' + (a.kind === 'business' ? 3013 + n : 2050 + n) + '-' + Math.floor(1000 + Math.random() * 9000);
        var res = calcQuote(wiz), c = res.c;
        var s = { id: id, from: sn.city, to: rc.city, toCountry: rc.country, weight: r2(c.actual), chargeable: r2(res.best ? res.best.cw : c.cw), kind: wiz.type, service: wiz.service, courier: wiz.courier || 'all', subtype: wiz.kind, pieces: c.pcs, declared: wiz.value || '', insurance: !!wiz.insure, fragile: !!wiz.fragile, pickupDate: wiz.pickup ? wiz.pdate : '', pickupTime: wiz.pickup ? wiz.ptime : '', status: 'booked', date: dateOnly(), eta: 'Pickup pending', desc: wiz.desc, sender: sn.id, receiver: rc.id, by: A().user.name, events: ev([[nowStamp(), 'Booking confirmed', sn.city + ', BD'], [nowStamp(), 'Pickup request received', sn.city + ', BD']]) };
        a.shipments.unshift(s);
        if (res.best && (can('billing.view') || a.kind === 'personal')) a.invoices.unshift({ id: 'INV-2026-' + (430 + a.invoices.length), ship: id, amount: Math.round(res.best.total), status: 'unpaid', date: dateOnly(), due: 'In 10 days' });
        a.notifications.unshift({ id: uid('n'), icon: 'fa-box', tone: 'info', title: 'Booking confirmed', text: id + ' is booked. We will contact you to arrange pickup.', time: 'Just now', ship: id, unread: true });
        return s;
    }
    function wizNext() { if (!wizValidate()) return; wiz.step++; saveWiz(); render(); }
    function showBookingModal(id, inv) {
        openModal({
            title: 'Booking confirmed', body: '<div class="done-box"><span class="done-ico"><i class="fa-solid fa-check"></i></span><h3>' + esc(id) + '</h3><p>' + (inv ? 'Your shipment is booked. Our team will contact you to arrange pickup, and your invoice is ready in Invoices &amp; payments.' : 'Your booking request is received. Our team will confirm the price and arrange pickup. Your invoice appears here once the price is confirmed.') + '</p></div>',
            footer: '<button class="btn btn-ghost" data-action="closeModal" data-nav="shipments">View shipments</button><button class="btn btn-primary" data-action="trackShip" data-id="' + esc(id) + '">Track it</button>'
        });
    }
    function wizConfirm() {
        readWiz(); var ag = $('#wAgree'); wiz.agree = ag && ag.checked;
        var up = $('#wUpdates'); wiz.updates = !!(up && up.checked);
        if (!wiz.agree) { $('#agreeErr').textContent = 'Please confirm to continue.'; $('#wAgree').focus(); return; }
        var s = makeShipment(), inv = A().invoices.some(function (i) { return i.ship === s.id; }); save(); sync('shipments', s); wiz = null; saveWiz();
        setFlash({ bookingModal: { id: s.id, inv: inv } });
        go('shipments');
    }
    function wizQuote() {
        readWiz(); var a = A(), rc = byId(a.receivers, wiz.receiver), sn = byId(a.senders, wiz.sender), res = calcQuote(wiz);
        var q = { id: 'QT-2026-' + (200 + a.quotes.length), to: rc.city, toCountry: rc.country, from: sn.city, weight: r2(res.c.actual), kind: wiz.type, service: wiz.service, price: res.best ? Math.round(res.best.total) : 0, valid: 'In 7 days', status: 'open', requested: dateOnly(), sender: sn.id, receiver: rc.id, desc: wiz.desc };
        a.quotes.unshift(q); save(); sync('quotes', q); wiz = null; saveWiz(); toastOrFlash('Quote ' + q.id + ' saved. Find it under Quotes & bookings.', 'ok', 'quotes'); go('quotes');
    }

    /* ---------- Quotes ---------- */
    function vQuotes() {
        if (!can('quote')) return locked('quotes');
        var a = A(), qs = a.quotes;
        return pageHead('PRICING & BOOKINGS', 'Quotes & bookings', 'Compare, accept and turn quotes into bookings.', (can('ship.create') ? '<a class="btn btn-primary" href="' + pageUrl('create') + '" data-nav="create"><i class="fa-solid fa-plus"></i> New quote</a>' : '')) +
            '<div class="alert info"><i class="fa-solid fa-circle-info"></i><span>Quotes are indicative until confirmed by JP Express. Business contract rates appear here once approved for your account.</span></div>' +
            (qs.length ? '<div class="cards">' + qs.map(function (q) {
                var sv = SERVICES[q.service] || { name: '' }, st = { open: ['warn', 'Open'], booked: ['ok', 'Booked'], expired: ['bad', 'Expired'] }[q.status];
                return '<article class="panel qcard"><div class="qc-top"><span class="stat-ico violet"><i class="fa-solid fa-file-invoice-dollar"></i></span><div><b>' + esc(q.id) + '</b><small>Requested ' + esc(q.requested) + '</small></div><span class="badge ' + st[0] + '">' + st[1] + '</span></div>' +
                    '<div class="qc-route">' + esc(q.from) + ' <i class="fa-solid fa-arrow-right-long arrow"></i> ' + esc(q.to) + '</div><div class="qc-meta"><span>' + esc(q.kind) + ' · ' + esc(q.weight) + ' kg</span><span>' + esc(sv.name) + '</span></div>' +
                    '<div class="qc-price"><div><small>Estimated price</small><strong>' + priceTxt(q.price) + '</strong></div><small>' + (q.status === 'open' ? 'Valid until ' + esc(q.valid) : q.status === 'booked' ? 'Booked as ' + esc(q.shipmentId || '') : 'Expired ' + esc(q.valid)) + '</small></div>' +
                    '<div class="qc-actions">' + (q.status === 'open' && can('ship.create') ? '<button class="btn btn-primary btn-sm" data-action="acceptQuote" data-id="' + esc(q.id) + '">Accept &amp; book</button>' : '') +
                    (q.status === 'booked' && q.shipmentId ? '<button class="btn btn-soft btn-sm" data-open-ship="' + esc(q.shipmentId) + '">View shipment</button>' : '') + (q.status === 'expired' && can('ship.create') ? '<button class="btn btn-soft btn-sm" data-action="requote" data-id="' + esc(q.id) + '">Request again</button>' : '') + '</div></article>';
            }).join('') + '</div>' : '<section class="panel">' + emptyState('fa-file-invoice-dollar', 'No quotes yet', 'Start a shipment and choose “Save as quote”.', ctaBtn('Create shipment', 'data-nav="create"', 'fa-plus')) + '</section>');
    }
    function acceptQuote(id) {
        var a = A(), q = byId(a.quotes, id); if (!q || q.status !== 'open') return;
        confirmBox({
            title: 'Accept quote ' + q.id + '?', text: 'This books a shipment from ' + q.from + ' to ' + q.to + (q.price ? ' for about ' + money(q.price) : '') + '. You can track it right after.', ok: 'Accept & book', onOk: function () {
                wiz = newWiz({ sender: q.sender, receiver: q.receiver, type: q.kind, weight: q.weight, desc: q.desc, service: q.service });
                var s = makeShipment(); q.status = 'booked'; q.shipmentId = s.id; wiz = null; save(); sync('quotes/accept', { id: q.id }); updateChrome(); toast('Booked ' + s.id, 'ok'); render();
            }
        });
    }
    function requote(id) { var q = byId(A().quotes, id); if (!q) return; wiz = newWiz({ sender: q.sender, receiver: q.receiver, type: q.kind, weight: q.weight, desc: q.desc, service: q.service, step: 2 }); saveWiz(); go('create'); }
    function repeatShip(id) {
        var s = findShip(id); if (!s) return; closeModal();
        wiz = newWiz({ sender: s.sender, receiver: s.receiver, type: s.kind, kind: s.subtype, weight: s.weight, desc: s.desc, service: s.service, step: 2 });
        saveWiz();
        toastOrFlash('Details copied. Review and adjust before booking.', '', 'create'); go('create');
    }

    /* ---------- Address book ---------- */
    function vContacts() {
        if (!can('contacts')) return locked('contacts');
        var a = A(), tab = contactTab, list = tab === 'senders' ? a.senders : a.receivers;
        return pageHead('SAVED CONTACTS', 'Address book', 'Save senders and receivers once. Reuse them on every shipment.', '<button class="btn btn-primary" data-action="addContact" data-type="' + (tab === 'senders' ? 'sender' : 'receiver') + '"><i class="fa-solid fa-plus"></i> Add ' + (tab === 'senders' ? 'sender' : 'receiver') + '</button>') +
            '<div class="tabs" role="tablist"><button role="tab" class="' + (tab === 'receivers' ? 'on' : '') + '" data-action="ctab" data-t="receivers" aria-selected="' + (tab === 'receivers') + '"><i class="fa-solid fa-location-dot"></i> Receivers <b>' + a.receivers.length + '</b></button><button role="tab" class="' + (tab === 'senders' ? 'on' : '') + '" data-action="ctab" data-t="senders" aria-selected="' + (tab === 'senders') + '"><i class="fa-solid fa-house-user"></i> Senders <b>' + a.senders.length + '</b></button></div>' +
            (list.length ? '<div class="cards">' + list.map(function (c) {
                return '<article class="panel ccard"><div class="cc-top">' + avatarHtml(c.name) + '<div><b>' + esc(c.label) + '</b><small>' + esc(c.name) + '</small></div>' + (c.def ? '<span class="badge info">Default</span>' : '') + '</div>' +
                    '<p class="addr">' + esc(c.addr) + '<br>' + esc(c.city) + (c.postal ? ' ' + esc(c.postal) : '') + ', ' + esc(c.country) + '</p><div class="cc-meta"><span><i class="fa-solid fa-phone"></i> ' + esc(c.phone) + '</span>' + (c.email ? '<span><i class="fa-regular fa-envelope"></i> ' + esc(c.email) + '</span>' : '') + '</div>' +
                    '<div class="cc-actions">' + (can('ship.create') ? '<button class="btn btn-soft btn-sm" data-action="shipWith" data-id="' + esc(c.id) + '" data-type="' + (tab === 'senders' ? 'sender' : 'receiver') + '"><i class="fa-solid fa-paper-plane"></i> Ship ' + (tab === 'senders' ? 'from' : 'to') + '</button>' : '') +
                    '<button class="btn btn-ghost btn-sm" data-action="editContact" data-id="' + esc(c.id) + '" data-type="' + (tab === 'senders' ? 'sender' : 'receiver') + '">Edit</button>' +
                    (!c.def ? '<button class="btn btn-ghost btn-sm" data-action="defContact" data-id="' + esc(c.id) + '" data-type="' + (tab === 'senders' ? 'sender' : 'receiver') + '">Make default</button>' : '') +
                    '<button class="btn btn-ghost btn-sm danger" data-action="delContact" data-id="' + esc(c.id) + '" data-type="' + (tab === 'senders' ? 'sender' : 'receiver') + '" aria-label="Delete ' + esc(c.label) + '"><i class="fa-regular fa-trash-can"></i></button></div></article>';
            }).join('') + '</div>' : '<section class="panel">' + emptyState('fa-address-book', 'No saved ' + tab, 'Add one to skip typing the same details again.', ctaBtn('Add ' + (tab === 'senders' ? 'sender' : 'receiver'), 'data-action="addContact" data-type="' + (tab === 'senders' ? 'sender' : 'receiver') + '"', 'fa-plus')) + '</section>') +
            '<div class="privacy-tip"><i class="fa-solid fa-lock"></i><span><b>Contacts belong to this account.</b> Only members you authorise can see them, and they never appear in another account.</span></div>';
    }
    function contactModal(type, id, wizFlag) {
        var a = A(), list = type === 'sender' ? a.senders : a.receivers, c = id ? byId(list, id) : null;
        var countries = ['Bangladesh'].concat(Object.keys(COUNTRIES));
        var el = openModal({
            title: (c ? 'Edit ' : 'Add ') + type, sub: 'Saved to ' + a.name,
            body: '<form id="cForm" novalidate><div class="form-grid">' + field('Nickname', 'label', { value: c ? c.label : '', ph: type === 'sender' ? 'e.g. Home, Mother – Dhaka' : 'e.g. Arif – New York', max: 40, req: 1, span: 1 }) + field('Full name', 'name', { value: c ? c.name : '', ac: 'name', req: 1 }) +
                field('Phone', 'phone', { value: c ? c.phone : '', type: 'tel', inputmode: 'tel', ph: '+880 1XXX XXXXXX', req: 1 }) + field('Email (optional)', 'email', { value: c ? c.email : '', type: 'email', inputmode: 'email' }) +
                field('Street address', 'addr', { value: c ? c.addr : '', ph: 'House, road, area', req: 1, span: 1 }) + field('City', 'city', { value: c ? c.city : '', req: 1 }) + field('Postal code', 'postal', { value: c ? c.postal : '' }) +
                field('Country', 'country', { type: 'select', options: countries, value: c ? c.country : (type === 'sender' ? 'Bangladesh' : 'United States'), req: 1 }) + '</div>' +
                '<label class="check"><input type="checkbox" name="def"' + (c && c.def ? ' checked' : '') + '><span>Use as my default ' + type + '</span></label></form>',
            footer: '<button class="btn btn-ghost" data-action="closeModal">Cancel</button><button class="btn btn-primary" id="cSave"><i class="fa-solid fa-check"></i> Save ' + type + '</button>'
        });
        function submit() {
            var f = $('#cForm', el), d = formData(f), bad = false;
            function chk(n, m) { setErr(f, n, m); if (m) bad = true; }
            chk('label', d.label.length < 2 ? 'Give this contact a short nickname.' : ''); chk('name', d.name.length < 2 ? 'Enter the full name.' : '');
            chk('phone', phoneOk(d.phone) ? '' : 'Enter a valid phone number.'); chk('email', d.email && !EMAIL.test(d.email) ? 'Enter a valid email address.' : '');
            chk('addr', d.addr.length < 5 ? 'Enter the street address.' : ''); chk('city', d.city.length < 2 ? 'Enter the city.' : '');
            if (bad) { var fb = firstBad(f); if (fb) fb.focus(); return; }
            var rec = { id: c ? c.id : uid(type[0]), label: d.label, name: d.name, phone: d.phone, email: d.email, addr: d.addr, city: d.city, postal: d.postal, country: d.country, def: !!d.def };
            if (rec.def) list.forEach(function (x) { x.def = false; });
            if (c) Object.assign(c, rec); else { if (!list.length) rec.def = true; list.push(rec); }
            save(); sync('contacts', rec); closeModal();
            if (wizFlag && wiz) { if (type === 'sender') wiz.sender = rec.id; else wiz.receiver = rec.id; saveWiz(); }
            toast(c ? 'Contact updated.' : 'Contact saved.', 'ok'); render();
        }
        $('#cSave', el).addEventListener('click', submit);
        $('#cForm', el).addEventListener('submit', function (e) { e.preventDefault(); submit(); });
    }
    function deleteContact(type, id) {
        var a = A(), list = type === 'sender' ? a.senders : a.receivers, c = byId(list, id);
        var used = a.shipments.filter(function (s) { return s[type] === id; }).length;
        if (used) { toast('This contact is on ' + used + ' shipment' + (used > 1 ? 's' : '') + '. Edit it instead so your history stays complete.', 'bad'); return; }
        confirmBox({ title: 'Delete “' + c.label + '”?', text: 'This removes the saved contact. It cannot be undone.', ok: 'Delete', danger: true, onOk: function () { var i = list.indexOf(c); list.splice(i, 1); if (c.def && list[0]) list[0].def = true; save(); toast('Contact deleted.'); render(); } });
    }

    /* ---------- Family / team ---------- */
    function vFamily() {
        if (!can('members')) return locked('family');
        var a = A(), biz = isBiz();
        return pageHead('SHARED, CONTROLLED ACCESS', biz ? 'Team & access' : 'Family & trusted access', biz ? 'Invite employees and assign the right role.' : 'Invite people to help with shipments while keeping your account secure.', '<button class="btn btn-primary" data-action="inviteMember"><i class="fa-solid fa-user-plus"></i> Invite a member</button>') +
            '<div class="alert info"><i class="fa-solid fa-shield-halved"></i><span><b>You remain the account owner.</b> Members only get the permissions you select. They can never change ownership, manage other members or open your security settings.</span></div>' +
            '<section class="panel flush"><div class="mem-head"><span>Member</span><span>Role</span><span>Access</span><span>Status</span><span></span></div>' + a.members.map(function (m) {
                var own = m.role === 'Owner';
                return '<div class="mem"><div class="mem-p">' + avatarHtml(m.name) + '<span><b>' + esc(m.name) + (own ? ' <em class="you">You</em>' : '') + '</b><small>' + esc(m.rel) + ' · ' + esc(m.email) + '</small></span></div>' +
                    '<div data-l="Role"><span class="role-chip">' + esc(m.role) + '</span></div><div data-l="Access" class="mem-acc">' + (own ? 'Full control' : m.perms.filter(function (p) { return GRANTABLE.indexOf(p) > -1; }).length + ' of ' + GRANTABLE.length + ' permissions') + '</div><div data-l="Status">' + memberStatus(m.status) + '</div>' +
                    '<div class="mem-act">' + (own ? '' : '<button class="btn btn-soft btn-sm" data-action="editMember" data-id="' + esc(m.id) + '">Edit access</button><button class="icon-btn sm" data-action="toggleMember" data-id="' + esc(m.id) + '" aria-label="' + (m.status === 'suspended' ? 'Reactivate' : 'Suspend') + ' ' + esc(m.name) + '" title="' + (m.status === 'suspended' ? 'Reactivate' : 'Suspend') + '"><i class="fa-solid ' + (m.status === 'suspended' ? 'fa-user-check' : 'fa-user-lock') + '"></i></button><button class="icon-btn sm danger" data-action="removeMember" data-id="' + esc(m.id) + '" aria-label="Remove ' + esc(m.name) + '" title="Remove"><i class="fa-regular fa-trash-can"></i></button>') + '</div></div>';
            }).join('') + '</section>' +
            '<h3 class="sub-h">What each role can do</h3><div class="role-grid">' + (biz ? ['Admin', 'Manager', 'Operations', 'Finance', 'Viewer'] : ['Family member', 'Viewer']).map(function (r) {
                return '<div class="panel role-card"><b>' + r + '</b><p>' + esc(ROLE_NOTES[r]) + '</p><div class="perm-chips">' + ROLES[r].filter(function (p) { return GRANTABLE.indexOf(p) > -1; }).map(function (p) { return '<span class="chip">' + esc(PERMS[p]) + '</span>'; }).join('') + '</div></div>';
            }).join('') + '</div>' +
            '<div class="privacy-tip"><i class="fa-solid fa-lock"></i><span><b>Owner-only controls.</b> Security, ownership, member administration and restricted payments stay private to the account owner.</span></div>';
    }
    function memberModal(id) {
        var a = A(), biz = isBiz(), m = id ? byId(a.members, id) : null, roles = biz ? ['Admin', 'Manager', 'Operations', 'Finance', 'Viewer'] : ['Family member', 'Viewer'];
        var rel = biz ? [] : ['Mother', 'Father', 'Spouse', 'Brother / Sister', 'Other'];
        var cur = m ? m.perms : ROLES[roles[0]];
        var el = openModal({
            title: m ? 'Edit access' : (biz ? 'Invite a team member' : 'Invite a family member'), sub: m ? m.name : 'They will get an email invitation to join ' + a.name + '.',
            body: '<form id="mForm" novalidate><div class="form-grid">' + (m ? '' : field('Full name', 'name', { req: 1, ph: 'Member’s full name', ac: 'off' }) + field('Email address', 'email', { req: 1, type: 'email', inputmode: 'email', ph: 'name@example.com' })) +
                (m ? '' : (biz ? field('Job title', 'rel', { ph: 'e.g. Operations' }) : field('Relationship', 'rel', { type: 'select', options: rel }))) +
                field('Role', 'role', { type: 'select', options: roles, value: m ? m.role : roles[0], span: m ? 1 : 0 }) + '</div>' +
                '<div class="perm-box"><div class="perm-h"><b>Permissions</b><small id="roleNote">' + esc(ROLE_NOTES[m ? m.role : roles[0]] || '') + '</small></div>' + GRANTABLE.map(function (p) { return '<label class="switch"><input type="checkbox" name="perm" value="' + p + '"' + (cur.indexOf(p) > -1 ? ' checked' : '') + '><span class="sw"></span><span class="sw-l">' + esc(PERMS[p]) + '</span></label>'; }).join('') + '</div></form>',
            footer: '<button class="btn btn-ghost" data-action="closeModal">Cancel</button><button class="btn btn-primary" id="mSave">' + (m ? 'Save changes' : 'Send invitation') + '</button>'
        });
        var f = $('#mForm', el);
        $('[name=role]', f).addEventListener('change', function (e) {
            var p = ROLES[e.target.value] || []; $$('[name=perm]', f).forEach(function (c) { c.checked = p.indexOf(c.value) > -1; }); $('#roleNote', el).textContent = ROLE_NOTES[e.target.value] || '';
        });
        function submit() {
            var d = formData(f), perms = $$('[name=perm]:checked', f).map(function (c) { return c.value; }), bad = false;
            if (!m) {
                setErr(f, 'name', d.name.length < 2 ? 'Enter the member’s full name.' : ''); setErr(f, 'email', EMAIL.test(d.email) ? '' : 'Enter a valid email address.');
                if (d.name.length < 2 || !EMAIL.test(d.email)) bad = true;
                if (a.members.some(function (x) { return x.email.toLowerCase() === d.email.toLowerCase(); })) { setErr(f, 'email', 'This person is already a member.'); bad = true; }
            }
            if (bad) { var fb = firstBad(f); if (fb) fb.focus(); return; }
            if (!perms.length) { toast('Select at least one permission.', 'bad'); return; }
            if (m) { m.role = d.role; m.perms = perms; sync('members/' + m.id, m); toast('Access updated for ' + m.name + '.', 'ok'); }
            else { var nm = { id: uid('m'), name: d.name, email: d.email, rel: d.rel || (biz ? 'Team' : 'Family'), role: d.role, status: 'invited', perms: perms }; a.members.push(nm); sync('members', nm); toast('Invitation sent to ' + d.email + '.', 'ok'); }
            save(); closeModal(); render();
        }
        $('#mSave', el).addEventListener('click', submit);
    }

    /* ---------- Documents ---------- */
    var DOC_TYPES = ['AWB', 'Invoice', 'Packing list', 'Customs', 'POD', 'Other'];
    function docIcon(n) { var e = n.split('.').pop().toLowerCase(); return e === 'pdf' ? 'fa-file-pdf' : (e === 'jpg' || e === 'jpeg' || e === 'png') ? 'fa-file-image' : (e === 'xlsx' || e === 'xls' || e === 'csv') ? 'fa-file-excel' : 'fa-file-lines'; }
    function docListHtml() {
        var list = A().documents.filter(function (d) { return docFilter === 'all' || d.type === docFilter; });
        if (!list.length) return emptyState('fa-folder-open', 'No documents here', 'Documents linked to your shipments will appear in this list.');
        return list.map(function (d) {
            return '<div class="docrow"><span class="d-ico"><i class="fa-regular ' + docIcon(d.name) + '"></i></span><div class="d-main"><b>' + esc(d.name) + '</b><small>' + esc(d.type) + ' · ' + esc(d.size) + ' · ' + esc(d.added) + ' · by ' + esc(d.by) + '</small></div>' +
                '<button class="linkchip" data-open-ship="' + esc(d.ship) + '">' + esc(d.ship) + '</button><span class="role-chip">Private</span><button class="btn btn-soft btn-sm" data-action="download" data-name="' + esc(d.name) + '"><i class="fa-solid fa-download"></i> <span>Download</span></button></div>';
        }).join('');
    }
    function vDocuments() {
        if (!can('docs.view')) return locked('documents');
        var types = ['all'].concat(DOC_TYPES.filter(function (t) { return A().documents.some(function (d) { return d.type === t; }); }));
        return pageHead('SHIPPING PAPERWORK', 'Documents', 'AWB, invoices, packing lists, customs papers and proof of delivery.', can('docs.upload') ? '<button class="btn btn-primary" data-action="uploadDoc"><i class="fa-solid fa-upload"></i> Upload document</button>' : '') +
            '<div class="chips scroll-x">' + types.map(function (t) { return '<button class="fchip' + (docFilter === t ? ' on' : '') + '" data-action="docFilter" data-t="' + esc(t) + '">' + (t === 'all' ? 'All' : esc(t)) + '</button>'; }).join('') + '</div>' +
            '<section class="panel flush" id="docList">' + docListHtml() + '</section><div class="privacy-tip"><i class="fa-solid fa-lock"></i><span><b>Private by default.</b> Documents are only visible to members with document access. Public tracking never shows them.</span></div>';
    }
    function uploadModal() {
        var a = A(), el = openModal({
            title: 'Upload document', sub: 'PDF, JPG, PNG, DOCX or XLSX · up to 10 MB',
            body: '<form id="uForm" novalidate><div class="form-grid">' + '<div class="fld span2" data-f="file"><label for="f_file">File <i class="req">*</i></label><input id="f_file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx,.csv"><small class="err" role="alert"></small></div>' +
                field('Document type', 'type', { type: 'select', options: DOC_TYPES, value: 'Invoice' }) + field('Related shipment', 'ship', { type: 'select', options: [{ v: '', l: 'Not linked' }].concat(a.shipments.map(function (s) { return { v: s.id, l: s.id + ' · ' + s.to }; })) }) + '</div></form>',
            footer: '<button class="btn btn-ghost" data-action="closeModal">Cancel</button><button class="btn btn-primary" id="uSave"><i class="fa-solid fa-upload"></i> Upload</button>'
        });
        $('#uSave', el).addEventListener('click', function () {
            var f = $('#uForm', el), file = $('#f_file', el).files[0], d = formData(f);
            if (!file) { setErr(f, 'file', 'Choose a file to upload.'); return; }
            if (!/\.(pdf|jpe?g|png|docx|xlsx|csv)$/i.test(file.name)) { setErr(f, 'file', 'This file type is not allowed.'); return; }
            if (file.size > 10 * 1024 * 1024) { setErr(f, 'file', 'File is larger than 10 MB.'); return; }
            var size = file.size > 1048576 ? (file.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB';
            a.documents.unshift({ id: uid('d'), name: file.name, type: d.type, ship: d.ship || '—', added: dateOnly(), size: size, by: A().user.name });
            save(); sync('documents', { name: file.name }); closeModal(); toast('Document added. Demo mode keeps the file list in this browser only.', 'ok'); render();
        });
    }

    /* ---------- Billing ---------- */
    function vBilling() {
        if (!can('billing.view')) return locked('billing');
        var a = A(), inv = a.invoices, paid = inv.filter(function (i) { return i.status === 'paid'; }), unpaid = inv.filter(function (i) { return i.status === 'unpaid'; });
        return pageHead('PAYMENTS & RECORDS', 'Invoices & payments', 'Review invoices, pay securely and see your payment history.') +
            '<section class="stats three"><div class="stat static"><span class="stat-k">Outstanding balance</span><strong class="sm">' + money(outstanding()) + '</strong>' + (outstanding() ? '<span class="badge warn">Payment due</span>' : '<span class="badge ok">All clear</span>') + '</div><div class="stat static"><span class="stat-k">Paid invoices</span><strong>' + paid.length + '</strong></div><div class="stat static"><span class="stat-k">Pending invoices</span><strong>' + unpaid.length + '</strong></div></section>' +
            '<section class="panel flush"><div class="panel-head pad"><div><h3>Invoices</h3><p>Newest first.</p></div></div>' + (inv.length ? inv.map(function (i) {
                return '<div class="invrow"><span class="s-ico"><i class="fa-solid fa-file-invoice"></i></span><div class="i-main"><b>' + esc(i.id) + '</b><small>' + esc(i.ship) + ' · issued ' + esc(i.date) + '</small></div><div class="i-amt"><b>' + money(i.amount) + '</b><small>' + (i.status === 'paid' ? 'Paid ' + esc(i.paidOn) : 'Due ' + esc(i.due)) + '</small></div><span class="badge ' + (i.status === 'paid' ? 'ok' : 'warn') + '">' + (i.status === 'paid' ? 'Paid' : 'Unpaid') + '</span>' +
                    '<div class="i-act"><button class="btn btn-ghost btn-sm" data-action="download" data-name="' + esc(i.id) + '.pdf"><i class="fa-solid fa-download"></i></button>' + (i.status === 'unpaid' && can('billing.pay') ? '<button class="btn btn-primary btn-sm" data-action="pay" data-id="' + esc(i.id) + '">Pay now</button>' : '') + '</div></div>';
            }).join('') : emptyState('fa-file-invoice', 'No invoices yet', 'Invoices appear here after you book a shipment.')) + '</section>' +
            (paid.length ? '<h3 class="sub-h">Payment history</h3><section class="panel flush">' + paid.map(function (i) { return '<div class="invrow slim"><span class="a-ico ok"><i class="fa-solid fa-check"></i></span><div class="i-main"><b>' + money(i.amount) + ' · ' + esc(i.method || 'Online') + '</b><small>' + esc(i.id) + ' · ' + esc(i.paidOn) + '</small></div><span class="badge ok">Received</span></div>'; }).join('') + '</section>' : '');
    }
    function payModal(id) {
        var a = A(), i = byId(a.invoices, id); if (!i || i.status !== 'unpaid') return;
        if (!can('billing.pay')) { toast('Your role cannot make payments.', 'bad'); return; }
        var el = openModal({
            title: 'Pay invoice', sub: i.id + ' · ' + i.ship,
            body: '<div class="total"><span>Amount due</span><strong>' + money(i.amount) + '</strong></div><div class="pick pay">' + [['bKash', 'fa-mobile-screen'], ['Nagad', 'fa-mobile-screen-button'], ['Card', 'fa-credit-card'], ['Bank transfer', 'fa-building-columns']].map(function (m, k) { return '<label class="pickc"><input type="radio" name="method" value="' + m[0] + '"' + (k === 0 ? ' checked' : '') + '><span><b><i class="fa-solid ' + m[1] + '"></i> ' + m[0] + '</b></span><i class="fa-solid fa-circle-check"></i></label>'; }).join('') + '</div>' +
                '<div class="alert info"><i class="fa-solid fa-flask"></i><span>Demo mode: no real payment is taken. Connect your payment gateway to enable live payments.</span></div>',
            footer: '<button class="btn btn-ghost" data-action="closeModal">Cancel</button><button class="btn btn-primary" id="payGo"><i class="fa-solid fa-lock"></i> Pay ' + money(i.amount) + '</button>'
        });
        $('#payGo', el).addEventListener('click', function () {
            var m = $('input[name=method]:checked', el).value; i.status = 'paid'; i.paidOn = dateOnly(); i.method = m;
            a.notifications.unshift({ id: uid('n'), icon: 'fa-circle-check', tone: 'ok', title: 'Payment received', text: money(i.amount) + ' paid for ' + i.id + ' via ' + m + '.', time: 'Just now', unread: true });
            save(); sync('payments', { invoice: i.id, method: m }); closeModal(); updateChrome(); toast('Payment recorded. Thank you!', 'ok'); render();
        });
    }

    /* ---------- Notifications ---------- */
    function vNotifications() {
        var a = A(), n = a.notifications;
        return pageHead('STAY INFORMED', 'Notifications', 'Shipment, billing and account updates.', n.some(function (x) { return x.unread; }) ? '<button class="btn btn-soft" data-action="readAll"><i class="fa-solid fa-check-double"></i> Mark all read</button>' : '') +
            '<section class="panel flush">' + (n.length ? n.map(notifRow).join('') : emptyState('fa-bell-slash', 'You’re all caught up', 'New updates will appear here.')) + '</section>';
    }

    /* ---------- Activity log ---------- */
    function vActivity() {
        var a = A(), items = a.notifications;
        return pageHead('ACCOUNT HISTORY', 'Activity Log', 'Recent shipment, billing and account activity in ' + a.name + '.') +
            '<section class="panel flush">' + (items.length ? items.map(notifRow).join('') : emptyState('fa-clock-rotate-left', 'No activity yet', 'Your recent actions will appear here.')) + '</section>' +
            '<div class="privacy-tip"><i class="fa-solid fa-lock"></i><span><b>Visible to you only.</b> This log shows activity for the account you are currently using.</span></div>';
    }

    /* ---------- Support ---------- */
    function vSupport() {
        if (!can('support')) return locked('support');
        var a = A();
        return pageHead('WE’RE HERE TO HELP', 'Help & support', 'Reach JP Express about a shipment or your account.', '<button class="btn btn-primary" data-action="newTicket"><i class="fa-solid fa-plus"></i> New request</button>') +
            '<div class="help-grid"><a class="panel help tone-green" href="https://wa.me/' + PORTAL_CONFIG.whatsapp + '" target="_blank" rel="noopener"><span class="q-ico green"><i class="fa-brands fa-whatsapp"></i></span><b>WhatsApp</b><small>Chat with our team</small></a><a class="panel help tone-blue" href="tel:' + PORTAL_CONFIG.hotline + '"><span class="q-ico blue"><i class="fa-solid fa-phone"></i></span><b>Call hotline</b><small>9am to 11pm</small></a><a class="panel help tone-orange" href="' + ROOT + 'faq.html"><span class="q-ico orange"><i class="fa-regular fa-circle-question"></i></span><b>FAQs</b><small>Quick answers</small></a><a class="panel help tone-violet" href="' + ROOT + 'track-shipment.html"><span class="q-ico violet"><i class="fa-solid fa-location-dot"></i></span><b>Public tracking</b><small>Any JP Express parcel</small></a></div>' +
            '<h3 class="sub-h">Your requests</h3><section class="panel flush">' + (a.tickets.length ? a.tickets.map(function (t) {
                return '<button class="srow" data-action="openTicket" data-id="' + esc(t.id) + '"><span class="s-ico"><i class="fa-regular fa-comments"></i></span><span class="s-main"><b>' + esc(t.subject) + '</b><small>' + esc(t.id) + ' · ' + esc(t.cat) + (t.ship && t.ship !== '—' ? ' · ' + esc(t.ship) : '') + ' · ' + esc(t.created) + '</small></span><span class="s-state"><span class="badge ' + (t.status === 'open' ? 'warn' : 'ok') + '">' + (t.status === 'open' ? 'Open' : 'Resolved') + '</span></span><i class="fa-solid fa-chevron-right chev"></i></button>';
            }).join('') : emptyState('fa-comments', 'No requests yet', 'Need help? Send us a message and attach a shipment number.', ctaBtn('New request', 'data-action="newTicket"', 'fa-plus'))) + '</section>';
    }
    function ticketModal(shipId) {
        var a = A(), el = openModal({
            title: 'New support request', sub: 'We usually reply the same day.',
            body: '<form id="tForm" novalidate><div class="form-grid">' + field('Topic', 'cat', { type: 'select', options: ['Tracking', 'Pickup', 'Customs', 'Billing', 'Account', 'Other'] }) +
                field('Related shipment', 'ship', { type: 'select', value: shipId || '', options: [{ v: '', l: 'None' }].concat(a.shipments.map(function (s) { return { v: s.id, l: s.id + ' · ' + s.to }; })) }) +
                field('Subject', 'subject', { span: 1, req: 1, max: 90, ph: 'e.g. My shipment has not updated for 2 days' }) + field('Message', 'text', { type: 'textarea', span: 1, req: 1, max: 1000, ph: 'Tell us what happened…' }) + '</div></form>',
            footer: '<button class="btn btn-ghost" data-action="closeModal">Cancel</button><button class="btn btn-primary" id="tSend"><i class="fa-solid fa-paper-plane"></i> Send request</button>'
        });
        $('#tSend', el).addEventListener('click', function () {
            var f = $('#tForm', el), d = formData(f), bad = false;
            setErr(f, 'subject', d.subject.length < 4 ? 'Add a short subject.' : ''); setErr(f, 'text', d.text.length < 10 ? 'Please describe the issue (at least 10 characters).' : '');
            if (d.subject.length < 4 || d.text.length < 10) { var fb = firstBad(f); if (fb) fb.focus(); return; }
            var t = { id: 'TKT-' + (1043 + a.tickets.length), subject: d.subject, cat: d.cat, ship: d.ship || '—', status: 'open', created: dateOnly(), msgs: [{ who: 'You', t: nowStamp(), text: d.text }] };
            a.tickets.unshift(t); save(); sync('support', t); closeModal(); toastOrFlash('Request ' + t.id + ' sent.', 'ok', 'support'); go('support');
        });
    }
    function viewTicket(id) {
        var t = byId(A().tickets, id); if (!t) return;
        var el = openModal({
            title: t.subject, sub: t.id + ' · ' + t.cat + (t.ship && t.ship !== '—' ? ' · ' + t.ship : ''),
            body: '<div class="thread">' + t.msgs.map(function (m) { return '<div class="msg ' + (m.who === 'You' ? 'me' : '') + '"><b>' + esc(m.who) + '</b><p>' + esc(m.text) + '</p><small>' + esc(m.t) + '</small></div>'; }).join('') + '</div>' +
                '<form id="rForm" class="reply" novalidate><textarea id="rText" rows="2" maxlength="1000" placeholder="Write a reply…" aria-label="Reply"></textarea><button class="btn btn-primary" type="submit" aria-label="Send reply"><i class="fa-solid fa-paper-plane"></i></button></form>'
        });
        $('#rForm', el).addEventListener('submit', function (e) {
            e.preventDefault(); var v = $('#rText', el).value.trim(); if (v.length < 2) return;
            t.msgs.push({ who: 'You', t: nowStamp(), text: v }); t.status = 'open'; save(); sync('support/reply', { id: t.id }); closeModal(); viewTicket(id);
        });
    }

    /* ---------- Owner profile photo (add / update / remove) ---------- */
    var OWNER_DEFAULT = PHOTO_DIR + '01.jpg';

    /* undefined = default photo · '' = removed (initials) · 'data:...' = uploaded */
    function userPhoto(u) { return u.photo === undefined ? OWNER_DEFAULT : (u.photo || ''); }

    function userAvatarInner(u) {
        var src = userPhoto(u);
        return '<b id="meInit">' + esc(initials(u.name)) + '</b>' +
            (src ? '<img src="' + esc(src) + '" alt="" onerror="this.remove()">' : '');
    }

    function ownerCardHtml(u, a) {
        var src = userPhoto(u), has = !!src;
        return '<div class="who">' +
            '<div class="photo-edit">' +
            '<span class="avatar xl photo">' + esc(initials(u.name)) +
            (src ? '<img src="' + esc(src) + '" alt="Profile photo of ' + esc(u.name) + '" onerror="this.remove()">' : '') + '</span>' +
            '<button type="button" class="photo-cam" data-action="photoPick" aria-label="' + (has ? 'Change' : 'Add') + ' profile photo"><i class="fa-solid fa-camera"></i></button>' +
            '<input type="file" id="photoInput" accept="image/jpeg,image/png,image/webp" hidden>' +
            '</div>' +
            '<div class="who-txt"><h3>' + esc(u.name) + '</h3><p>' + esc(a.role) + ' · ' + esc(a.name) + '</p><small>Member since ' + esc(u.since) + '</small>' +
            '<div class="photo-actions">' +
            '<button type="button" class="btn btn-soft btn-sm" data-action="photoPick"><i class="fa-solid fa-camera"></i> ' + (has ? 'Change photo' : 'Add photo') + '</button>' +
            (has ? '<button type="button" class="btn btn-ghost btn-sm danger" data-action="photoRemove"><i class="fa-regular fa-trash-can"></i> Remove</button>' : '') +
            '</div>' +
            '<small class="photo-hint">JPG, PNG or WebP · up to 5 MB</small></div></div>';
    }

    function resizePhoto(file, done) {
        var fr = new FileReader();
        fr.onerror = function () { done(null); };
        fr.onload = function () {
            var img = new Image();
            img.onerror = function () { done(null); };
            img.onload = function () {
                var S = 320, c = document.createElement('canvas'), x = c.getContext('2d');
                var side = Math.min(img.width, img.height);
                var sx = (img.width - side) / 2, sy = (img.height - side) * .25;
                c.width = c.height = S;
                x.fillStyle = '#fff'; x.fillRect(0, 0, S, S);
                x.drawImage(img, sx, sy, side, side, 0, 0, S, S);
                try { done(c.toDataURL('image/jpeg', .86)); } catch (err) { done(null); }
            };
            img.src = fr.result;
        };
        fr.readAsDataURL(file);
    }

    document.addEventListener('change', function (e) {
        var t = e.target;
        if (!t || t.id !== 'photoInput') return;
        var file = t.files && t.files[0]; t.value = '';
        if (!file) return;
        if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) { toast('Please choose a JPG, PNG or WebP image.', 'bad'); return; }
        if (file.size > 5 * 1024 * 1024) { toast('Photo is larger than 5 MB. Choose a smaller one.', 'bad'); return; }
        toast('Updating photo…');
        resizePhoto(file, function (data) {
            if (!data) { toast('Could not read this image. Try another photo.', 'bad'); return; }
            A().user.photo = data; normalize(); save();
            sync('profile/photo', { photo: data }); /* Laravel: send as a multipart file upload instead */
            toast('Profile photo updated.', 'ok'); render();
        });
    });

    /* ---------- Profile & security ---------- */
    function toggleRow(name, label, sub, on) { return '<label class="switch row"><input type="checkbox" name="' + name + '"' + (on ? ' checked' : '') + '><span class="sw"></span><span class="sw-l"><b>' + esc(label) + '</b><small>' + esc(sub) + '</small></span></label>'; }
    function vProfile() {
        var a = A(), u = a.user; u.prefs = u.prefs || { email: true, sms: true, whatsapp: false, portal: true };
        return pageHead('YOUR ACCOUNT', 'Profile & security', 'Manage your details, sign-in security and notifications.') +
            '<div class="grid-2 top"><section class="panel">' + ownerCardHtml(u, a) +
            '<form id="pForm" novalidate><div class="form-grid">' + field('Full name', 'name', { value: u.name, req: 1, ac: 'name' }) + field('Email', 'email', { value: u.email, type: 'email', req: 1, ac: 'email' }) + field('Phone', 'phone', { value: u.phone, type: 'tel', req: 1, ac: 'tel' }) +
            field('Country', 'country', { type: 'select', options: ['Bangladesh'].concat(Object.keys(COUNTRIES)), value: u.country }) +
            field('Address', 'address', { type: 'textarea', value: u.address || '', rows: 3, max: 250, span: 1, ph: 'House, road, area, city and postal code' }) + '</div><div class="form-actions"><button class="btn btn-primary" type="submit"><i class="fa-solid fa-check"></i> Save profile</button></div></form></section>' +
            '<section class="panel"><div class="panel-head"><div><h3>Notifications</h3><p>Choose how we reach you.</p></div></div><form id="nForm">' + toggleRow('portal', 'In the portal', 'Always on for shipment updates', u.prefs.portal) + toggleRow('email', 'Email', 'Booking, invoices and delivery', u.prefs.email) + toggleRow('sms', 'SMS', 'Pickup and delivery alerts', u.prefs.sms) + toggleRow('whatsapp', 'WhatsApp', 'Status updates on WhatsApp', u.prefs.whatsapp) + '</form></section></div>' +
            (can('security') ? '<section class="panel"><div class="panel-head"><div><h3>Sign-in security</h3><p>Only the account owner can change these.</p></div></div><div class="grid-2 inner"><form id="pwForm" novalidate><div class="form-grid one">' + field('Current password', 'cur', { type: 'password', ac: 'current-password' }) + field('New password', 'pw', { type: 'password', ac: 'new-password', hint: 'At least 8 characters, with letters and numbers.' }) + field('Confirm new password', 'pw2', { type: 'password', ac: 'new-password' }) + '</div><div class="form-actions"><button class="btn btn-soft" type="submit">Update password</button></div></form>' +
                '<div><form id="secForm">' + toggleRow('twofa', 'Two-step verification', 'Ask for a code when signing in on a new device', u.twofa) + '</form><h4 class="mini-h">Active sessions</h4><div class="sess"><i class="fa-solid fa-laptop"></i><span><b>This device</b><small>Dhaka, BD · Active now</small></span><span class="badge ok">Current</span></div><div class="sess"><i class="fa-solid fa-mobile-screen"></i><span><b>Phone · Chrome</b><small>Dhaka, BD · Yesterday</small></span><button class="btn btn-ghost btn-sm" data-action="signoutOthers">Sign out</button></div></div></div></section>'
                : '<section class="panel"><div class="alert info"><i class="fa-solid fa-lock"></i><span>Security and ownership settings are managed by the account owner (' + esc(a.owner) + ').</span></div></section>') +
            '<section class="panel row-panel"><div><h3>Session</h3><p class="muted-p">Sign out on shared devices when you finish.</p></div><div class="row-actions"><button class="btn btn-ghost" data-action="resetDemo"><i class="fa-solid fa-rotate-left"></i> Reset demo data</button><button class="btn btn-danger-soft" data-action="signOut"><i class="fa-solid fa-right-from-bracket"></i> Sign out</button></div></section>';
    }

    /* ---------- Account switcher ---------- */
    function openSwitcher() {
        var el = openModal({
            title: 'Switch account', sub: 'Data and permissions change with the active account.',
            body: '<div class="pick acct">' + Object.keys(DB.accounts).map(function (k) {
                var a = DB.accounts[k];
                return '<button class="pickc as" data-action="switchTo" data-id="' + k + '"' + (DB.active === k ? ' aria-current="true"' : '') + '><span class="acct-ico ' + a.kind + '"><i class="fa-solid ' + accountIcon(a.kind) + '"></i></span><span><b>' + esc(a.name) + '</b><small>' + accountTypeLabel(a.kind) + ' · your role: ' + esc(a.role) + '</small></span>' + (DB.active === k ? '<i class="fa-solid fa-circle-check on"></i>' : '') + '</button>';
            }).join('') + '</div><div class="privacy-tip"><i class="fa-solid fa-shield-halved"></i><span>Switching is not just a visual change. Everything you see — shipments, contacts, billing — is limited to the selected account and your role in it.</span></div>'
        });
    }
    function switchTo(k) {
        if (!DB.accounts[k] || k === DB.active) { closeModal(); return; }
        DB.active = k; wiz = null; saveWiz(); filterState = { status: 'all', q: '' }; docFilter = 'all'; save(); closeModal(); toastOrFlash('Now using ' + A().name + ' (' + A().role + ')', 'ok', 'dashboard'); go('dashboard', true);
    }

    /* =====================================================================
       RENDER, ROUTER, EVENTS
       ===================================================================== */
    function vAccountDashboard() {
        var html = vDashboard();
        if (A().kind !== 'corporate') return html;
        var c = A(), branches = c.branches || [], departments = c.departments || [], credit = c.credit || { limit: 0, used: 0, approved: false };
        var available = Math.max(0, Number(credit.limit || 0) - Number(credit.used || 0));
        return html + '<section class="card corp-workspace" aria-labelledby="corpWorkspaceTitle">' +
            '<div class="corp-head"><div><span class="corp-eyebrow"><i class="fa-solid fa-building-shield"></i> CORPORATE WORKSPACE</span>' +
            '<h2 id="corpWorkspaceTitle">Organization at a glance</h2><p>Manage your organization with account-scoped access.</p></div>' +
            '<span class="corp-status">' + (credit.approved ? 'Credit approved' : 'Credit approval required') + '</span></div>' +
            '<div class="corp-metrics"><div><span>Branches</span><strong>' + branches.length + '</strong></div>' +
            '<div><span>Departments</span><strong>' + departments.length + '</strong></div>' +
            '<div><span>Credit limit</span><strong>' + money(credit.limit) + '</strong></div>' +
            '<div><span>Available credit</span><strong>' + money(available) + '</strong></div></div>' +
            '<div class="corp-lower"><div><h3>Branches</h3><div class="corp-branch-list">' + branches.map(function (b) {
                return '<div class="corp-branch"><span class="corp-branch-icon"><i class="fa-solid fa-location-dot"></i></span><span><b>' + esc(b.name) + '</b><small>' + esc(b.city) + ' · ' + esc(b.users) + ' team members</small></span></div>';
            }).join('') + '</div></div><div><h3>Corporate controls</h3><div class="corp-actions">' +
            '<a href="' + pageUrl('family') + '" data-nav="family"><i class="fa-solid fa-users"></i><span><b>Users & roles</b><small>Manage authorized team access</small></span><i class="fa-solid fa-chevron-right"></i></a>' +
            '<a href="' + pageUrl('quotes') + '" data-nav="quotes"><i class="fa-solid fa-file-invoice-dollar"></i><span><b>Business quotes</b><small>Review shipping quotes and bookings</small></span><i class="fa-solid fa-chevron-right"></i></a>' +
            '<a href="' + pageUrl('billing') + '" data-nav="billing"><i class="fa-solid fa-wallet"></i><span><b>Billing & credit</b><small>Invoices and payment status</small></span><i class="fa-solid fa-chevron-right"></i></a>' +
            '<a href="' + pageUrl('documents') + '" data-nav="documents"><i class="fa-solid fa-folder-open"></i><span><b>Commercial documents</b><small>Access authorized shipment files</small></span><i class="fa-solid fa-chevron-right"></i></a>' +
            '</div><p class="corp-note"><i class="fa-solid fa-shield-halved"></i> Credit facilities, branch restrictions and role permissions require server-side approval and enforcement.</p></div></div></section>';
    }

    var VIEWS = { dashboard: vAccountDashboard, shipments: vShipments, tracking: vTracking, create: vCreate, quotes: vQuotes, contacts: vContacts, family: vFamily, documents: vDocuments, billing: vBilling, notifications: vNotifications, activity: vActivity, support: vSupport, profile: vProfile };

    function updateChrome() {
        var a = A(), u = a.user, nav = '';
        NAV.forEach(function (n) {
            var ok = !n.perm || can(n.perm), lbl = isBiz() && n.alt ? n.alt : n.label, extra = '';
            if (A().kind === 'corporate' && n.id === 'family') lbl = 'Organization & team';
            if (A().kind === 'corporate' && n.id === 'contacts') lbl = 'Business contacts';
            if (n.count) extra = '<span class="nav-count">' + a.shipments.filter(function (s) { return s.status !== 'delivered'; }).length + '</span>';
            if (n.badge && unreadCount()) extra = '<span class="nav-count hot">' + unreadCount() + '</span>';
            if (!ok) extra = '<i class="fa-solid fa-lock nav-lock" aria-label="Not available for your role"></i>';
            nav += '<a href="' + pageUrl(n.id) + '" data-nav="' + n.id + '" class="' + (route === n.id ? 'active' : '') + (ok ? '' : ' dim') + '"' + (route === n.id ? ' aria-current="page"' : '') + '><i class="fa-solid ' + n.icon + '"></i><span>' + esc(lbl) + '</span>' + extra + '</a>';
        });
        $('#sideNav').innerHTML = nav;
        $('#acctName').textContent = a.name; $('#acctRole').textContent = accountTypeLabel(a.kind) + ' · ' + a.role;
        $('#acctIco').className = 'acct-ico ' + a.kind; $('#acctIco').innerHTML = '<i class="fa-solid ' + accountIcon(a.kind) + '"></i>';
        var subTxt = a.kind === 'personal' ? 'Personal customer' : a.name;
        var av = $('#meAvatar'), avKey = initials(u.name) + '|' + userPhoto(u);
        if (av && av.dataset.k !== avKey) { av.innerHTML = userAvatarInner(u); av.dataset.k = avKey; }
        $('#meName').textContent = u.name; $('#meSub').textContent = subTxt;
        $('#pmName').textContent = u.name; $('#pmSub').textContent = subTxt;
        var b = $('#bellDot'), c = unreadCount(); b.textContent = c > 9 ? '9+' : c; b.hidden = !c;
        $$('.tabbar [data-nav]').forEach(function (t) { t.classList.toggle('on', t.dataset.nav === route); });
        $('#crumbTitle').textContent = (isBiz() && (NAV.filter(function (n) { return n.id === route; })[0] || {}).alt) || TITLES[route] || 'Dashboard';
        document.title = (TITLES[route] || 'Dashboard') + ' | JP Express Customer Portal';
    }
    function render() {
        updateChrome();
        viewEl.innerHTML = (VIEWS[route] || vDashboard)();
        viewEl.classList.add('view-in');
        startHero();
        var se = $('#shipSearch'); if (se) se.addEventListener('input', function () { filterState.q = se.value; var l = $('#shipList'); if (l) l.innerHTML = shipListHtml(); });
    }
    function go(r, force, params) {
        if (!VIEWS[r]) r = 'dashboard';
        var query = '';
        if (params) {
            var qs = Object.keys(params).filter(function (k) { return params[k] != null && params[k] !== ''; })
                .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
            if (qs) query = '?' + qs;
        }
        if (r !== route || query) {
            closeNav();
            location.href = pageUrl(r, query);
            return;
        }
        closeNav();
        viewEl.classList.remove('view-in');
        void viewEl.offsetWidth; /* force reflow to restart animation */
        render();
        if (force) { window.scrollTo({ top: 0, behavior: 'auto' }); viewEl.focus({ preventScroll: true }); }
    }

    var ACTIONS = {
        openNav: openNav, closeNav: closeNav, closeModal: closeModal, openSwitcher: openSwitcher, toggleProfile: toggleProfile,
        switchTo: function (el) { switchTo(el.dataset.id); },
        statGo: function (el) { filterState.status = el.dataset.f || 'all'; filterState.q = ''; go(el.dataset.go, false, el.dataset.go === 'shipments' && el.dataset.f && el.dataset.f !== 'all' ? { status: el.dataset.f } : null); },
        filter: function (el) { filterState.status = el.dataset.f; render(); },
        clearFilters: function () { filterState = { status: 'all', q: '' }; render(); },
        trackShip: function (el) { closeModal(); if (route === 'tracking') { var i = $('#trackInput'); if (i) i.value = el.dataset.id; showTrack(el.dataset.id); } else { go('tracking', true, { id: el.dataset.id }); } },
        copy: function (el) { try { navigator.clipboard.writeText(el.dataset.text); toast('Copied ' + el.dataset.text, 'ok'); } catch (e) { toast('Copy is not available on this device.'); } },
        download: function (el) { toast('Demo: “' + el.dataset.name + '” will download once secure document storage is connected.'); },
        repeat: function (el) { repeatShip(el.dataset.id); },
        supportFor: function (el) { closeModal(); if (!can('support')) { toast('Your role cannot contact support.', 'bad'); return; } ticketModal(el.dataset.id); },
        wizNext: wizNext, wizConfirm: wizConfirm, wizQuote: wizQuote,
        wizGoto: function (el) { readWiz(); wiz.step = parseInt(el.dataset.step, 10) || 1; saveWiz(); render(); window.scrollTo(0, 0); },
        pickSize: function (el) {
            readWiz();
            var s = curSizes()[parseInt(el.dataset.i, 10)], du = D_UNIT[wiz.dUnit] || 1, on = el.classList.contains('is-sel');
            ['l', 'w', 'h'].forEach(function (k, j) { var i = $('#f_' + k); if (i) i.value = on ? '' : r1(s.d[j] / du); });
            wizLive();
        },
        wizBack: function () { readWiz(); wiz.step = Math.max(1, wiz.step - 1); saveWiz(); render(); window.scrollTo(0, 0); },
        wizCancel: function () { wiz = null; saveWiz(); go('dashboard'); },
        pcs: function (el) { var i = $('#f_pcs'); if (!i) return; i.value = Math.min(999, Math.max(1, (parseInt(i.value, 10) || 1) + parseInt(el.dataset.step, 10))); wizLive(); },
        acceptQuote: function (el) { acceptQuote(el.dataset.id); }, requote: function (el) { requote(el.dataset.id); },
        ctab: function (el) { contactTab = el.dataset.t; render(); },
        addContact: function (el) { if (!can('contacts')) { toast('Your role cannot manage contacts.', 'bad'); return; } if (el.dataset.wiz) readWiz(); contactModal(el.dataset.type, null, !!el.dataset.wiz); },
        editContact: function (el) { contactModal(el.dataset.type, el.dataset.id); },
        defContact: function (el) { var l = el.dataset.type === 'sender' ? A().senders : A().receivers; l.forEach(function (c) { c.def = c.id === el.dataset.id; }); save(); toast('Default updated.', 'ok'); render(); },
        delContact: function (el) { deleteContact(el.dataset.type, el.dataset.id); },
        shipWith: function (el) { wiz = newWiz(); if (el.dataset.type === 'sender') wiz.sender = el.dataset.id; else wiz.receiver = el.dataset.id; saveWiz(); go('create'); },
        inviteMember: function () { memberModal(); }, editMember: function (el) { memberModal(el.dataset.id); },
        toggleMember: function (el) { var m = byId(A().members, el.dataset.id); m.status = m.status === 'suspended' ? 'active' : 'suspended'; save(); sync('members/' + m.id, m); toast(m.name + (m.status === 'suspended' ? ' is suspended. History is kept.' : ' is active again.')); render(); },
        removeMember: function (el) { var a = A(), m = byId(a.members, el.dataset.id); confirmBox({ title: 'Remove ' + m.name + '?', text: 'They lose access immediately. Shipments and records they created stay in the account.', ok: 'Remove member', danger: true, onOk: function () { a.members.splice(a.members.indexOf(m), 1); save(); sync('members/remove', { id: m.id }); toast('Member removed.'); render(); } }); },
        docFilter: function (el) { docFilter = el.dataset.t; render(); }, uploadDoc: uploadModal,
        pay: function (el) { payModal(el.dataset.id); },
        readNotif: function (el) { var n = byId(A().notifications, el.dataset.id); if (n) { n.unread = false; save(); render(); } },
        readAll: function () { A().notifications.forEach(function (n) { n.unread = false; }); save(); toast('All caught up.', 'ok'); render(); },
        newTicket: function () { ticketModal(); }, openTicket: function (el) { viewTicket(el.dataset.id); },
        signoutOthers: function () { toast('Other sessions signed out.', 'ok'); },
        photoPick: function () { var i = $('#photoInput'); if (i) i.click(); },
        photoRemove: function () {
            confirmBox({
                title: 'Remove profile photo?', text: 'Your initials will be shown instead. You can add a new photo anytime.', ok: 'Remove', danger: true,
                onOk: function () { A().user.photo = ''; normalize(); save(); sync('profile/photo', { photo: null }); toast('Profile photo removed.'); render(); }
            });
        },
        signOut: function () {
            try { localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(WIZ_KEY); sessionStorage.removeItem(FLASH_KEY); } catch (e) { }
            location.href = ROOT + 'login.html';
        },
        resetDemo: function () { confirmBox({ title: 'Reset demo data?', text: 'This restores the original sample data in this browser.', ok: 'Reset', onOk: function () { DB = seed(); normalize(); wiz = null; saveWiz(); save(); toastOrFlash('Demo data restored.', 'ok', 'dashboard'); go('dashboard', true); } }); }
    };

    document.addEventListener('click', function (e) {
        var ship = e.target.closest('[data-open-ship]');
        if (ship) { e.preventDefault(); openShipment(ship.dataset.openShip); return; }
        var act = e.target.closest('[data-action]');
        if (act && ACTIONS[act.dataset.action]) { e.preventDefault(); ACTIONS[act.dataset.action](act, e); }
        var nav = e.target.closest('[data-nav]');
        if (nav) {
            if (nav.tagName === 'A' && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) return;
            e.preventDefault();
            go(nav.dataset.nav);
        }
    });
    document.addEventListener('submit', function (e) {
        var f = e.target;
        if (f.id === 'trackForm') { e.preventDefault(); showTrack($('#trackInput').value); }
        else if (f.id === 'topSearch') { e.preventDefault(); var v = $('#topSearchInput').value.trim(); if (!v) return; if (findShip(v)) { openShipment(v); $('#topSearchInput').value = ''; } else toast('No shipment “' + v + '” in this account.', 'bad'); }
        else if (f.id === 'pForm') {
            e.preventDefault(); var d = formData(f), bad = false;
            setErr(f, 'name', d.name.length < 2 ? 'Enter your full name.' : ''); setErr(f, 'email', EMAIL.test(d.email) ? '' : 'Enter a valid email.'); setErr(f, 'phone', phoneOk(d.phone) ? '' : 'Enter a valid phone number.');
            setErr(f, 'address', d.address && d.address.length < 5 ? 'Enter a complete address, or leave it empty.' : '');
            if (d.name.length < 2 || !EMAIL.test(d.email) || !phoneOk(d.phone) || (d.address && d.address.length < 5)) { var fb = firstBad(f); if (fb) fb.focus(); return; }
            Object.assign(DB.accounts.personal.user, { name: d.name, email: d.email, phone: d.phone, country: d.country, address: d.address }); normalize(); save(); sync('profile', d); toast('Profile saved.', 'ok'); render();
        } else if (f.id === 'pwForm') {
            e.preventDefault(); var p = formData(f), b2 = false;
            setErr(f, 'cur', p.cur ? '' : 'Enter your current password.'); var pm = p.pw.length < 8 ? 'Use at least 8 characters.' : (!/[A-Za-z]/.test(p.pw) || !/\d/.test(p.pw)) ? 'Use letters and numbers.' : ''; setErr(f, 'pw', pm);
            setErr(f, 'pw2', p.pw2 !== p.pw ? 'Passwords do not match.' : '');
            if (!p.cur || pm || p.pw2 !== p.pw) { var fb2 = firstBad(f); if (fb2) fb2.focus(); return; }
            sync('password', {}); f.reset(); toast('Password updated (demo).', 'ok');
        }
    });
    document.addEventListener('change', function (e) {
        var t = e.target;
        if (t.closest('#nForm')) { var u = A().user; u.prefs = u.prefs || {}; u.prefs[t.name] = t.checked; save(); sync('prefs', u.prefs); toast('Preferences saved.', 'ok'); }
        if (t.closest('#secForm')) { A().user.twofa = t.checked; save(); toast('Two-step verification ' + (t.checked ? 'on' : 'off') + ' (demo).'); }
        if (t.closest('#wizForm') && wiz && wiz.step === 3 && (t.name === 'service' || t.name === 'courier')) { readWiz(); wizInfo(); }
        if (t.closest('#wizForm') && wiz && wiz.step === 2 && (t.name === 'kind' || t.name === 'service')) { var sy = window.scrollY; readWiz(); render(); window.scrollTo(0, sy); }
        if (t.closest('#wizForm') && wiz && wiz.step === 1 && (t.name === 'sender' || t.name === 'receiver')) { readWiz(); var rb = $('#wzRoute'); if (rb) rb.innerHTML = routeBoxHtml(); }
        if (t.closest('#wizForm') && wiz && wiz.step === 2 && t.name === 'dUnit') {
            var pu = D_UNIT[wiz.dUnit] || 1; readWiz(); var nu = D_UNIT[wiz.dUnit] || 1;
            ['l', 'w', 'h'].forEach(function (k) { var i = $('#f_' + k), n = parseFloat(i && i.value); if (n > 0) i.value = r1(n * pu / nu); });
            var sg = $('#wzSizes'); if (sg) sg.innerHTML = sizesBoxHtml(); wizLive();
        }
        if (t.id === 'f_pickup' && t.closest('#wizForm')) { var wn = $('#wzWhen'); if (wn) wn.hidden = !t.checked; }
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target.closest && e.target.closest('#wizForm') && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); if (wiz && wiz.step < 4) wizNext(); }
    });

    document.addEventListener('input', function (e) {
        if (wiz && wiz.step === 2 && e.target.closest && e.target.closest('#wizForm')) wizLive();
    });

    document.addEventListener('click', function (e) {
        if (!$('#profileWrap')) return;
        if (!e.target.closest('#profileWrap') || e.target.closest('.pm-item')) closeProfile();
    });
    (function () {
        var w = $('#profileWrap');
        if (w) w.addEventListener('mouseleave', function () { w.classList.remove('shut'); });
    })();

    function normalize() { var p = DB.accounts.personal; if (DB.accounts.business) DB.accounts.business.user = p.user; }
    normalize();
    route = detectPage();
    if (!VIEWS[route]) route = 'dashboard';
    var urlParams = new URLSearchParams(location.search);
    if (route === 'shipments') {
        var qs = urlParams.get('status');
        if (['all', 'active', 'transit', 'pending', 'delivered'].indexOf(qs) > -1) filterState.status = qs;
    }
    render();
    if (route === 'tracking') {
        var trackId = urlParams.get('id');
        if (trackId) {
            var ti = $('#trackInput');
            if (ti) ti.value = trackId;
            showTrack(trackId);
        }
    }
    var flash = popFlash();
    if (flash) {
        if (flash.toast) toast(flash.toast.msg, flash.toast.tone);
        if (flash.bookingModal) showBookingModal(flash.bookingModal.id, flash.bookingModal.inv);
    }
})();





/* =====================================================================
   DELIVERY RECORD CARD — "Our delivery record on this route"
   Auto-inserts under the shipment summary on the Track screen.
   Data: JP_DELIVERY_HISTORY (js/data.js)
   ===================================================================== */
(function () {
    "use strict";

    var ALIAS = {
        usa: "united states", us: "united states", america: "united states", "united states of america": "united states",
        uk: "united kingdom", england: "united kingdom", britain: "united kingdom", "great britain": "united kingdom",
        uae: "united arab emirates", emirates: "united arab emirates",
        ksa: "saudi arabia", korea: "south korea"
    };

    function esc(s) {
        return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }
    function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim(); }
    function fmt(n) { return Number(n).toLocaleString("en-US"); }

    /* 310 -> "300+", 150 -> "150+", 9 -> "9" (never overstates) */
    function floorPlus(n) {
        var step = n >= 1000 ? 100 : n >= 100 ? 50 : n >= 20 ? 10 : 1;
        return fmt(Math.floor(n / step) * step) + (step > 1 ? "+" : "");
    }

    function history() {
        var h = typeof JP_DELIVERY_HISTORY !== "undefined" ? JP_DELIVERY_HISTORY : null;
        return h && Array.isArray(h.countries) ? h : null;
    }

    /* "Dubai, UAE" / "New York, USA" -> country row */
    function find(text) {
        var H = history();
        if (!H || !text) return null;
        var parts = String(text).split(",").map(norm).filter(Boolean), hit = null;
        for (var i = parts.length - 1; i >= 0 && !hit; i--) {
            var key = ALIAS[parts[i]] || parts[i];
            for (var k = 0; k < H.countries.length; k++) {
                if (norm(H.countries[k].n) === key) { hit = H.countries[k]; break; }
            }
        }
        return hit;
    }

    function lastDelivery(code) {
        var H = history(), list = (H && H.recent) || [];
        for (var i = 0; i < list.length; i++) if (list[i].c === code) return list[i].date || "";
        return "";
    }

    function html(text, opts) {
        opts = opts || {};
        var c = find(text);
        if (!c) return "";

        var delivered = Number(c.count) || 0, proc = Number(c.processing) || 0;
        var last = lastDelivery(c.c), items = [];
        if (proc > 0) items.push(["is-go", "fa-truck-fast", fmt(proc), "Processing now"]);
        if (delivered > 0) items.push(["is-ok", "fa-circle-check", floorPlus(delivered), "Delivered"]);
        if (last) items.push(["", "fa-calendar-check", last.split(" ").slice(0, 2).join(" "), "Last delivery"]);
        if (!items.length) return "";

        var line = [];
        if (proc > 0) line.push(fmt(proc) + (proc === 1 ? " parcel" : " parcels") + " processing");
        if (delivered > 0) line.push(floorPlus(delivered) + " delivered");

        var note = opts.reassure
            ? "Your shipment needs attention, but this route is active. We regularly clear and deliver parcels to " + c.n + "."
            : "Parcels to " + c.n + " are processed and delivered every week.";

        return '<div class="jcs" role="status">' +
            '<div class="jcs-head"><img src="https://flagcdn.com/w80/' + esc(c.c) + '.png" width="42" height="29" alt="" loading="lazy">' +
            '<div class="jcs-title"><strong>Bangladesh \u2192 ' + esc(c.n) + '</strong><small>Our delivery record on this route</small></div>' +
            '<span class="jcs-live"><i aria-hidden="true"></i>' + (proc > 0 ? "Active route" : "Proven route") + '</span></div>' +
            '<div class="jcs-grid" style="--jcs-cols:' + items.length + '">' + items.map(function (x) {
                return '<div class="jcs-item ' + x[0] + '"><i class="fa-solid ' + x[1] + '" aria-hidden="true"></i><b>' + esc(x[2]) + '</b><span>' + x[3] + '</span></div>';
            }).join("") + '</div>' +
            '<p class="jcs-line"><strong>' + esc(c.n) + ':</strong> ' + line.join(" \u00b7 ") + '</p>' +
            '<p class="jcs-note">' + esc(note) + '</p></div>';
    }

    /* read "Destination" from the Shipment details list on the result */
    function destFrom(root) {
        var rows = root.querySelectorAll(".pt-kv li");
        for (var i = 0; i < rows.length; i++) {
            var label = rows[i].querySelector("span"), val = rows[i].querySelector("strong");
            if (label && val && /destination/i.test(label.textContent)) return val.textContent.trim();
        }
        return "";
    }

    var host = document.getElementById("view"), raf = 0;
    if (!host) return;

    function sync() {
        raf = 0;
        var sum = host.querySelector(".pt-main .pt-summary");
        var old = host.querySelector(".jcs");
        if (!sum) { if (old) old.remove(); return; }

        var dest = destFrom(host), bad = sum.classList.contains("is-bad");
        var key = dest + "|" + bad;

        /* already correct -> do nothing (prevents loops) */
        if (old && old.getAttribute("data-key") === key && old.previousElementSibling === sum) return;
        if (old) old.remove();

        var markup = html(dest, { reassure: bad });
        if (!markup) return;
        var tmp = document.createElement("div");
        tmp.innerHTML = markup;
        var el = tmp.firstChild;
        el.setAttribute("data-key", key);
        sum.insertAdjacentElement("afterend", el);
    }

    function schedule() { if (!raf) raf = requestAnimationFrame(sync); }

    new MutationObserver(schedule).observe(host, { childList: true, subtree: true });
    window.addEventListener("hashchange", schedule);
    schedule();

    /* optional: use it manually inside your own render code */
    window.JPPortalDelivery = { find: find, html: html };
})();