const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8').replace(/\r\n/g, '\n');
const events = JSON.parse(fs.readFileSync(path.join(root, 'events.json'), 'utf8'));

function loadFunction(context, name) {
    const start = source.search(new RegExp(`^(?:async )?function ${name}\\(|^window\\.${name} = `, 'm'));
    assert.notEqual(start, -1, `Missing ${name}`);
    const end = source.indexOf('\n}', start) + 2;
    vm.runInContext(source.slice(start, end), context);
}

function setup(day = 'All', data = events) {
    const markers = {
        layers: [],
        clearLayers() { this.layers = []; },
        addLayer(layer) { this.layers.push(layer); },
        eachLayer(callback) { this.layers.forEach(callback); }
    };
    const routes = {
        layers: [],
        clearLayers() { this.layers = []; }
    };
    const map = {
        fitBounds(points, options) { this.bounds = points; this.options = options; },
        setView(point, zoom) { this.center = point; this.zoom = zoom; },
        invalidateSize() {},
        stop() {},
        once(_event, callback) { this.moveEnd = callback; },
        flyTo(point, zoom) { this.center = point; this.zoom = zoom; }
    };
    const context = vm.createContext({
        allEvents: data,
        currentDayFilter: day,
        currentLumaFilter: 'All',
        currentSearchQuery: '',
        scheduleMap: map,
        scheduleMarkersLayer: markers,
        scheduleRouteLayer: routes,
        highlightEventCard() {},
        formatTime: (time) => time,
        formatDate: (date) => date,
        URL,
        window: {
            L: {
                latLngBounds: (points) => points,
                divIcon: (options) => options,
                marker: (point, options) => ({
                    point, options,
                    bindPopup(html, options) { this.popup = html; this.popupOptions = options; return this; },
                    on() { return this; },
                    openPopup() { this.open = true; }
                }),
                polyline: (points, options) => ({
                    points, options,
                    addTo(layer) { layer.layers.push(this); }
                })
            }
        }
    });
    for (const name of [
        'escapeHTML', 'isValidCheckpointCoords', 'parseCoordinates', 'getEventCategoryColor',
        'getFilteredScheduleEvents', 'fitScheduleMapToBounds', 'getSafeExternalUrl', 'isRideWithGpsUrl',
        'getSpectatorHub', 'formatEventDateRange', 'formatTimeRange', 'matchesCategoryFilter',
        'isTourVillageEvent', 'renderTourVillageBadge',
        'getBrandLogoPath', 'renderBrandLogo', 'createMapPinIcon', 'getMapPopupOptions',
        'buildSchedulePopup', 'updateScheduleMapMarkers'
    ]) loadFunction(context, name);
    return { context, map, markers, routes };
}

