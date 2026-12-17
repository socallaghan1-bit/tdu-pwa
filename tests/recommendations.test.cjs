const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8').replace(/\r\n/g, '\n');
const events = JSON.parse(fs.readFileSync(path.join(root, 'events.json'), 'utf8'));

function loadFunction(context, name) {
    const start = source.search(new RegExp(`^(?:async )?function ${name}\\(`, 'm'));
    assert.notEqual(start, -1, `Missing ${name}`);
    const end = source.indexOf('\n}', start) + 2;
    vm.runInContext(source.slice(start, end), context);
}

function setup(data = events) {
    const context = vm.createContext({ allEvents: data, formatDate: (date) => date });
    const optionsStart = source.indexOf('const RECOMMENDATION_OPTIONS = {');
    const optionsEnd = source.indexOf('\n};', optionsStart) + 3;
    vm.runInContext(source.slice(optionsStart, optionsEnd).replace('const ', 'var '), context);
    for (const name of ['PARTICIPATION_TAGS', 'SPECTATOR_RACE_TAGS']) {
        const match = source.match(new RegExp(`^const ${name} = .*;$`, 'm'));
        assert.ok(match, `Missing ${name}`);
        vm.runInContext(match[0].replace('const ', 'var '), context);
    }
    for (const name of [
        'getEventType', 'getEventRatingLabel', 'getEventRatingVibes', 'getEventStatus', 'getEventArea',
        'formatOptionLabel', 'getRawEventTags', 'isParticipationEvent', 'getEventActivityType',
        'isCityCentreEvent', 'getEventTags', 'isRideEvent', 'isExplicitSocialRide',
        'isWatchEvent', 'isSocialEvent', 'getRideRecommendationProfile', 'matchRecommendationOption', 'getRecommendationSummary',
        'getRecommendationEmptyMessage', 'buildRecommendationReason', 'getRecommendationResult'
    ]) loadFunction(context, name);
    return context;
}

const WATCH_OPTIONS = ['climbing', 'coastal', 'city', 'any-stage'];

test('watching racing never recommends kids or community participation rides', () => {
    const ctx = setup();
    const familyRide = events.find((event) => event.id === '2027-health-partners-family-ride');
    // Its description mentions the "stage circuit", which used to tag it as a race.
    assert.ok(familyRide && /stage/i.test(familyRide.description));
    assert.equal(ctx.isWatchEvent(familyRide), false);

    WATCH_OPTIONS.forEach((option) => {
        const { matches } = ctx.getRecommendationResult('watch', option);
        matches.forEach(({ event }) => {
            assert.equal(ctx.isParticipationEvent(event), false, `${option} returned ${event.id}`);
            assert.ok(!/community ride|participation|family event/i.test(`${event.category} ${event.type}`), `${option} returned ${event.id}`);
        });
    });
});

test('participation rides stay excluded from watch results even if mis-tagged as races', () => {
    const kidsRide = {
        id: 'kids-crit', title: 'Kids Stage Sprint', category: 'Community Rides', type: 'Participation Ride',
        date: '2027-01-18', tags: ['race', 'pro-racing', 'sprint', 'kids'], featured: true
    };
    const ctx = setup([kidsRide, ...events]);
    assert.ok(!ctx.getEventTags(kidsRide).some((tag) => ['race', 'pro-racing', 'sprint'].includes(tag)));
    WATCH_OPTIONS.forEach((option) => {
        assert.ok(!ctx.getRecommendationResult('watch', option).matches.some(({ event }) => event.id === 'kids-crit'));
    });
    assert.ok(ctx.isRideEvent(kidsRide));
});

test('spectator pro races with a gravel sector are watch picks, not ride picks', () => {
    const ctx = setup();
    const roadRace = events.find((event) => event.id === '2027-oceania-rr');
    assert.ok(ctx.isWatchEvent(roadRace));
    assert.equal(ctx.isRideEvent(roadRace), false);
    assert.ok(!ctx.getRecommendationResult('ride', 'gravel').matches.some(({ event }) => event.id === '2027-oceania-rr'));
});