test('schedule contains the retained stages and announcements with valid event fields', () => {
    const expected = [
        ...Array.from({ length: 6 }, (_, i) => `2027-men-${i + 1}`),
        ...Array.from({ length: 3 }, (_, i) => `2027-women-${i + 1}`),
        '2027-oceania-tt', '2027-oceania-rr', '2027-psl-sakickit-crit',
        '2027-auscycling-group-rides', '2027-oakley-carpark-climb',
        '2027-health-partners-family-ride', '2027-opening-concert',
        '2027-gumeracha-festival', 'hub-the-road-pedla-2027',
        '2027-pedla-ride-1-nortacute', '2027-pedla-ride-2-corkscrew',
        '2027-pedla-ride-3-belair-2-beach', '2027-pedla-ride-4-llcc-lofty',
        '2027-pedla-ride-5-beach-loop', '2027-pedla-quoc-tshirt-press',
        '2027-pedla-speaker-dave-mckenzie', '2027-pedla-speaker-claudia-marcks',
        '2027-pedla-speaker-quoc-pham', '2027-pedla-speaker-max-gawn', '2027-pedla-closing-party',
        '2027-winspace-mood-infusion-meridian-group-ride', '2027-womens-social-spin',
        '2027-sliders-skid-sesh', '2027-detour-checkpoint-challenge', '2027-golden-gravtime',
        '2027-mood-mixed-terrain-ride', 'hub-the-detour-2027',
        '2027-trackhouse-daily-ride-beach', '2027-trackhouse-daily-ride-barossa',
        '2027-trackhouse-daily-ride-gorge', '2027-trackhouse-daily-ride-norton',
        '2027-trackhouse-daily-ride-willunga', '2027-trackhouse-daily-ride-stirling',
        '2027-trackhouse-port-adelaide-nightshift', '2027-trackhouse-classic',
        '2027-trackhouse-roller-frenzy',
        '2027-maap-specialized-adl27-ride-1-windy-point',
        '2027-maap-specialized-adl27-ride-2-corkscrew',
        '2027-maap-specialized-adl27-ride-3-greenhill-norton',
        '2027-maap-specialized-adl27-ride-4-norton-montacute',
        '2027-maap-specialized-adl27-ride-5-willunga-pilgrimage',
        '2027-specialized-tarmac-sl9-test-ride'
    ];
    assert.deepEqual(events.map((event) => event.id).sort(), expected.sort());
    const { context } = setup();
    events.forEach((event) => {
        for (const field of ['category', 'type', 'date', 'location', 'coords', 'description']) {
            assert.ok(typeof event[field] === 'string' && event[field].trim(), `${event.id}: ${field}`);
        }
        assert.match(event.date, /^\d{4}-\d{2}-\d{2}$/, event.id);
        assert.match(event.start_time, /^(?:[01]\d|2[0-3]):[0-5]\d$|^$/, event.id);
        assert.ok(Array.isArray(event.tags) && event.tags.length > 0 && event.tags.every((tag) => typeof tag === 'string' && tag.trim()), event.id);
        assert.ok(context.parseCoordinates(event.coords), event.id);
    });
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    events.forEach((event) => assert.ok(html.includes(`applyDayFilter('${event.date}', this)`)));
});

test('All Days shows only hubs and clears focused routes', () => {
    const { context, markers, routes, map } = setup('2027-01-20');
    context.updateScheduleMapMarkers();
    assert.equal(routes.layers.length, 1);
    context.currentDayFilter = 'All';
    context.updateScheduleMapMarkers();
    assert.equal(markers.layers.length, events.length);
    assert.equal(routes.layers.length, 0);
    assert.equal(map.options.maxZoom, 13);
    assert.deepEqual(Array.from(map.options.padding), [35, 35]);
});

test('focused day includes typed checkpoints, finish, passes and route', () => {
    const { context, markers, routes, map } = setup('2027-01-20');
    context.updateScheduleMapMarkers();
    const starts = context.getFilteredScheduleEvents().length;
    const checkpoints = events.find((event) => event.id === '2027-men-2').checkpoints.length;
    assert.equal(markers.layers.length, starts + checkpoints);
    assert.equal(routes.layers.length, 1);
    assert.equal(routes.layers[0].points.length, 5);
    for (const type of ['kom', 'sprint', 'feed', 'finish']) {
        assert.ok(markers.layers.some((marker) => marker.options.icon.html.includes(`pin-${type}`)));
    }
    assert.ok(markers.layers[1].popup.includes('Passes: 10:51, 12:01, 13:11'));
    assert.equal(map.bounds.length, starts + checkpoints);
});

test('untyped Stage 1 checkpoints retain KOM and sprint semantics', () => {
    const { context, markers, routes } = setup('2027-01-19');
    context.updateScheduleMapMarkers();
    assert.ok(markers.layers.some((marker) => marker.options.icon.html.includes('pin-kom')));
    assert.ok(markers.layers.some((marker) => marker.options.icon.html.includes('pin-sprint')));
    assert.equal(routes.layers.length, 1);
    assert.equal(routes.layers[0].points.length, 5);
});

test('shared race days draw separate routes without cross-event connections', () => {
    const { context, routes } = setup('2027-01-22');
    context.updateScheduleMapMarkers();
    assert.equal(routes.layers.length, 2);
    assert.deepEqual(routes.layers.map((route) => route.points.length), [7, 7]);
});

test('focused social event keeps its category and list popup without a race route', () => {
    const { context, markers, routes } = setup('2027-01-16');
    context.updateScheduleMapMarkers();
    // Concert + Oceania road race pins, plus the road race's gravel, summit and Echelon Club hub checkpoints.
    assert.equal(markers.layers.length, 5);
    assert.equal(routes.layers.length, 1);
    const concert = markers.layers.find((marker) => marker.eventId === '2027-opening-concert');
    assert.match(concert.options.icon.html, /pin-tour-village/);
    assert.match(concert.options.icon.html, /fa-tents/);
    assert.match(concert.popup, /fa-beer-mug-empty/);
    assert.ok(concert.popup.includes('View in List'));
});

test('Tour Village pins keep organizer branding in popups and do not classify incidental route mentions', () => {
    const { context, markers } = setup('2027-01-19');
    context.updateScheduleMapMarkers();
    const ride = markers.layers.find((marker) => marker.eventId === '2027-winspace-mood-infusion-meridian-group-ride');
    assert.match(ride.options.icon.html, /pin-tour-village/);
    assert.match(ride.options.icon.html, /fa-tents/);
    assert.doesNotMatch(ride.options.icon.html, /<img/);
    assert.match(ride.popup, /icons\/winspace\.avif/);
    assert.match(ride.popup, /tour-village-badge/);
    assert.match(ride.popup, /07:00–~08:30/);
    assert.doesNotMatch(ride.popup, /icons\/mood\.jpeg/);
    assert.equal(context.formatTimeRange('07:00', '08:30'), '07:00–08:30');
    assert.equal(context.formatTimeRange('07:00', '', true), '07:00');
    for (const venue of [
        { name: 'City of Adelaide Tour Village' },
        { location: 'TDU Village, Victoria Square' },
        { address: 'Victoria Square / Tarntanyangga' }
    ]) assert.equal(context.isTourVillageEvent(venue), true);
    assert.equal(context.isTourVillageEvent({
        title: 'Coffee ride', location: '63 Light Square', description: 'Passing Tour Village, Victoria Square'
    }), false);
    assert.equal(context.isTourVillageEvent(null), false);
});

test('Pedla events filter by category and all days of the clubhouse, including map pins', () => {
    const { context, markers } = setup('2027-01-21');
    const ids = () => Array.from(context.getFilteredScheduleEvents(), (event) => event.id);
    assert.ok(ids().includes('hub-the-road-pedla-2027'));
    context.currentLumaFilter = '🚴 Group Rides';
    assert.ok(ids().includes('2027-pedla-ride-3-belair-2-beach'));
    assert.ok(!ids().includes('2027-pedla-speaker-quoc-pham'));
    context.updateScheduleMapMarkers();
    assert.ok(markers.layers.some((marker) => marker.eventId === '2027-pedla-ride-3-belair-2-beach'));
    context.currentLumaFilter = '🍻 Beer/Social';
    assert.ok(ids().includes('2027-pedla-speaker-quoc-pham'));
    assert.ok(ids().includes('hub-the-road-pedla-2027'));
    context.currentDayFilter = '2027-01-25';
    assert.ok(!ids().includes('hub-the-road-pedla-2027'));
    assert.equal(context.matchesCategoryFilter({ category: 'Bunchies' }, '🚴 Group Rides'), true);
});