test('typed clubhouses, festivals and talks never become rides or races from tags or description text', () => {
    const nonRides = [
        { id: 'hub', type: 'Festival', category: 'Bunchies', title: 'Gravel Clubhouse' },
        { id: 'talk', type: 'Talk', category: 'Race Stages', title: 'Q&A with a stage winner' },
        { id: 'speaker', type: 'Social', title: 'Speaker: Race analysis' }
    ].map((event) => ({
        ...event, date: '2027-01-19', tags: ['ride', 'race', 'gravel', 'hills', 'city', 'coffee'],
        description: 'Watch highlights from the city stage and discuss gravel rides.'
    }));
    const ctx = setup(nonRides);
    for (const event of nonRides) {
        assert.equal(ctx.getEventActivityType(event), 'social', event.id);
        assert.equal(ctx.isRideEvent(event), false, event.id);
        assert.equal(ctx.isWatchEvent(event), false, event.id);
        assert.ok(!ctx.getEventTags(event).includes('race'));
    }
    for (const option of ['hills', 'gravel', 'easy-social', 'fast-flat']) {
        assert.equal(ctx.getRecommendationResult('ride', option).matches.length, 0, option);
    }
    for (const option of WATCH_OPTIONS) {
        assert.equal(ctx.getRecommendationResult('watch', option).matches.length, 0, option);
    }
    const real = setup();
    for (const event of events.filter((event) => /hub-|speaker-|festival/.test(event.id))) {
        assert.equal(real.isRideEvent(event), false, event.id);
        assert.equal(real.isWatchEvent(event), false, event.id);
    }
    assert.equal(real.isWatchEvent(events.find((event) => event.id === '2027-trackhouse-port-adelaide-nightshift')), true);
    assert.equal(real.isWatchEvent({ type: 'Crit', tags: ['race', 'participation'] }), true);
    assert.equal(real.isRideEvent(events.find((event) => event.type === 'Test Ride')), true);
});

test('easy/social uses measured effort limits, not coffee or a misleading easy label', () => {
    const ctx = setup();
    const base = {
        type: 'Participation Ride', tags: ['ride', 'social', 'coffee', 'easy'],
        difficulty: 'Rolling', distanceKm: 40, elevationM: 200
    };
    for (const [changes, expected] of [
        [{}, true],
        [{ distanceKm: 60, elevationM: 500 }, true],
        [{ distanceKm: 60.1, elevationM: 500 }, false],
        [{ distanceKm: 60, elevationM: 501 }, false],
        [{ distanceKm: 25, elevationM: 274 }, true],
        [{ distanceKm: 25, elevationM: 275 }, false],
        [{ distanceKm: 47.1, elevationM: 665, difficulty: 'Easy' }, false],
        [{ difficulty: 'Challenging' }, false],
        [{ tags: ['ride', 'social', 'fast'] }, false],
        [{ parcours: 'Rolling hills at social pace' }, true],
        [{ distanceKm: 30, elevationM: null, difficulty: '', tags: ['ride', 'coffee'] }, false],
        [{ distanceKm: undefined, elevationM: undefined, distance_km: 47.1, elevation_m: 665 }, false]
    ]) {
        assert.equal(ctx.matchRecommendationOption({ ...base, ...changes }, 'ride', 'easy-social'), expected, JSON.stringify(changes));
    }
    for (const event of events.filter((event) => /pedla-ride-1|maap-specialized/.test(event.id))) {
        assert.equal(ctx.matchRecommendationOption(event, 'ride', 'easy-social'), false, event.id);
    }
    const actual = ctx.getRecommendationResult('ride', 'easy-social').matches;
    assert.deepEqual(Array.from(actual, ({ event }) => event.id), ['2027-health-partners-family-ride']);
});

test('flat/fast finds both confirmed flat rides without treating road or fast climbing as flat', () => {
    const ctx = setup();
    const flatRides = events.filter((event) => ctx.isRideEvent(event) && event.distanceKm > 0
        && Number.isFinite(event.elevationM) && event.elevationM / event.distanceKm < 6);
    assert.equal(flatRides.length, 2);
    for (const event of flatRides) {
        assert.equal(ctx.matchRecommendationOption(event, 'ride', 'fast-flat'), true, event.id);
        assert.equal(event.difficulty, 'Flat', event.id);
    }
    const result = ctx.getRecommendationResult('ride', 'fast-flat');
    assert.deepEqual(Array.from(result.matches, ({ event }) => event.id), [
        '2027-trackhouse-daily-ride-beach', '2027-pedla-ride-5-beach-loop'
    ]);
    assert.equal(ctx.matchRecommendationOption({ type: 'Group Ride', tags: ['ride', 'road'] }, 'ride', 'fast-flat'), false);
    assert.equal(ctx.matchRecommendationOption({
        type: 'Group Ride', tags: ['ride', 'flat', 'fast'], distanceKm: 50, elevationM: 850
    }, 'ride', 'fast-flat'), false);
    assert.equal(ctx.matchRecommendationOption({
        type: 'Group Ride', tags: ['ride', 'fast'], difficulty: 'Punchy'
    }, 'ride', 'fast-flat'), false);
});