test('Pedla clubhouse and ride popups show date, time range and labelled safe links', () => {
    const { context, markers } = setup('2027-01-21');
    context.updateScheduleMapMarkers();
    const hub = markers.layers.find((marker) => marker.eventId === 'hub-the-road-pedla-2027');
    assert.match(hub.popup, /2027-01-19 – 2027-01-24/);
    assert.match(hub.popup, /06:30–18:00/);
    assert.match(hub.popup, /Event Hub Details/);
    const ride = markers.layers.find((marker) => marker.eventId === '2027-pedla-ride-3-belair-2-beach');
    assert.match(ride.popup, /https:\/\/www\.strava\.com\//);
    assert.match(ride.popup, /Strava Event/);
    const unsafe = context.buildSchedulePopup({ route_url: 'javascript:alert(1)' }, { bg: '#000', label: 'Event' }, 'test');
    assert.ok(!unsafe.includes('javascript:'));
});

test('Pedla cards use the modifier and show the hub date range and route label', () => {
    const { context } = setup();
    Object.assign(context, {
        renderRideWithGpsLink: () => '', getEventRatingVibes: () => '',
        getEventLocations: () => ({ start: '145 Franklin Street', finish: '', hasDistinctFinish: false }),
        isEventCheckedIn: () => false, getStageMapCheckpoints: () => [],
        getEventLifecycleStatus: () => ({ className: 'status-upcoming', label: 'UPCOMING' }),
        getSponsorName: () => '', renderEventHighlights: () => '', renderEventSchedule: () => '',
        renderStageGpxLink: () => ''
    });
    loadFunction(context, 'renderSaveButtonContent');
    loadFunction(context, 'renderRideStatStrip');
    loadFunction(context, 'getEventBrandColorStyle');
    loadFunction(context, 'createEventCardHTML');
    const hub = events.find((event) => event.id === 'hub-the-road-pedla-2027');
    const card = context.createEventCardHTML(hub, hub.id, false);
    assert.equal(events.filter((event) => event.id === hub.id).length, 1);
    assert.equal(hub.location, '145 Franklin Street, Adelaide');
    assert.match(card, /event-card--pedla/);
    assert.match(card, /2027-01-19 – 2027-01-24/);
    assert.match(card, /06:30 - 18:00/);
    assert.match(card, /Event Hub Details/);
    assert.ok(card.indexOf('Event Hub Details') < card.indexOf('card-details-toggle'));
    const stats = context.createEventCardHTML({
        id: 'stats', title: 'Ride', start_time: '07:00', end_time: '09:00',
        distance_km: 55.7, elevation_m: 546, route_url: 'https://example.com/route',
        route_label: 'Route <details>'
    }, 'stats', false);
    assert.match(stats, /<strong>55\.7<\/strong> km/);
    assert.match(stats, /<strong>546<\/strong> m elevation/);
    assert.match(stats, /Route &lt;details&gt;/);
    assert.doesNotMatch(context.createEventCardHTML({ id: 'other', title: 'Other' }, 'other', false), /event-stat/);
    assert.match(context.createEventCardHTML({ id: 'other', title: 'THE ROAD' }, 'other', false), /event-card--pedla/);
    assert.doesNotMatch(context.createEventCardHTML({ id: 'other', title: 'Other' }, 'other', false), /event-card--pedla/);
});

test('Tarmac test ride shows booking, cost and route choices without fixed ride statistics or unconfirmed dates', () => {
    const demos = events.filter((event) => /Test Ride Tarmac SL9/.test(event.title));
    assert.deepEqual(demos.map((event) => event.date), ['2027-01-19']);
    const event = demos[0];
    const { context, markers } = setup(event.date);
    Object.assign(context, {
        renderRideWithGpsLink: () => '', getEventRatingVibes: () => '',
        getEventLocations: (item) => ({ start: item.location, finish: '', hasDistinctFinish: false }),
        isEventCheckedIn: () => false, getStageMapCheckpoints: () => [],
        getEventLifecycleStatus: () => ({ className: 'status-upcoming', label: 'UPCOMING' }),
        getSponsorName: () => '', renderEventSchedule: () => '', renderStageGpxLink: () => '',
        EVENT_HIGHLIGHT_ICONS: {}
    });
    for (const name of ['renderSaveButtonContent', 'renderRideStatStrip', 'getEventBrandColorStyle', 'renderEventHighlights', 'createEventCardHTML']) {
        loadFunction(context, name);
    }
    const card = context.createEventCardHTML(event, event.id, false);
    const [visible, details] = card.split('<details class="card-details-toggle">');
    for (const text of [
        'ADL2027 | Test Ride Tarmac SL9', 'Specialized Australia', '09:00 - 14:00',
        '63 Light Square, Adelaide, SA (ADL27 Pop-Up)', 'From A$25 (bookings required)',
        'Short 40 km / Medium 60 km / Long 80 km', 'your own Adelaide Hills test route',
        '9:00 AM', '2:00 PM', 'helmet, shoes, pedals and ID', 'Book Test Ride (Eventbrite)'
    ]) assert.ok(visible.includes(text), text);
    assert.match(visible, /href="https:\/\/www\.eventbrite\.com\.au\/cc\/adl2027-test-ride-a-specialized-tarmac-sl9-4895065\/"/);
    assert.doesNotMatch(visible, /ride-stat-strip|Climbing|Difficulty|estimated|event-stat/);
    assert.ok(details.includes(context.escapeHTML(event.description)));
    context.updateScheduleMapMarkers();
    const marker = markers.layers.find((item) => item.eventId === event.id);
    assert.match(marker.options.icon.html, /icons\/specialized\.webp/);
    assert.match(marker.popup, /09:00–14:00/);
    context.currentDayFilter = '2027-01-20';
    assert.ok(!context.getFilteredScheduleEvents().some((item) => item.id === event.id));
    const hub = context.createEventCardHTML({
        title: 'Unrelated Hub', type: 'Festival', description: 'Original hub notes.',
        card_summary: 'Do not replace hub notes.'
    }, 'unrelated-hub', false);
    assert.match(hub, /Original hub notes/);
    assert.doesNotMatch(hub, /Do not replace hub notes/);
});

test('Winspace card shows confirmed ride details and ochre cards exclude ordinary rides and race stages', () => {
    const { context } = setup();
    Object.assign(context, {
        renderRideWithGpsLink: () => '', getEventRatingVibes: () => '',
        hasRideDistanceData: () => false,
        isEventCheckedIn: () => false, getStageMapCheckpoints: () => [],
        getEventLifecycleStatus: () => ({ className: 'status-upcoming', label: 'UPCOMING' }),
        getSponsorName: () => '', renderEventHighlights: () => '', renderEventSchedule: () => '',
        renderStageGpxLink: () => ''
    });
    for (const name of [
        'getEventLocations', 'renderSaveButtonContent', 'renderRideStatStrip',
        'getEventBrandColorStyle', 'createEventCardHTML'
    ]) loadFunction(context, name);
    const ride = events.find((event) => event.id === '2027-winspace-mood-infusion-meridian-group-ride');
    const [visible] = context.createEventCardHTML(ride, ride.id, false).split('<details class="card-details-toggle">');
    for (const text of [
        '2027-01-19', '07:00 - ~08:30', '30 km', 'No drop', 'Coffee &amp; pastries',
        'TDU Village, Victoria Square', 'Beach / Grange / Henley area (exact finish unconfirmed)',
        'event-card--festival', 'tour-village-badge'
    ]) assert.ok(visible.includes(text), text);
    assert.equal(ride.elevationM, null);
    assert.ok(!Object.keys(ride).some((key) => /finish.*(?:coords|latitude|longitude|lat|lng)$/i.test(key)));
    for (const [id, isOchre] of [
        ['2027-opening-concert', true],
        ['2027-auscycling-group-rides', true],
        ['2027-gumeracha-festival', true],
        ['hub-the-road-pedla-2027', true],
        ['2027-pedla-ride-1-nortacute', false],
        ['2027-men-1', false],
        ['2027-oceania-tt', false]
    ]) {
        const event = events.find((item) => item.id === id);
        const card = context.createEventCardHTML(event, id, false);
        assert.equal(card.includes('event-card--festival'), isOchre, id);
    }
});

test('Winspace and Specialized logo matching preserves MOOD, MAAP collaborations and explicit overrides', () => {
    const { context } = setup();
    for (const [event, expected] of [
        [{ title: 'Winspace x MOOD x Infusion Network Meridian' }, 'icons/winspace.avif'],
        [{ name: 'Winspace Hub' }, 'icons/winspace.avif'],
        [{ location: 'Winspace pop-up, Adelaide' }, 'icons/winspace.avif'],
        [{ title: 'MOOD mixed terrain ride' }, 'icons/mood.jpeg'],
        [{ title: 'Specialized Australia' }, 'icons/specialized.webp'],
        [{ name: 'Specialized Test Ride' }, 'icons/specialized.webp'],
        [{ address: 'Specialized Australia' }, 'icons/specialized.webp'],
        [{ title: 'MAAP x Specialized' }, 'icons/maap.png'],
        [{ location: 'MAAP x Specialized, 63 Light Square' }, 'icons/maap.png'],
        [{ title: 'Winspace', brand_logo: 'icons/mood.jpeg' }, 'icons/mood.jpeg']
    ]) assert.equal(context.getBrandLogoPath(event), expected);
    for (const brand of ['Winspace', 'Specialized']) {
        const event = { title: brand };
        const pin = context.createMapPinIcon(context.window.L, event, { bg: '#007aff', icon: 'fa-person-biking' });
        assert.match(pin.html, /fa-person-biking/);
        const handler = pin.html.match(/onerror="([^"]+)"/)[1];
        let frameRemoved = false;
        const image = { parentElement: { remove() { frameRemoved = true; } } };
        vm.runInNewContext(`(function () { ${handler} }).call(image)`, { image });
        assert.equal(frameRemoved, true);
        assert.match(context.renderBrandLogo(event), /onerror="this\.remove\(\)"/);
    }
});

test('logo pins use clipped frames, retain fallback icons, and give popups control clearance', () => {
    const { context, markers } = setup();
    context.updateScheduleMapMarkers();
    for (const [id, file] of [
        ['2027-men-1', 'TDUlogo.png'],
        ['2027-trackhouse-port-adelaide-nightshift', 'portadelaidecyclingclub.png'],
        ['2027-psl-sakickit-crit', 'provelosuperleague.png'],
        ['2027-oceania-tt', 'provelosuperleague.png'],
        ['2027-oceania-rr', 'provelosuperleague.png']
    ]) {
        const marker = markers.layers.find((item) => item.eventId === id);
        assert.match(marker.options.icon.html, /<span class="marker-pin-logo-frame"/);
        assert.ok(marker.options.icon.html.includes(`src="icons/${file}"`));
        assert.match(marker.options.icon.html, /onerror="this\.parentElement\.remove\(\)"/);
        assert.match(marker.options.icon.html, /<i class="fas fa-/);
        assert.deepEqual(Array.from(marker.options.icon.iconSize), [40, 40]);
        assert.ok(marker.popup.includes(`src="icons/${file}"`));
        assert.match(marker.popup, /map-popup-header/);
        assert.match(marker.popup, /onerror="this\.remove\(\)"/);
        assert.deepEqual(Array.from(marker.popupOptions.autoPanPaddingTopLeft), [16, 112]);
    }
    const club = 'icons/portadelaidecyclingclub.png';
    assert.equal(context.getBrandLogoPath({ title: 'Port Adelaide NightShift' }), club);
    assert.equal(context.getBrandLogoPath({ name: 'Port Adelaide Cycling Club Ride' }), club);
    assert.ok(fs.existsSync(path.join(root, club)));
    assert.ok(fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8').includes(`'./${club}'`));
    for (const event of [{ title: 'Unknown Ride' }, { brand_logo: 'icons/../invalid.png' }]) {
        const icon = context.createMapPinIcon(context.window.L, event, { bg: '#007aff', icon: 'fa-person-biking' });
        assert.doesNotMatch(icon.html, /<img|marker-pin-logo-frame/);
        assert.match(icon.html, /fa-person-biking/);
        assert.deepEqual(Array.from(icon.iconSize), [32, 32]);
    }
});

test('ProVelo branding matches event and venue aliases without changing unrelated or explicit logos', () => {
    const { context } = setup();
    const logo = 'icons/provelosuperleague.png';
    for (const event of [
        { title: 'Hertz ProVelo Super League' },
        { name: 'Adelaide City Criterium' },
        { location: 'ProVelo Super League Village' },
        { address: 'Adelaide City Criterium, Adelaide' }
    ]) {
        assert.equal(context.getBrandLogoPath(event), logo);
    }
    assert.equal(context.getBrandLogoPath({ title: 'ProVelo', brand_logo: 'icons/TDUlogo.png' }), 'icons/TDUlogo.png');
    assert.equal(context.getBrandLogoPath({ title: 'Community Criterium' }), '');
    assert.equal(context.getBrandLogoPath({ title: 'Unknown Ride', description: 'Passing the ProVelo village' }), '');
    assert.ok(fs.existsSync(path.join(root, logo)));
    assert.ok(fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8').includes(`'./${logo}'`));
});

test('pin images adapt to wide aspect ratios without applying pin layout to popup badges', () => {
    const { context } = setup();
    const event = { brand_logo: 'icons/portadelaidecyclingclub.png' };
    const pin = context.renderBrandLogo(event, true);
    const handler = pin.match(/onload="([^"]+)"/)[1];
    for (const [width, height, expected] of [[300, 120, true], [447, 447, false], [150, 100, false], [151, 100, true]]) {
        let isWide;
        const image = {
            naturalWidth: width,
            naturalHeight: height,
            classList: {
                toggle(name, value) {
                    assert.equal(name, 'brand-map-logo--wide');
                    isWide = value;
                }
            }
        };
        vm.runInNewContext(`(function () { ${handler} }).call(image)`, { image });
        assert.equal(isWide, expected);
    }
    assert.match(pin, /onerror="this\.parentElement\.remove\(\)"/);
    assert.doesNotMatch(context.renderBrandLogo(event), /onload=|brand-map-logo--wide/);
});

test('stage map uses shared logo pins for branded hubs and preserves unbranded checkpoint circles', async () => {
    const event = {
        id: 'hub-test', title: 'Hub test',
        checkpoints: [
            { name: 'Port Adelaide Cycling Club Hub', type: 'spectator_hub', coords: '-34.9,138.6', pass_times: [] },
            { name: 'Adelaide City Criterium', type: 'spectator_hub', coords: '-34.91,138.61', pass_times: [] },
            { name: 'Summit', type: 'kom', coords: '-34.8,138.7', pass_times: [] },
            { name: 'Start', location: 'TDU Village, Victoria Square', type: 'spectator_hub', coords: '-34.93,138.6', pass_times: [] }
        ]
    };
    const { context, map } = setup('All', [event]);
    loadFunction(context, 'getStageMapCheckpoints');
    context.timeToMinutes = () => null;
    context.trackAnalyticsEvent = () => {};
    context.getEventAnalyticsPayload = () => ({});
    context.setTimeout = (callback) => callback();
    const modal = { classList: { add() {} }, querySelector: () => null };
    context.document = {
        getElementById: (id) => id === 'stage-map-modal' ? modal : id === 'stage-map' ? {} : null,
        addEventListener() {}
    };
    const layers = [];
    const makeMarker = (point, options) => ({
        point, options,
        bindPopup(html, popupOptions) { this.popup = html; this.popupOptions = popupOptions; return this; },
        addTo() { layers.push(this); return this; }
    });
    const L = {
        ...context.window.L,
        map: () => map,
        tileLayer: () => ({ addTo() {} }),
        marker: makeMarker,
        circleMarker: makeMarker
    };
    context.window.TDUCdn = {
        load: async (name) => name === 'leaflet' ? L : () => ({ addTo() {} }),
        prefersReducedMotion: () => true
    };
    vm.runInContext(fs.readFileSync(path.join(root, 'stage-map.js'), 'utf8'), context);
    context.window.openStageMap(event.id);
    await new Promise(setImmediate);
    assert.equal(layers.length, 4);
    assert.match(layers[0].options.icon.html, /marker-pin-logo-frame/);
    assert.match(layers[0].options.icon.html, /icons\/portadelaidecyclingclub\.png/);
    assert.match(layers[0].options.icon.html, /onload=/);
    assert.match(layers[0].popup, /map-popup-header/);
    assert.match(layers[0].popup, /icons\/portadelaidecyclingclub\.png/);
    assert.deepEqual(Array.from(layers[0].popupOptions.autoPanPaddingTopLeft), [16, 24]);
    assert.match(layers[1].options.icon.html, /icons\/provelosuperleague\.png/);
    assert.match(layers[1].popup, /icons\/provelosuperleague\.png/);
    assert.equal(layers[2].options.icon, undefined);
    assert.equal(layers[2].options.fillColor, '#dc2626');
    assert.match(layers[3].options.icon.html, /pin-tour-village/);
    assert.match(layers[3].options.icon.html, /fa-tents/);
    assert.match(layers[3].popup, /tour-village-badge/);
});

test('multi-day event lifecycle remains live through the last day', () => {
    const { context } = setup();
    context.Date = class extends Date {
        constructor(...args) {
            super(...(args.length ? args : [2027, 0, 21, 12, 0]));
        }
    };
    context.timeToMinutes = (time) => time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : null;
    context.calculateEventEndTime = () => ({});
    loadFunction(context, 'getEventLifecycleStatus');
    const hub = events.find((event) => event.id === 'hub-the-road-pedla-2027');
    assert.equal(context.getEventLifecycleStatus(hub).status, 'live');
    assert.equal(context.getEventLifecycleStatus({ ...hub, end_date: '2027-01-20' }).status, 'finished');
});

test('Echelon Club hub pin links to the Oceania road race and its Ride with GPS route', () => {
    const { context, markers } = setup('2027-01-16');
    context.updateScheduleMapMarkers();
    const hub = markers.layers.find((marker) => marker.options.icon.html.includes('pin-hub'));
    assert.ok(hub, 'missing hub pin');
    assert.ok(hub.popup.includes('The Echelon Club'));
    assert.ok(hub.popup.includes('href="https://ridewithgps.com/routes/56721408" target="_blank" rel="noopener"'));
    assert.ok(hub.popup.includes("focusEventFromMap('2027-oceania-rr')"));
    const race = markers.layers.find((marker) => marker.eventId === '2027-oceania-rr');
    assert.ok(race.popup.includes('Hub: The Echelon Club'));
});

test('empty results reset camera and invalid coordinates are skipped', () => {
    const { context, map, markers } = setup('2027-01-18', []);
    context.updateScheduleMapMarkers();
    assert.equal(markers.layers.length, 0);
    assert.deepEqual(Array.from(map.center), [-34.9285, 138.6007]);
    assert.equal(map.zoom, 9);
    context.allEvents = [{ id: 'invalid', coords: 'not coordinates' }];
    context.currentDayFilter = 'All';
    context.updateScheduleMapMarkers();
    assert.equal(markers.layers.length, 0);
});

test('coordinate fallback works and popup content is escaped', () => {
    const { context, markers } = setup('All', [{
        id: 'fallback', title: '<script>bad()</script>', category: 'Race Stages',
        checkpoints: [{ name: 'Start', coords: '-34.9,138.6' }]
    }]);
    context.updateScheduleMapMarkers();
    assert.equal(markers.layers.length, 1);
    assert.ok(markers.layers[0].popup.includes('&lt;script&gt;'));
    assert.ok(!markers.layers[0].popup.includes('<script>'));
});

test('loading events sorts dates and then start times before rendering', async () => {
    const { context } = setup();
    context.fetch = async () => ({
        ok: true,
        json: async () => [
            { id: 'later-day', date: '2027-01-20', start_time: '08:00' },
            { id: 'later-time', date: '2027-01-16', start_time: '18:00' },
            { id: 'first', date: '2027-01-16', start_time: '08:00' }
        ]
    });
    for (const name of [
        'updateSavedBadge', 'renderFeaturedEvents', 'renderRecommendationFlow',
        'renderSchedule', 'initScheduleMap', 'handleEventDeepLink'
    ]) context[name] = () => {};
    loadFunction(context, 'fetchEvents');
    await context.fetchEvents();
    assert.deepEqual(context.allEvents.map((event) => event.id), ['first', 'later-time', 'later-day']);
});

test('Show on Map synchronizes date buttons, rebuilds layers and opens the focused popup', async () => {
    const { context, map, markers, routes } = setup();
    const buttons = ['All', '2027-01-20'].map((day) => ({
        active: day === 'All',
        getAttribute: () => `applyDayFilter('${day}', this)`,
        classList: { toggle(_className, active) { buttons.find((button) => button.classList === this).active = active; } }
    }));
    context.document = { querySelectorAll: () => buttons };
    context.currentViewName = 'schedule';
    context.isMobileScheduleMapActive = false;
    context.window.innerWidth = 1280;
    context.setTimeout = (callback) => callback();
    context.initScheduleMap = async () => {};
    let rendered = 0;
    context.renderSchedule = () => { rendered++; };
    loadFunction(context, 'matchesSearchQuery');
    loadFunction(context, 'matchesCategoryFilter');
    loadFunction(context, 'panMapToEvent');
    await context.window.panMapToEvent('2027-men-2');
    assert.equal(context.currentDayFilter, '2027-01-20');
    assert.deepEqual(buttons.map((button) => button.active), [false, true]);
    assert.equal(rendered, 1);
    assert.equal(routes.layers.length, 1);
    assert.equal(markers.layers[0].eventId, '2027-men-2');
    assert.ok(!markers.layers[0].open);
    map.moveEnd();
    assert.ok(markers.layers[0].open);
    assert.deepEqual(Array.from(map.center), [-34.502, 139.034]);
    assert.equal(map.zoom, 14);
});