test('social coffee prefers matching non-rides and only falls back to explicitly social rides without padding', () => {
    const hub = { id: 'hub', type: 'Festival', tags: ['coffee'], date: '2027-01-21' };
    const socialRide = { id: 'social-ride', type: 'Participation Ride', tags: ['social', 'coffee'], featured: true, date: '2027-01-19' };
    const standardRide = { id: 'standard-ride', type: 'Participation Ride', tags: ['coffee'], date: '2027-01-18' };
    const ids = (data) => Array.from(setup(data).getRecommendationResult('social', 'coffee').matches, ({ event }) => event.id);
    assert.deepEqual(ids([standardRide, socialRide, hub]), ['hub']);
    assert.deepEqual(ids([standardRide, socialRide]), ['social-ride']);
    assert.deepEqual(ids([standardRide, socialRide, { ...hub, status: 'cancelled' }]), ['social-ride']);
    assert.deepEqual(ids([standardRide]), []);
    assert.deepEqual(Array.from(setup().getRecommendationResult('social', 'coffee').matches, ({ event }) => event.id).sort(), [
        'hub-the-detour-2027', 'hub-the-road-pedla-2027'
    ]);
});

test('beer/atmosphere ranks clubhouses and spectator racing above incidental drinks at a talk', () => {
    const ctx = setup([
        { id: 'talk', type: 'Social', title: 'Speaker Q&A', tags: ['speaker', 'drinks'], featured: true, date: '2027-01-15' },
        { id: 'club', type: 'Festival', title: 'Clubhouse', tags: ['hub'], date: '2027-01-21' },
        { id: 'race', type: 'Criterium', title: 'City Criterium', tags: ['race'], date: '2027-01-20' },
        { id: 'ride', type: 'Group Ride', tags: ['coffee', 'beer'], featured: true, date: '2027-01-14' }
    ]);
    assert.deepEqual(Array.from(ctx.getRecommendationResult('social', 'beer-atmosphere').matches, ({ event }) => event.id), ['club', 'race', 'talk']);
    const real = setup();
    for (const { event } of real.getRecommendationResult('social', 'beer-atmosphere').matches) {
        assert.equal(real.isRideEvent(event), false);
    }
});

test('city watching prioritizes CBD racing and never follows incidental biography/location keywords', () => {
    const ctx = setup();
    const result = ctx.getRecommendationResult('watch', 'city');
    assert.equal(result.matches[0].event.id, '2027-psl-sakickit-crit');
    assert.ok(result.matches.every(({ event }) => ctx.isWatchEvent(event) && ctx.getEventTags(event).includes('city')));
    assert.match(result.summary, /race options/);
    const countryRace = {
        type: 'Race Stage', location: 'McLaren Vale, SA',
        description: 'Live commentary from the City of Adelaide Tour Village.'
    };
    assert.equal(ctx.matchRecommendationOption(countryRace, 'watch', 'city'), false);
    assert.equal(ctx.getEventTags({ type: 'Group Ride', location: 'Barossa', description: 'A road ride.' }).includes('beer'), false);
    assert.ok(!result.matches.some(({ event }) => /speaker|festival/.test(event.id)));
    for (const id of ['2027-oceania-tt', '2027-oceania-rr', '2027-women-1']) {
        assert.equal(ctx.matchRecommendationOption(events.find((event) => event.id === id), 'watch', 'climbing'), true, id);
    }
});

test('unknown recommendation choices fail explicitly instead of becoming social requests', () => {
    const ctx = setup();
    for (const [intent, option] of [['unknown', 'coffee'], ['toString', 'coffee'], ['ride', 'coffee']]) {
        assert.throws(() => ctx.getRecommendationResult(intent, option), /Unknown recommendation choice/);
    }
});
