let allEvents = [];
let currentDayFilter = 'All';
let currentLumaFilter = 'All';
let currentSearchQuery = '';
let currentHubFilter = '';
let deferredPrompt = null;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
const ADELAIDE_COORDS = { latitude: -34.9285, longitude: 138.6007 };
const WEATHER_CACHE_KEY = 'tduWeatherSummaryV2';
const AUDIO_FEEDBACK_KEY = 'tduAudioFeedback';
const PASSPORT_STORAGE_KEY = 'tduPassportCheckinsV1';
let audioFeedbackContext = null;
const STANDALONE_LAUNCH_SESSION_KEY = 'tduStandaloneLaunchTracked';
const WEATHER_PLACEHOLDER = 'Today in Adelaide: Checking weather…';
const WEATHER_UNAVAILABLE = 'Weather unavailable';
const DEFAULT_RIDE_DISTANCE_KM = 45;
const DEFAULT_RIDE_ELEVATION_M = 0;
const RIDE_AVERAGE_SPEED_KMH = 23;
const RIDE_ELEVATION_PER_HOUR_M = 1000;
const RIDE_BUFFER_MINUTES = 30;
const BROUTER_MAP_CENTRE = '12/-34.85/138.80/standard';

let scheduleMap = null;
let scheduleMarkersLayer = null;
let scheduleRouteLayer = null;
let waterLayer = null;
let toiletLayer = null;
let facilitiesData = null;
let facilitiesLoadPromise = null;
let isMobileScheduleMapActive = false;

const VIEW_ANALYTICS_CONFIG = {
    home: {
        page_title: 'TDU 2027 - Home',
        page_path: ''
    },
    schedule: {
        page_title: 'TDU 2027 - Schedule',
        page_path: 'schedule'
    },
    saved: {
        page_title: 'TDU 2027 - My TDU',
        page_path: 'my-tdu'
    }
};

const WEATHER_CODES = {
    0: 'Clear sky',
    1: 'Mostly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Foggy',
    48: 'Foggy',
    51: 'Light drizzle',
    53: 'Drizzle',
    55: 'Heavy drizzle',
    56: 'Freezing drizzle',
    57: 'Freezing drizzle',
    61: 'Light rain',
    63: 'Rain',
    65: 'Heavy rain',
    66: 'Freezing rain',
    67: 'Freezing rain',
    71: 'Light snow',
    73: 'Snow',
    75: 'Heavy snow',
    77: 'Snow grains',
    80: 'Rain showers',
    81: 'Rain showers',
    82: 'Heavy showers',
    85: 'Snow showers',
    86: 'Heavy snow showers',
    95: 'Thunderstorms',
    96: 'Thunderstorms',
    99: 'Thunderstorms'
};

const recommendationState = {
    isOpen: false,
    intent: '',
    option: ''
};

const activeViewEl = document.querySelector('.view.active');
let currentViewName = activeViewEl && activeViewEl.id ? activeViewEl.id.replace('view-', '') : 'home';
let hasTrackedInitialView = false;
let lastTrackedPageLocation = '';

const RECOMMENDATION_OPTIONS = {
    ride: [
        { id: 'hills', label: 'Hills' },
        { id: 'gravel', label: 'Gravel' },
        { id: 'easy-social', label: 'Easy & social' },
        { id: 'fast-flat', label: 'Fast/flat' }
    ],
    watch: [
        { id: 'climbing', label: 'Climbing' },
        { id: 'coastal', label: 'Coastal' },
        { id: 'city', label: 'City' },
        { id: 'any-stage', label: 'Any stage' }
    ],
    social: [
        { id: 'coffee', label: 'Coffee' },
        { id: 'beer-atmosphere', label: 'Beer/atmosphere' },
        { id: 'family-friendly', label: 'Family-friendly' },
        { id: 'featured', label: 'Featured' }
    ]
};

const INTENT_BUTTONS = [
    { id: 'ride', label: 'I want to ride' },
    { id: 'watch', label: 'I want to watch racing' },
    { id: 'social', label: 'I want something social' }
];

const PASSPORT_BADGES = [
    {
        id: 'badge-first-checkin',
        title: 'Welcome to TDU',
        icon: '🎉',
        description: 'Check in to your first TDU 2027 event.',
        check: (checkins) => checkins.length >= 1
    },
    {
        id: 'badge-village-regular',
        title: 'Tour Village Regular',
        icon: '🎪',
        description: 'Check in to 2+ events around Tour Village / Adelaide CBD.',
        check: (checkins, events) => {
            const count = checkins.filter(c => {
                const ev = events.find(e => String(e.id) === String(c.id));
                const text = `${ev ? ev.location : ''} ${ev ? ev.title : ''}`.toLowerCase();
                return text.includes('village') || text.includes('cbd') || text.includes('victoria square') || text.includes('square');
            }).length;
            return count >= 2;
        }
    },
    {
        id: 'badge-summit-striker',
        title: 'Summit Striker',
        icon: '⛰️',
        description: 'Check in to an Adelaide Hills climb stage (Willunga, Corkscrew, or Lofty).',
        check: (checkins, events) => {
            return checkins.some(c => {
                const ev = events.find(e => String(e.id) === String(c.id));
                const text = `${ev ? ev.title : ''} ${ev ? ev.description : ''}`.toLowerCase();
                return text.includes('willunga') || text.includes('lofty') || text.includes('corkscrew') || text.includes('checker hill');
            });
        }
    },
    {
        id: 'badge-coffee-club',
        title: 'Coffee Connoisseur',
        icon: '☕',
        description: 'Check in to a Group Ride or morning coffee spin.',
        check: (checkins, events) => {
            return checkins.some(c => {
                const ev = events.find(e => String(e.id) === String(c.id));
                const text = `${ev ? ev.category : ''} ${ev ? ev.title : ''} ${ev ? ev.type : ''}`.toLowerCase();
                return text.includes('ride') || text.includes('coffee') || text.includes('espresso');
            });
        }
    },
    {
        id: 'badge-stage-chaser',
        title: 'Stage Chaser',
        icon: '🚴',
        description: 'Check in to 2 or more official Race Stages.',
        check: (checkins, events) => {
            const stageCount = checkins.filter(c => {
                const ev = events.find(e => String(e.id) === String(c.id));
                const cat = `${ev ? ev.category : ''} ${ev ? ev.type : ''}`.toLowerCase();
                return cat.includes('stage') || cat.includes('race');
            }).length;
            return stageCount >= 2;
        }
    },
    {
        id: 'badge-social-butterfly',
        title: 'Social Butterfly',
        icon: '🍻',
        description: 'Check in to 2+ Social, Pop-up, or Family events.',
        check: (checkins, events) => {
            const socialCount = checkins.filter(c => {
                const ev = events.find(e => String(e.id) === String(c.id));
                const cat = `${ev ? ev.category : ''} ${ev ? ev.type : ''}`.toLowerCase();
                return cat.includes('social') || cat.includes('pop-up') || cat.includes('popup') || cat.includes('family') || cat.includes('party');
            }).length;
            return socialCount >= 2;
        }
    },
    {
        id: 'badge-tdu-legend',
        title: 'TDU 2027 Legend',
        icon: '👑',
        description: 'Check in to 5 or more events across festival week.',
        check: (checkins) => checkins.length >= 5
    }
];

function isStandaloneMode() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    const parts = String(dateStr).trim().split('-');
    if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        const d = new Date(year, month, day);
        if (!isNaN(d.getTime())) {
            return d.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
        }
    }
    return dateStr;
}

function formatEventDateRange(event) {
    const start = formatDate(event.date);
    return event.end_date && event.end_date > event.date
        ? `${start} – ${formatDate(event.end_date)}`
        : start;
}

function timeToMinutes(timeStr) {
    if (typeof timeStr !== 'string') return null;
    const match = timeStr.trim().match(/^(\d{1,2}):([0-5]\d)\s*(AM|PM)?$/i);
    if (!match) return null;

    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    const meridiem = match[3] ? match[3].toUpperCase() : '';

    if (meridiem) {
        if (hours < 1 || hours > 12) return null;
        hours = (hours % 12) + (meridiem === 'PM' ? 12 : 0);
    } else if (hours > 23) {
        return null;
    }

    return (hours * 60) + minutes;
}

function formatTime(timeStr) {
    const totalMinutes = timeToMinutes(timeStr);
    if (totalMinutes === null) return '';
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

function formatTimeRange(startStr, endStr, endApproximate = false) {
    const start = formatTime(startStr);
    const formattedEnd = formatTime(endStr);
    const end = formattedEnd ? `${endApproximate ? '~' : ''}${formattedEnd}` : '';
    if (start && end) return `${start}–${end}`;
    return start || end;
}

function escapeHTML(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getEventType(event) {
    if (event.type) return String(event.type);
    if (String(event.category || '').toLowerCase().includes('stage')) return 'Race Stage';
    return '';
}

function getEventRatingLabel(event) {
    const rating = event.tdu_rating;
    if (!rating) return '';
    if (typeof rating === 'string') return rating;
    if (typeof rating === 'object' && rating.label) return rating.label;
    return '';
}

function getEventRatingVibes(event) {
    const rating = getEventRatingLabel(event);
    if (!rating) return '';
    return rating.toLowerCase().includes('vibes') ? rating : `${rating} vibes`;
}

function getFeaturedReason(event) {
    return String(event.featured_reason || 'editorial').trim().toLowerCase();
}

function getSponsorName(event) {
    return String(event.sponsor_name || '').trim();
}

function trackAnalyticsEvent(eventName, params = {}) {
    if (typeof window.gtag !== 'function') return false;

    try {
        window.gtag('event', eventName, {
            app_name: 'TDU PWA',
            ...params
        });
        return true;
    } catch (error) {
        return false;
    }
}

function getVirtualPagePath(pagePath) {
    const url = new URL(window.location.href);
    const basePath = url.pathname.endsWith('/index.html')
        ? url.pathname.slice(0, -'index.html'.length)
        : (url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`);
    return pagePath ? `${basePath}${pagePath}` : basePath;
}

function getVirtualPageLocation(pagePath) {
    const url = new URL(window.location.href);
    return `${url.origin}${getVirtualPagePath(pagePath)}`;
}

function trackVirtualPageView(viewName) {
    const viewConfig = VIEW_ANALYTICS_CONFIG[viewName];
    if (!viewConfig) return false;

    const pageLocation = getVirtualPageLocation(viewConfig.page_path);
    const payload = {
        page_title: viewConfig.page_title,
        page_path: getVirtualPagePath(viewConfig.page_path),
        page_location: pageLocation
    };

    if (lastTrackedPageLocation && lastTrackedPageLocation !== pageLocation) {
        payload.page_referrer = lastTrackedPageLocation;
    }

    const tracked = trackAnalyticsEvent('page_view', payload);
    if (tracked) {
        lastTrackedPageLocation = pageLocation;
    }

    return tracked;
}

function isAllowedFeedbackUrl(urlValue) {
    try {
        const url = new URL(urlValue, window.location.href);
        return url.protocol === 'https:' && ['forms.gle', 'docs.google.com'].includes(url.hostname);
    } catch (error) {
        return false;
    }
}

function getEventAnalyticsPayload(eventId) {
    const event = allEvents.find((entry) => String(entry.id) === String(eventId));
    if (!event) {
        return { event_id: String(eventId) };
    }

    return {
        event_id: String(event.id || eventId),
        event_title: String(event.title || ''),
        event_category: String(event.category || getEventType(event) || '')
    };
}

function getEventStatus(event) {
    return String(event.status || 'scheduled').toLowerCase();
}

function getEventArea(location) {
    if (!location) return '';
    const parts = String(location).split(',').map((part) => part.trim()).filter(Boolean);
    return parts[parts.length - 1] || String(location).trim();
}

function getEventLocations(event) {
    const start = String(event.location || '').trim();
    const finish = String(event.finish_location || '').trim();

    if (!start && !finish) {
        return { start: '', finish: '', hasDistinctFinish: false };
    }

    if (!finish) {
        return { start, finish: '', hasDistinctFinish: false };
    }

    return {
        start: start || finish,
        finish,
        hasDistinctFinish: Boolean(start && finish && start !== finish)
    };
}

function getCalendarLocation(event) {
    const { start, finish, hasDistinctFinish } = getEventLocations(event);
    return hasDistinctFinish ? `Start: ${start} / Finish: ${finish}` : (start || finish);
}

function formatOptionLabel(optionId) {
    return String(optionId || '').replace(/-/g, ' ');
}

const PARTICIPATION_TAGS = ['participation', 'family-ride', 'kids', 'kids-ride', 'community-ride'];
// Spectator-racing tags that must never attach to rides the public takes part in.
const SPECTATOR_RACE_TAGS = ['race', 'pro-racing', 'sprint', 'watch-race', 'time-trial', 'road-race', 'criterium', 'crit'];

function getRawEventTags(event) {
    return Array.isArray(event.tags)
        ? event.tags.map((tag) => String(tag).toLowerCase().trim()).filter(Boolean)
        : [];
}

function isParticipationEvent(event) {
    const type = `${event.category || ''} ${getEventType(event)}`.toLowerCase();
    const tags = getRawEventTags(event);
    // Keep an explicitly tagged criterium race eligible for spectator recommendations.
    if (/\b(?:criterium|crit)\b/.test(type) && tags.includes('race')) return false;

    return type.includes('community ride')
        || type.includes('participation')
        || type.includes('family event')
        || tags.some((tag) => PARTICIPATION_TAGS.includes(tag));
}

/** @returns {'ride' | 'race' | 'social' | 'other'} */
function getEventActivityType(event) {
    const type = String(event.type || '').trim().toLowerCase();
    const category = String(event.category || '').trim().toLowerCase();
    const tags = getRawEventTags(event);
    const rideType = /\b(?:rides?|bunchies|social spin)\b/;
    const raceType = /\b(?:races?|racing|stages?|criteriums?|crits?|time trials?)\b/;
    const socialType = /\b(?:social|festivals?|clubhouses?|hubs?|talks?|q\s*&\s*a|panels?|speakers?|pop[ -]?ups?|parties|party|concerts?|screenings?)\b/;
    const hasRideTag = tags.some((tag) => ['ride', 'bunchies', 'group-ride', 'test-ride', 'family-ride', 'kids-ride'].includes(tag));

    // Activity types take precedence over venue topics, biography text and broad categories.
    if (rideType.test(type)) return 'ride';
    if (socialType.test(type)) return 'social';
    if (type === 'family event') return hasRideTag ? 'ride' : 'social';
    if (isParticipationEvent(event)) return rideType.test(category) || hasRideTag ? 'ride' : 'other';
    if (raceType.test(type)) return 'race';
    if (type) return 'other';
    if (socialType.test(category)) return 'social';
    if (rideType.test(category) || hasRideTag) return 'ride';
    if (raceType.test(category) || tags.some((tag) => ['race', 'pro-racing', 'watch-race', 'criterium', 'crit', 'time-trial', 'road-race'].includes(tag))) return 'race';
    if (tags.some((tag) => ['social', 'coffee', 'beer', 'family', 'food', 'drink', 'drinks', 'food-drink', 'hub', 'festival', 'atmosphere'].includes(tag))) return 'social';
    return 'other';
}

function isCityCentreEvent(event) {
    const venue = `${event.location || ''} ${event.finish_location || ''}`.toLowerCase();
    return getRawEventTags(event).includes('adelaide-cbd')
        || /\b(?:adelaide cbd|city of adelaide|victoria square|tarntanyangga|light square|franklin st(?:reet)?|sturt st(?:reet)?|andrew st(?:reet)?)\b/.test(venue);
}

function getEventTags(event) {
    const tags = new Set(getRawEventTags(event));
    const activity = getEventActivityType(event);
    const terrain = `${event.difficulty || ''} ${event.parcours || ''}`.toLowerCase();
    const venue = `${event.location || ''} ${event.finish_location || ''}`.toLowerCase();
    if (tags.has('adelaide-hills') || tags.has('hills') || /\b(?:hills?|hilly|climb(?:ing)?|mount lofty|corkscrew|punchy|steep)\b/.test(terrain)) {
        tags.add('hills');
        tags.add('climbing');
    }
    if (/\bgravel\b/.test(terrain)) tags.add('gravel');
    if (/\bflat\b/.test(terrain)) tags.add('flat');
    if (tags.has('drinks') || tags.has('food-drink')) tags.add('drink');
    if (tags.has('food-drink')) tags.add('food');
    if (tags.has('family-friendly') || tags.has('family-ride')) tags.add('family');
    if (activity === 'social') tags.add('social');
    if (/\bfestival\b/i.test(`${event.type || ''} ${event.category || ''}`)) tags.add('festival');
    if (/\b(?:victor harbor|glenelg|henley|grange|beach|coast(?:al)?)\b/.test(venue)) tags.add('coastal');
    if (isCityCentreEvent(event) || /\b(?:norwood|campbelltown)\b/.test(venue)) tags.add('city');
    if (event.featured) tags.add('featured');
    if (activity === 'race') {
        tags.add('race');
        tags.add('spectator');
    } else {
        SPECTATOR_RACE_TAGS.forEach((tag) => tags.delete(tag));
    }
    return Array.from(tags);
}

function isRideEvent(event) {
    return getEventActivityType(event) === 'ride';
}

function isWatchEvent(event) {
    return getEventActivityType(event) === 'race';
}

function isExplicitSocialRide(event) {
    const tags = getRawEventTags(event);
    return tags.some((tag) => ['social', 'atmosphere', 'family-ride', 'kids-ride', 'no-drop'].includes(tag))
        || /\bsocial (?:ride|spin)\b|\bno[ -]drop\b/i.test(`${event.title || ''} ${event.difficulty || ''}`);
}

function isSocialEvent(event) {
    if (isRideEvent(event)) return isExplicitSocialRide(event);
    const tags = getEventTags(event);
    return getEventActivityType(event) === 'social'
        || tags.some((tag) => ['social', 'coffee', 'beer', 'family', 'food', 'drink', 'spectator', 'atmosphere'].includes(tag));
}

function getRideRecommendationProfile(event) {
    const tags = getEventTags(event);
    const metric = (primary, fallback) => {
        const value = event[primary] ?? event[fallback];
        if (value === undefined || value === null || value === '') return null;
        const number = Number(value);
        return Number.isFinite(number) && number >= 0 ? number : null;
    };
    const distance = metric('distanceKm', 'distance_km');
    const elevation = metric('elevationM', 'elevation_m');
    const density = distance > 0 && elevation !== null ? elevation / distance : null;
    const terrain = `${event.difficulty || ''} ${event.parcours || ''}`.toLowerCase();
    const hills = tags.includes('hills') || tags.includes('climbing') || (density !== null && density >= 11);
    const flat = !hills && (density !== null ? density < 6 : tags.includes('flat'));
    const fast = tags.includes('fast') || /\b(?:fast|tempo|race pace)\b/.test(terrain);
    const strenuous = getRawEventTags(event).includes('climbing')
        || /\b(?:challenging|climbing|punchy|steep|big day|intermediate|tempo)\b/.test(terrain);
    const easyTerrain = density !== null
        ? density < 11
        : !hills && (tags.includes('flat') || tags.includes('easy') || tags.includes('family-ride') || /\b(?:easy|flat|gentle)\b/.test(terrain));
    const sociable = isExplicitSocialRide(event) || tags.some((tag) => ['coffee', 'family', 'easy'].includes(tag));
    const easySocial = sociable && easyTerrain && !fast && !strenuous
        && (distance === null || distance <= 60) && (elevation === null || elevation <= 500);
    return { hills, easySocial, fastFlat: !hills && (flat || fast) };
}

function getSavedEvents() {
    try {
        return JSON.parse(localStorage.getItem('savedTDU') || '[]');
    } catch (error) {
        return [];
    }
}

function isAudioFeedbackEnabled() {
    try {
        return localStorage.getItem(AUDIO_FEEDBACK_KEY) === 'true';
    } catch (error) {
        return false;
    }
}

function setAudioFeedbackEnabled(enabled) {
    try {
        localStorage.setItem(AUDIO_FEEDBACK_KEY, enabled ? 'true' : 'false');
    } catch (error) {
        // Ignore localStorage write errors.
    }
    updateSoundButtonUI(enabled);
}

function updateSoundButtonUI(enabled) {
    const btn = document.getElementById('sound-toggle-btn');
    if (!btn) return;
    btn.setAttribute('aria-checked', String(enabled));
    btn.textContent = enabled ? 'On' : 'Off';
}

function getAudioFeedbackContext() {
    if (!audioFeedbackContext) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
            audioFeedbackContext = new AudioContextClass();
        }
    }
    if (audioFeedbackContext && audioFeedbackContext.state === 'suspended') {
        audioFeedbackContext.resume();
    }
    return audioFeedbackContext;
}

function playAudioCue(type) {
    if (!isAudioFeedbackEnabled()) return;
    try {
        const ctx = getAudioFeedbackContext();
        if (!ctx) return;
        const now = ctx.currentTime;

        if (type === 'save') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(523.25, now);
            osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.12);
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.25);
        } else if (type === 'unsave') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(587.33, now);
            osc.frequency.exponentialRampToValueAtTime(392.00, now + 0.15);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.22);
        } else if (type === 'export' || type === 'checkin') {
            [523.25, 659.25, 783.99, 1046.50].forEach((freq, idx) => {
                const noteTime = now + (idx * 0.07);
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, noteTime);
                gain.gain.setValueAtTime(0.12, noteTime);
                gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.22);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(noteTime);
                osc.stop(noteTime + 0.22);
            });
        }
    } catch (e) {
        // Silently ignore audio playback errors
    }
}

window.toggleAudioFeedback = function() {
    const currentState = isAudioFeedbackEnabled();
    const newState = !currentState;
    setAudioFeedbackEnabled(newState);
    if (newState) {
        playAudioCue('save');
    }
    trackAnalyticsEvent('toggle_sound_feedback', { enabled: newState });
};

function renderWeatherWidget(message) {
    const widget = document.getElementById('weather-widget');
    if (!widget) return;

    widget.innerHTML = `
        <i class="fas fa-cloud-sun" aria-hidden="true"></i>
        <span>${escapeHTML(message)}</span>
    `;
}

function getCachedWeatherSummary() {
    try {
        return localStorage.getItem(WEATHER_CACHE_KEY) || '';
    } catch (error) {
        return '';
    }
}

function setCachedWeatherSummary(value) {
    try {
        localStorage.setItem(WEATHER_CACHE_KEY, value);
    } catch (error) {
        // Ignore localStorage write errors.
    }
}

function getWeatherCondition(code) {
    return WEATHER_CODES[Number(code)] || 'Conditions unavailable';
}

function getWindCompass(degrees) {
    if (!Number.isFinite(degrees)) return '';
    const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const index = Math.round(((degrees % 360) + 360) % 360 / 22.5) % 16;
    return directions[index];
}

async function updateWeatherWidget() {
    const cachedWeather = getCachedWeatherSummary();
    renderWeatherWidget(cachedWeather || WEATHER_PLACEHOLDER);

    const params = new URLSearchParams({
        latitude: ADELAIDE_COORDS.latitude,
        longitude: ADELAIDE_COORDS.longitude,
        current: 'temperature_2m,weather_code,wind_speed_10m,wind_direction_10m',
        timezone: 'Australia/Adelaide'
    });

    try {
        const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
        if (!response.ok) throw new Error('Weather API request failed');

        const data = await response.json();
        const current = data && data.current;
        if (!current) throw new Error('Malformed weather response');

        const temp = Math.round(Number(current.temperature_2m));
        const condition = getWeatherCondition(current.weather_code);
        const windSpeed = Math.round(Number(current.wind_speed_10m));
        const windDirection = getWindCompass(Number(current.wind_direction_10m));
        const windInfo = windSpeed > 0 && windDirection ? ` · Wind ${windDirection} ${windSpeed} km/h` : '';
        const summary = `Today in Adelaide: ${temp}°C · ${condition}${windInfo}`;

        setCachedWeatherSummary(summary);
        renderWeatherWidget(summary);
    } catch (error) {
        if (!cachedWeather) {
            renderWeatherWidget(WEATHER_UNAVAILABLE);
        }
    }
}

function formatICSDate(dateStr, timeStr) {
    const [year, month, day] = dateStr.split('-');
    const [hours, minutes] = timeStr.split(':');
    return `${year}${month}${day}T${hours}${minutes}00`;
}

function escapeICS(str) {
    return String(str || '')
        .replace(/\\/g, '\\\\')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,')
        .replace(/\n/g, '\\n');
}

function getCalendarFileName(name) {
    const safeName = String(name || 'tdu_events')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    return `${safeName || 'tdu_events'}.ics`;
}

async function exportEventsToCalendar(events, fileName = 'tdu_events.ics') {
    const icsEvents = events.map((event) => {
        const date = event.date;
        const startTime = event.start_time || '09:00';
        const endTime = event.end_time || '17:00';
        const title = event.title || 'TDU Event';
        const scheduleLines = getEventScheduleLines(event);
        const routeUrl = getSafeExternalUrl(event.route_url);
        const description = [
            event.description || '',
            scheduleLines.length ? `${event.schedule_title || 'Schedule'}:\n${scheduleLines.join('\n')}` : '',
            routeUrl ? `Route: ${routeUrl}` : ''
        ].filter(Boolean).join('\n\n');
        const location = getCalendarLocation(event);
        const dtstart = formatICSDate(date, startTime);
        const dtend = formatICSDate(date, endTime);
        const uid = `${event.id || 'event'}-${date}@tducompanion.app`;

        return [
            'BEGIN:VEVENT',
            `UID:${uid}`,
            `DTSTAMP:${formatICSDate(new Date().toISOString().slice(0, 10), '00:00')}Z`,
            `DTSTART;TZID=Australia/Adelaide:${dtstart}`,
            `DTEND;TZID=Australia/Adelaide:${dtend}`,
            `SUMMARY:${escapeICS(title)}`,
            `DESCRIPTION:${escapeICS(description)}`,
            `LOCATION:${escapeICS(location)}`,
            'STATUS:CONFIRMED',
            'END:VEVENT'
        ].join('\r\n');
    });

    const icsContent = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//TDU 2027 Companion//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:TDU 2027 Schedule',
        'X-WR-TIMEZONE:Australia/Adelaide',
        ...icsEvents,
        'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const file = new File([blob], fileName, { type: 'text/calendar;charset=utf-8' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
            await navigator.share({
                files: [file],
                title: 'TDU 2027 Calendar Events',
                text: 'Add your selected Tour Down Under events to your calendar.'
            });
            playAudioCue('export');
            return true;
        } catch (error) {
            if (error.name === 'AbortError') return false;
        }
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 0);

    playAudioCue('export');
    return true;
}

window.exportSavedEvents = async function() {
    const savedIds = getSavedEvents();
    if (savedIds.length === 0) {
        showToast('📍 You have no saved events to export.', { type: 'info' });
        return false;
    }

    const savedEventsList = allEvents.filter((event) => savedIds.includes(String(event.id)));
    const exported = await exportEventsToCalendar(savedEventsList, 'my_tdu_2027_schedule.ics');
    if (exported) {
        trackAnalyticsEvent('export_itinerary_calendar', {
            event_count: savedEventsList.length
        });
    }
    return exported;
};

window.shareItinerary = async function() {
    const savedIds = getSavedEvents();
    if (savedIds.length === 0) {
        showToast('📍 Save some events to your itinerary before sharing!', { type: 'info', duration: 3500 });
        return false;
    }

    const currentUrl = new URL(window.location.href);
    currentUrl.searchParams.delete('event');
    currentUrl.searchParams.set('plan', savedIds.join(','));
    const shareUrl = currentUrl.toString();

    const shareData = {
        title: 'My TDU 2027 Itinerary',
        text: `Check out my Tour Down Under 2027 itinerary (${savedIds.length} saved event${savedIds.length > 1 ? 's' : ''}):`,
        url: shareUrl
    };

    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
        try {
            await navigator.share(shareData);
            playAudioCue('export');
            trackAnalyticsEvent('share_itinerary_native', { count: savedIds.length });
            return true;
        } catch (err) {
            if (err.name === 'AbortError') return false;
        }
    }

    // Fallback 1: Clipboard write
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(shareUrl);
            showToast('🔗 <strong>Itinerary link copied!</strong> Share it with your friends.', { duration: 4000 });
            playAudioCue('export');
            trackAnalyticsEvent('share_itinerary_clipboard', { count: savedIds.length });
            return true;
        } catch (copyErr) {
            // Fall through to prompt
        }
    }

    // Fallback 2: Prompt
    window.prompt('Copy this link to share your TDU itinerary:', shareUrl);
    trackAnalyticsEvent('share_itinerary_prompt', { count: savedIds.length });
    return true;
};

async function exportStageToCalendar(eventId) {
    const strId = String(eventId);
    const event = allEvents.find((entry) => String(entry.id) === strId);
    if (!event) return false;

    const exported = await exportEventsToCalendar([event], getCalendarFileName(event.title || event.id));
    if (exported) {
        trackAnalyticsEvent('export_stage_calendar', getEventAnalyticsPayload(strId));
    }
    return exported;
}

window.exportStageToCalendar = exportStageToCalendar;

/* ==========================================================================
   Rider Passport & Toast Notifications
   ========================================================================== */

function getPassportCheckins() {
    try {
        return JSON.parse(localStorage.getItem(PASSPORT_STORAGE_KEY) || '[]');
    } catch (e) {
        return [];
    }
}

function isEventCheckedIn(eventId) {
    const checkins = getPassportCheckins();
    return checkins.some((c) => String(c.id) === String(eventId));
}

function showToast(message, { type = 'success', duration = 3500 } = {}) {
    let container = document.getElementById('tdu-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'tdu-toast-container';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast-pill ${type}`;
    toast.innerHTML = message;
    container.appendChild(toast);

    requestAnimationFrame(() => {
        toast.classList.add('visible');
    });

    setTimeout(() => {
        toast.classList.remove('visible');
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

window.handleEventCheckIn = function(eventId, btnEl) {
    const strId = String(eventId);
    const event = allEvents.find((e) => String(e.id) === strId);
    let checkins = getPassportCheckins();
    const alreadyCheckedIn = checkins.some((c) => String(c.id) === strId);

    // UNDO CHECK-IN PATH
    if (alreadyCheckedIn) {
        const confirmUndo = confirm(`Are you sure you want to remove your check-in for "${event ? event.title : 'this event'}"? Your Rider Passport progress will update.`);
        if (confirmUndo) {
            checkins = checkins.filter((c) => String(c.id) !== strId);
            localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(checkins));
            
            if (btnEl) {
                btnEl.classList.remove('checked-in');
                btnEl.innerHTML = '<i class="fas fa-map-pin" aria-hidden="true"></i> Check In';
            }
            showToast(`Removed check-in for <strong>${escapeHTML(event ? event.title : 'event')}</strong>.`, { type: 'info' });
            
            const activeView = document.querySelector('.view.active');
            if (activeView && activeView.id === 'view-saved') {
                renderSaved();
            }
        }
        return;
    }

    // NEW CHECK-IN PATH
    const previousBadges = PASSPORT_BADGES.filter((b) => b.check(checkins, allEvents)).map((b) => b.id);

    const record = {
        id: strId,
        title: event ? event.title : 'TDU Event',
        category: event ? (event.category || event.type || 'Event') : 'Event',
        date: event ? event.date : '',
        timestamp: new Date().toISOString()
    };
    checkins.push(record);
    localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(checkins));

    if (btnEl) {
        btnEl.classList.add('checked-in');
        btnEl.innerHTML = '<i class="fas fa-check-circle" aria-hidden="true"></i> Checked In';
    }

    if (window.TDUCelebrate && typeof window.TDUCelebrate.calendarConfetti === 'function') {
        window.TDUCelebrate.calendarConfetti();
    }
    if (window.TDUHaptics) {
        window.TDUHaptics.success();
    }
    playAudioCue('checkin');

    const currentBadges = PASSPORT_BADGES.filter((b) => b.check(checkins, allEvents));
    const newBadges = currentBadges.filter((b) => !previousBadges.includes(b.id));

    if (newBadges.length > 0) {
        const badgeNames = newBadges.map((b) => `${b.icon} ${b.title}`).join(', ');
        showToast(`🎉 <strong>Checked In!</strong> New Badge: <strong>${escapeHTML(badgeNames)}</strong>`, { duration: 4500 });
    } else {
        showToast(`📍 <strong>Checked in!</strong> Added to your Rider Passport.`, { duration: 3500 });
    }

    trackAnalyticsEvent('rider_passport_checkin', getEventAnalyticsPayload(strId));

    const activeView = document.querySelector('.view.active');
    if (activeView && activeView.id === 'view-saved') {
        renderSaved();
    }
};
function renderRiderPassportWidget() {
    const checkins = getPassportCheckins();
    const unlockedBadges = PASSPORT_BADGES.filter((b) => b.check(checkins, allEvents));
    const unlockedIds = unlockedBadges.map((b) => b.id);
    const completionPct = Math.round((unlockedBadges.length / PASSPORT_BADGES.length) * 100);

    return `
        <section class="passport-widget" aria-labelledby="passport-widget-title">
            <div class="passport-header">
                <div class="passport-brand">
                    <span class="passport-icon">🪪</span>
                    <div>
                        <h3 id="passport-widget-title">Rider Passport</h3>
                        <p class="passport-subtitle">Local check-in achievements &amp; trail log</p>
                    </div>
                </div>
                <div class="passport-stats-pill">
                    <strong>${checkins.length}</strong> ${checkins.length === 1 ? 'Check-in' : 'Check-ins'}
                </div>
            </div>

            <div class="passport-progress-row">
                <div class="passport-progress-label">
                    <span>Badges Unlocked</span>
                    <strong>${unlockedBadges.length} of ${PASSPORT_BADGES.length} (${completionPct}%)</strong>
                </div>
                <div class="passport-progress-bar">
                    <div class="passport-progress-fill" style="width: ${completionPct}%;"></div>
                </div>
            </div>

            <div class="passport-badges-grid">
                ${PASSPORT_BADGES.map((badge) => {
                    const isUnlocked = unlockedIds.includes(badge.id);
                    return `
                        <div class="passport-badge-card ${isUnlocked ? 'unlocked' : 'locked'}">
                            <div class="badge-icon-box">${badge.icon}</div>
                            <div class="badge-info">
                                <div class="badge-title-row">
                                    <h4 class="badge-title">${escapeHTML(badge.title)}</h4>
                                    ${isUnlocked ? '<span class="badge-status-pill">Unlocked</span>' : '<span class="badge-status-pill locked-pill"><i class="fas fa-lock"></i></span>'}
                                </div>
                                <p class="badge-desc">${escapeHTML(badge.description)}</p>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </section>
    `;
}

/* ==========================================================================
   Data Fetching & Schedule Logic
   ========================================================================== */

async function fetchEvents() {
    try {
        const response = await fetch('./events.json?t=' + new Date().getTime());
        if (!response.ok) throw new Error('Could not load events.json');
        allEvents = await response.json();
        allEvents.sort((a, b) => {
            const dateA = a.date || '';
            const dateB = b.date || '';
            if (dateA !== dateB) return dateA.localeCompare(dateB);
            return (a.start_time || '').localeCompare(b.start_time || '');
        });
        updateSavedBadge();
        renderFeaturedEvents();
        renderRecommendationFlow();
        renderSchedule();
        initScheduleMap();
        handleEventDeepLink();
    } catch (error) {
        console.error('Fetch Error:', error);
        const container = document.getElementById('events-container');
        if (container) {
            container.innerHTML = `<p style='text-align:center; padding:20px; color:red;'>Error: ${escapeHTML(error.message)}</p>`;
        }
        const featuredContainer = document.getElementById('featured-events');
        if (featuredContainer) {
            featuredContainer.innerHTML = "<div class='placeholder-card'>Featured events will appear here as more TDU events are announced.</div>";
        }
    }
}

function handleEventDeepLink() {
    let params;
    try {
        params = new URLSearchParams(window.location.search);
    } catch (error) {
        return;
    }

    const planParam = params.get('plan');
    if (planParam) {
        const sharedIds = planParam.split(',').map((s) => s.trim()).filter(Boolean);
        const validEvents = allEvents.filter((event) => sharedIds.includes(String(event.id)));

        if (validEvents.length > 0) {
            let savedEvents = getSavedEvents();
            let addedCount = 0;
            validEvents.forEach((ev) => {
                const idStr = String(ev.id);
                if (!savedEvents.includes(idStr)) {
                    savedEvents.push(idStr);
                    addedCount++;
                }
            });
            localStorage.setItem('savedTDU', JSON.stringify(savedEvents));
            updateSavedBadge();
            showView('saved');
            showToast(`🎉 <strong>Imported ${validEvents.length} event${validEvents.length > 1 ? 's' : ''}</strong> from shared itinerary!`, { duration: 4500 });
            playAudioCue('export');
        }

        params.delete('plan');
        const query = params.toString();
        if (window.history && typeof window.history.replaceState === 'function') {
            window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
        }
        return;
    }

    const eventId = params.get('event');
    if (!eventId) return;

    params.delete('event');
    const query = params.toString();
    if (window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    }

    if (allEvents.some((event) => String(event.id) === eventId)) {
        window.openEventInSchedule(eventId, 'deep_link');
    }
}

window.handleScheduleSearch = function(query) {
    currentSearchQuery = (query || '').trim().toLowerCase();
    const clearBtn = document.getElementById('schedule-search-clear');
    if (clearBtn) {
        clearBtn.style.display = currentSearchQuery ? 'inline-flex' : 'none';
    }
    renderSchedule();
    updateScheduleMapMarkers();
};

window.clearScheduleSearch = function() {
    currentSearchQuery = '';
    const input = document.getElementById('schedule-search-input');
    if (input) input.value = '';
    const clearBtn = document.getElementById('schedule-search-clear');
    if (clearBtn) clearBtn.style.display = 'none';
    renderSchedule();
    updateScheduleMapMarkers();
};

function matchesSearchQuery(event, query) {
    if (!query) return true;
    const q = query.toLowerCase().trim();
    if (!q) return true;

    const title = String(event.title || '').toLowerCase();
    const desc = String(event.description || '').toLowerCase();
    const loc = String(event.location || '').toLowerCase();
    const finishLoc = String(event.finish_location || '').toLowerCase();
    const cat = String(event.category || '').toLowerCase();
    const type = String(event.type || '').toLowerCase();
    const rating = getEventRatingLabel(event).toLowerCase();
    const tags = Array.isArray(event.tags) ? event.tags.map((t) => String(t).toLowerCase()).join(' ') : '';
    const checkpoints = Array.isArray(event.checkpoints) ? event.checkpoints.map((c) => String(c.name || '')).join(' ').toLowerCase() : '';

    return title.includes(q)
        || desc.includes(q)
        || loc.includes(q)
        || finishLoc.includes(q)
        || cat.includes(q)
        || type.includes(q)
        || rating.includes(q)
        || tags.includes(q)
        || checkpoints.includes(q);
}

function matchesCategoryFilter(event, filter) {
    if (!filter || filter === 'All' || filter === '🏁 All') return true;
    const cat = String(event.category || '').toLowerCase();
    const type = String(event.type || '').toLowerCase();
    const tags = Array.isArray(event.tags) ? event.tags.map((t) => String(t).toLowerCase()) : [];
    const text = `${cat} ${type} ${event.title || ''} ${event.description || ''} ${tags.join(' ')}`.toLowerCase();
    const f = filter.toLowerCase();

    if (f.includes('coffee')) {
        return tags.includes('coffee') || tags.includes('hub');
    }
    if (f.includes('beer') || f.includes('social') || f.includes('pop-up') || f.includes('popups')) {
        return cat.includes('social') || type.includes('social') || cat.includes('pop-up') || cat.includes('popup') || tags.includes('beer') || tags.includes('social') || tags.includes('wine') || text.includes('beer') || text.includes('brewery') || text.includes('party');
    }
    if (f.includes('family')) {
        return cat.includes('family') || type.includes('family') || tags.includes('family') || tags.includes('kids');
    }
    if (f.includes('group rides') || f.includes('ride')) {
        return cat.includes('ride') || cat.includes('bunchies') || type.includes('ride') || tags.includes('ride') || tags.includes('bunchies');
    }
    if (f.includes('race') || f.includes('stages') || f.includes('stage')) {
        return cat.includes('stage') || type.includes('stage') || cat.includes('race') || tags.includes('race');
    }
    return text.includes(f);
}

function getFilteredScheduleEvents() {
    let displayEvents = allEvents.slice();

    if (currentHubFilter === 'tour-village') {
        displayEvents = displayEvents.filter(isTourVillageEvent);
    }

    if (currentSearchQuery) {
        displayEvents = displayEvents.filter((event) => matchesSearchQuery(event, currentSearchQuery));
    }

    if (currentDayFilter !== 'All') {
        displayEvents = displayEvents.filter((event) => event.date <= currentDayFilter && (event.end_date || event.date) >= currentDayFilter);
    }

    if (currentLumaFilter !== 'All') {
        displayEvents = displayEvents.filter((event) => matchesCategoryFilter(event, currentLumaFilter));
    }

    return displayEvents;
}

function renderSchedule() {
    const container = document.getElementById('events-container');
    if (!container) return;
    container.innerHTML = currentHubFilter === 'tour-village'
        ? `<div class="schedule-hub-filter" role="status">
               <strong>Events at the Village · Victoria Square / Tarntanyangga</strong>
               <button type="button" class="btn btn-outline-primary" onclick="clearTourVillageFilter()">Show all venues</button>
           </div>`
        : '';

    const displayEvents = getFilteredScheduleEvents();

    if (displayEvents.length === 0) {
        container.innerHTML += "<p style='text-align:center; padding:30px; color:#666;'>No events found for this selection.</p>";
        return;
    }

    const savedEvents = getSavedEvents();
    const hasSponsoredEvent = allEvents.some((ev) => ev && ev.is_sponsored === true);
    let stageCount = 0;
    let fallbackInjected = false;

    const sponsorFallbackHTML = `
        <div class="card event-card sponsor-showcase-card">
            <div class="event-badges">
                <span class="tag sponsor-tag"><i class="fas fa-bullhorn"></i> PARTNER SPOTLIGHT</span>
            </div>
            <h3 class="event-title">Spotlight Your Cycling Brand</h3>
            <p class="event-desc">Put your brand, cafe, or club ride in front of thousands of spectators and riders during TDU week.</p>
            <div class="card-actions">
                <a href="mailto:callas1894@gmail.com?subject=My%20TDU%20Partner%20Inquiry" class="btn btn-outline-primary">
                    <i class="far fa-envelope"></i> Inquire for Placements
                </a>
            </div>
        </div>
    `;

    displayEvents.forEach((event, index) => {
        const eventId = String(event.id || index + 1);
        const isSaved = savedEvents.includes(eventId);
        container.innerHTML += createEventCardHTML(event, eventId, isSaved);

        const isStage = event.category === 'Race Stages' || event.type === 'Race Stage';
        if (isStage) {
            stageCount++;
            if (!hasSponsoredEvent && !fallbackInjected && stageCount === 2) {
                container.innerHTML += sponsorFallbackHTML;
                fallbackInjected = true;
            }
        }
    });

    if (window.TDUMotion) window.TDUMotion.revealCards(container);
}

function renderFeaturedEvents() {
    const container = document.getElementById('featured-events');
    if (!container) return;

    const featuredEvents = allEvents
        .filter((event) => event.featured === true)
        .sort((a, b) => {
            const priorityA = Number.isFinite(Number(a.featured_priority)) ? Number(a.featured_priority) : Number.MAX_SAFE_INTEGER;
            const priorityB = Number.isFinite(Number(b.featured_priority)) ? Number(b.featured_priority) : Number.MAX_SAFE_INTEGER;
            if (priorityA !== priorityB) return priorityA - priorityB;
            return String(a.date || '').localeCompare(String(b.date || ''));
        })
        .slice(0, 2);

    if (!featuredEvents.length) {
        container.innerHTML = "<div class='placeholder-card'>Featured events will appear here as more TDU events are announced.</div>";
        return;
    }

    container.innerHTML = featuredEvents.map((event, index) => {
        const eventId = String(event.id || index + 1);
        const type = getEventType(event);
        const rating = getEventRatingVibes(event);
        const sponsorName = getSponsorName(event);
        const isSponsored = getFeaturedReason(event) === 'sponsored';
        const metaParts = [
            formatDate(event.date),
            event.category || type,
            rating ? `TDU rating: ${rating}` : ''
        ].filter(Boolean);

        return `
            <article class="featured-card">
                ${isSponsored ? `<div class="event-badges"><span class="tag secondary-tag">Sponsored${sponsorName ? ` · ${escapeHTML(sponsorName)}` : ''}</span></div>` : ''}
                <div class="featured-meta">${metaParts.map((part) => `<span>${escapeHTML(part)}</span>`).join('')}</div>
                <h3>${escapeHTML(event.title || 'Featured event')}</h3>
                <button class="btn btn-primary featured-action" onclick="openEventInSchedule('${escapeHTML(eventId)}', 'featured')">View in schedule</button>
            </article>
        `;
    }).join('');
}

function isValidCheckpointCoords(coords) {
    if (typeof coords !== 'string') return false;
    const match = coords.trim().match(/^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/);
    if (!match) return false;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    return latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

function calculateEventEndTime(event) {
    const unknown = { time: '', minutes: null, isEstimated: false };
    if (!event || typeof event !== 'object') return unknown;

    const declaredEnd = timeToMinutes(event.end_time);
    if (declaredEnd !== null) {
        return { time: minutesToTimeString(declaredEnd), minutes: declaredEnd, isEstimated: false };
    }

    const start = timeToMinutes(event.start_time);
    if (start === null) return unknown;

    const distanceValue = Number(event.distance_km);
    const distance = Number.isFinite(distanceValue) && distanceValue > 0 ? distanceValue : DEFAULT_RIDE_DISTANCE_KM;
    const elevationValue = Number(event.elevation_m);
    const elevation = Number.isFinite(elevationValue) && elevationValue > 0 ? elevationValue : DEFAULT_RIDE_ELEVATION_M;

    const movingMinutes = (distance / RIDE_AVERAGE_SPEED_KMH) * 60;
    const climbingMinutes = (elevation / RIDE_ELEVATION_PER_HOUR_M) * 60;
    const endMinutes = Math.round(start + movingMinutes + climbingMinutes + RIDE_BUFFER_MINUTES);
    const time = minutesToTimeString(endMinutes);

    return { time, minutes: timeToMinutes(time), isEstimated: true };
}

function minutesToTimeString(totalMinutes) {
    const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
    const hours = Math.floor(normalized / 60);
    const minutes = normalized % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function hasRideDistanceData(event) {
    if (!event || typeof event !== 'object') return false;
    const distance = Number(event.distance_km);
    return Number.isFinite(distance) && distance > 0;
}

function parseCoordinates(coords) {
    if (!coords) return null;

    let latitude = null;
    let longitude = null;

    if (typeof coords === 'string') {
        if (!isValidCheckpointCoords(coords)) return null;
        const parts = coords.trim().split(',');
        latitude = Number(parts[0]);
        longitude = Number(parts[1]);
    } else if (Array.isArray(coords) && coords.length >= 2) {
        latitude = Number(coords[0]);
        longitude = Number(coords[1]);
    } else if (typeof coords === 'object') {
        latitude = Number(coords.lat !== undefined ? coords.lat : coords.latitude);
        longitude = Number(coords.lng !== undefined ? coords.lng : (coords.lon !== undefined ? coords.lon : coords.longitude));
    }

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;

    return { lat: latitude, lng: longitude };
}

function getStageMapCheckpoints(event) {
    if (!event || !Array.isArray(event.checkpoints)) return [];

    return event.checkpoints
        .map((checkpoint) => {
            const coords = parseCoordinates(checkpoint && checkpoint.coords);
            if (!coords) return null;
            const passTimes = Array.isArray(checkpoint.pass_times) ? checkpoint.pass_times : [];
            const firstPass = passTimes
                .map((time) => timeToMinutes(time))
                .filter((minutes) => minutes !== null)
                .sort((a, b) => a - b)[0];
            const url = getSafeExternalUrl(checkpoint.url);
            return {
                name: String(checkpoint.name || 'Checkpoint'),
                description: String(checkpoint.description || ''),
                address: checkpoint.address ? String(checkpoint.address) : '',
                location: String(checkpoint.location || ''),
                type: String(checkpoint.type || ''),
                brand_logo: getBrandLogoPath(checkpoint),
                url,
                urlLabel: url ? String(checkpoint.url_label || 'View route') : '',
                passTimes: passTimes.map(String),
                firstPass: firstPass === undefined ? Number.POSITIVE_INFINITY : firstPass,
                lat: coords.lat,
                lng: coords.lng
            };
        })
        .filter(Boolean)
        .sort((a, b) => a.firstPass - b.firstPass);
}

// Only bundled same-origin route files are linked so the download attribute works and data can't inject URLs.
function getStageGpxUrl(event) {
    const url = event && typeof event.gpx_url === 'string' ? event.gpx_url.trim() : '';
    return /^\.\/routes\/[A-Za-z0-9_-]+\.gpx$/.test(url) ? url : '';
}

function getGpxDownloadName(event) {
    const name = String((event && (event.name || event.title)) || 'Stage')
        .replace(/[^A-Za-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-');
    return `TDU-2027-${name || 'Stage'}.gpx`;
}

function renderStageGpxLink(event, eventId, extraClass = '') {
    const gpxUrl = getStageGpxUrl(event);
    if (!gpxUrl) return '';
    return `<a href="${escapeHTML(gpxUrl)}" download="${escapeHTML(getGpxDownloadName(event))}" class="btn btn-secondary-action btn-gpx ${extraClass}" onclick="trackEventAction('download_gpx', '${escapeHTML(eventId)}')"><svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 19h16"/></svg> Download GPX (Garmin / Wahoo)</a>`;
}

function getSafeExternalUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
        const url = new URL(value.trim());
        return url.protocol === 'https:' ? url.href : '';
    } catch (error) {
        return '';
    }
}

function isRideWithGpsUrl(href) {
    if (!href) return false;
    try {
        const host = new URL(href).hostname.toLowerCase();
        return host === 'ridewithgps.com' || host.endsWith('.ridewithgps.com');
    } catch (error) {
        return false;
    }
}

function renderRideWithGpsLink(event, eventId, extraClass = '') {
    const href = getSafeExternalUrl(event && event.route_url);
    if (!isRideWithGpsUrl(href)) return '';
    const label = String(event.route_label || '').trim();
    return `<a href="${escapeHTML(href)}" target="_blank" rel="noopener" class="btn btn-rwgps ${extraClass}" onclick="trackEventAction('open_rwgps_route', '${escapeHTML(eventId)}')">
        <i class="fas fa-route" aria-hidden="true"></i>
        <span>View Route on Ride with GPS${label ? `<span class="btn-rwgps-label">${escapeHTML(label)}</span>` : ''}</span>
    </a>`;
}

function getEventScheduleRows(event) {
    if (!event || !Array.isArray(event.schedule)) return [];
    return event.schedule
        .map((row) => {
            if (!row || typeof row !== 'object') return null;
            const distance = Number(row.distance_km);
            return {
                category: String(row.category || '').trim(),
                distance: Number.isFinite(distance) && distance > 0 ? `${distance} km` : '',
                start: formatTime(row.start),
                firstFinish: formatTime(row.first_finish),
                lastFinish: formatTime(row.last_finish),
                finish: formatTime(row.finish)
            };
        })
        .filter((row) => row && row.category && row.start);
}

function getEventScheduleLines(event) {
    return getEventScheduleRows(event).map((row) => {
        const parts = [`Start ${row.start}`];
        if (row.firstFinish) parts.push(`First finisher ${row.firstFinish}`);
        if (row.lastFinish) parts.push(`Last finisher ${row.lastFinish}`);
        if (row.finish) parts.push(`Est. finish ${row.finish}`);
        return `• ${row.category}${row.distance ? ` (${row.distance})` : ''}: ${parts.join(' | ')}`;
    });
}

function renderEventSchedule(event) {
    const rows = getEventScheduleRows(event);
    if (!rows.length) return '';
    const hasFinisherWindow = rows.some((row) => row.firstFinish || row.lastFinish);
    const columns = hasFinisherWindow
        ? [['start', 'Start'], ['firstFinish', 'First finisher'], ['lastFinish', 'Last finisher']]
        : [['start', 'Start'], ['finish', 'Est. finish']];
    const title = String(event.schedule_title || 'Schedule').trim();

    return `
        <div class="event-schedule">
            <div class="event-schedule-title"><i class="far fa-clock" aria-hidden="true"></i> ${escapeHTML(title)}</div>
            <div class="event-schedule-scroll">
            <table class="event-schedule-table">
                <thead>
                    <tr><th scope="col">Category</th>${columns.map(([, label]) => `<th scope="col">${escapeHTML(label)}</th>`).join('')}</tr>
                </thead>
                <tbody>
                    ${rows.map((row) => `
                        <tr>
                            <th scope="row">${escapeHTML(row.category)}${row.distance ? `<span class="event-schedule-distance">${escapeHTML(row.distance)}</span>` : ''}</th>
                            ${columns.map(([key]) => `<td>${escapeHTML(row[key] || '—')}</td>`).join('')}
                        </tr>
                    `).join('')}
                </tbody>
            </table>
            </div>
        </div>
    `;
}

const EVENT_HIGHLIGHT_ICONS = {
    gravel: 'fa-road',
    hub: 'fa-champagne-glasses'
};

function renderEventHighlights(event) {
    if (!event || !Array.isArray(event.highlights)) return '';
    const items = event.highlights
        .filter((item) => item && typeof item === 'object' && String(item.label || '').trim())
        .map((item) => {
            const type = Object.prototype.hasOwnProperty.call(EVENT_HIGHLIGHT_ICONS, item.type) ? item.type : 'default';
            const icon = EVENT_HIGHLIGHT_ICONS[type] || 'fa-star';
            const detail = String(item.detail || '').trim();
            return `
                <div class="event-highlight event-highlight-${type}">
                    <i class="fas ${icon}" aria-hidden="true"></i>
                    <div>
                        <strong>${escapeHTML(item.label)}</strong>
                        ${detail ? `<span>${escapeHTML(detail)}</span>` : ''}
                    </div>
                </div>
            `;
        });
    return items.length ? `<div class="event-highlights">${items.join('')}</div>` : '';
}

function getEventCoords(event) {
    if (!event || typeof event !== 'object') return null;
    return parseCoordinates(event.coords || event.start_coords || event.location_coords);
}

function escapeXML(value) {
    return String(value === undefined || value === null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function buildTransferGPX(originName, origin, destName, dest) {
    const trackName = `TDU Transfer: ${originName || 'Start'} to ${destName || 'Finish'}`;
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<gpx version="1.1" creator="TDU PWA" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">',
        '  <metadata>',
        `    <name>${escapeXML(trackName)}</name>`,
        '  </metadata>',
        `  <wpt lat="${origin.lat}" lon="${origin.lng}"><name>${escapeXML(originName || 'Start')}</name></wpt>`,
        `  <wpt lat="${dest.lat}" lon="${dest.lng}"><name>${escapeXML(destName || 'Finish')}</name></wpt>`,
        '  <trk>',
        `    <name>${escapeXML(trackName)}</name>`,
        '    <trkseg>',
        `      <trkpt lat="${origin.lat}" lon="${origin.lng}"></trkpt>`,
        `      <trkpt lat="${dest.lat}" lon="${dest.lng}"></trkpt>`,
        '    </trkseg>',
        '  </trk>',
        '</gpx>'
    ].join('\n');
}

function buildTransferFileName(destName) {
    const safeName = String(destName || 'Route')
        .replace(/[^a-z0-9]+/gi, '_')
        .replace(/^_+|_+$/g, '');
    return `TDU_Transfer_${safeName || 'Route'}.gpx`;
}

function buildBrouterUrl(origin, dest) {
    return `https://brouter.de/brouter-web/#map=${BROUTER_MAP_CENTRE}&lonlats=${origin.lng},${origin.lat}|${dest.lng},${dest.lat}&profile=trekking`;
}

function downloadTransferGPX(originName, originCoords, destName, destCoords) {
    const origin = parseCoordinates(originCoords);
    const dest = parseCoordinates(destCoords);

    if (!origin || !dest) {
        alert('Sorry, this transfer does not have valid coordinates for a GPX route yet.');
        return false;
    }

    const gpxContent = buildTransferGPX(originName, origin, destName, dest);
    const blob = new Blob([gpxContent], { type: 'application/gpx+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildTransferFileName(destName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 0);

    trackAnalyticsEvent('download_transfer_gpx', {
        transfer_origin: String(originName || ''),
        transfer_destination: String(destName || '')
    });

    return true;
}

function isTransferEvent(event) {
    if (getEventType(event).toLowerCase() === 'race stage') return false;
    const eventKind = `${event.category || ''} ${event.type || ''}`.toLowerCase();
    return ['ride', 'social', 'pop-up', 'popup'].some((kind) => eventKind.includes(kind));
}

function generateItineraryInsights(savedEvents) {
    const eventsByDate = savedEvents.reduce((groups, event) => {
        if (!event || typeof event.date !== 'string' || !event.date.trim()) return groups;
        const date = event.date.trim();
        if (!groups[date]) groups[date] = [];
        groups[date].push(event);
        return groups;
    }, {});
    const insights = [];

    Object.values(eventsByDate).forEach((events) => {
        const timedEvents = events
            .map((event) => {
                const endInfo = calculateEventEndTime(event);
                return {
                    event,
                    start: timeToMinutes(event.start_time),
                    end: endInfo.minutes,
                    endTime: endInfo.time,
                    isEstimatedEnd: endInfo.isEstimated
                };
            })
            .filter((item) => item.start !== null && item.end !== null && item.end >= item.start)
            .sort((a, b) => a.start - b.start);

        timedEvents.forEach((current, index) => {
            timedEvents.slice(index + 1).forEach((next) => {
                const isRaceStage = (item) => getEventType(item.event).toLowerCase() === 'race stage';
                const isRide = (item) => !isRaceStage(item) && isRideEvent(item.event);
                const ride = isRide(current) && isRaceStage(next) ? current
                    : (isRide(next) && isRaceStage(current) ? next : null);
                const stage = ride === current ? next : current;
                if (ride && ride.start <= stage.start && stage.start < ride.end) {
                    const rideEndLabel = `~${formatTime(ride.endTime)}${ride.isEstimatedEnd ? ' (estimated)' : ''}`;
                    insights.push({
                        type: 'warning',
                        title: '⚠️ Schedule Conflict',
                        text: `⚡ Stage ${stage.event.title || 'race stage'} starts at ${formatTime(stage.event.start_time)} while your ride is still in progress (ends ${rideEndLabel}). Use the spectator transfer tip below to intercept the peloton on course!`
                    });
                    return;
                }

                const gap = next.start - current.end;
                if (gap >= 20) return;
                const endLabel = `${formatTime(current.endTime)}${current.isEstimatedEnd ? ' (estimated)' : ''}`;
                insights.push({
                    type: 'warning',
                    title: '⚠️ Schedule Conflict',
                    text: `${current.event.title || 'Earlier event'} ends at ${endLabel}, leaving under 20 mins before ${next.event.title || 'next event'} starts at ${formatTime(next.event.start_time)}.`
                });
            });
        });

        const stages = events.filter((event) =>
            getEventType(event).toLowerCase() === 'race stage'
            && Array.isArray(event.checkpoints)
            && event.checkpoints.length
        );
        const morningEvents = events
            .map((event) => ({ event, endInfo: calculateEventEndTime(event) }))
            .filter(({ event, endInfo }) =>
                isTransferEvent(event)
                && endInfo.minutes !== null
                && endInfo.minutes <= timeToMinutes('12:30')
                && String(event.location || '').trim()
            );

        morningEvents.forEach(({ event: morningEvent, endInfo }) => {
            const eventEnd = endInfo.minutes;
            stages.forEach((stage) => {
                const feasibleCheckpoints = stage.checkpoints
                    .filter((checkpoint) => {
                        const deadline = timeToMinutes(checkpoint && checkpoint.arrival_deadline);
                        const passTimes = checkpoint && Array.isArray(checkpoint.pass_times)
                            ? checkpoint.pass_times.filter((time) => timeToMinutes(time) !== null)
                            : [];
                        return checkpoint
                            && String(checkpoint.name || '').trim()
                            && isValidCheckpointCoords(checkpoint.coords)
                            && deadline !== null
                            && deadline >= eventEnd + 45
                            && passTimes.length;
                    })
                    .map((checkpoint) => ({
                        ...checkpoint,
                        validPassTimes: checkpoint.pass_times
                            .filter((time) => timeToMinutes(time) !== null)
                            .sort((a, b) => timeToMinutes(a) - timeToMinutes(b))
                    }))
                    .sort((a, b) =>
                        b.validPassTimes.length - a.validPassTimes.length
                        || timeToMinutes(a.arrival_deadline) - timeToMinutes(b.arrival_deadline)
                    );

                const checkpoint = feasibleCheckpoints[0];
                if (!checkpoint) return;

                const originName = String(morningEvent.location).trim();
                const originCoords = getEventCoords(morningEvent);
                const destCoords = parseCoordinates(checkpoint.coords);
                const finishLabel = `${formatTime(endInfo.time)}${endInfo.isEstimated ? ' (estimated finish)' : ''}`;
                const route = originCoords && destCoords
                    ? {
                        originName,
                        originCoords: `${originCoords.lat},${originCoords.lng}`,
                        destName: String(checkpoint.name).trim(),
                        destCoords: `${destCoords.lat},${destCoords.lng}`,
                        brouterUrl: buildBrouterUrl(originCoords, destCoords)
                    }
                    : null;

                insights.push({
                    type: 'suggestion',
                    title: '💡 Smart Spectator Transfer Tip',
                    text: `After ${morningEvent.title || 'your morning event'} finishes at ${finishLabel}, cycle to ${checkpoint.name}. The peloton passes from ${formatTimeRange(checkpoint.validPassTimes[0], checkpoint.validPassTimes[checkpoint.validPassTimes.length - 1])}!`,
                    note: route
                        ? 'Allow at least 45 minutes to transfer. Download the GPX for your head unit, or open the route in BRouter to fine-tune it.'
                        : 'Allow at least 45 minutes to transfer. This conservative buffer assumes a 20–25 km/h cycling pace because the event data has no origin coordinates.',
                    route
                });
            });
        });
    });

    renderItineraryInsights(insights);
}

function renderInsightRouteActions(route) {
    if (!route) return '';
    return `
            <div class="insight-actions">
                <button
                    type="button"
                    class="btn-gpx"
                    data-origin-name="${escapeHTML(route.originName)}"
                    data-origin-coords="${escapeHTML(route.originCoords)}"
                    data-dest-name="${escapeHTML(route.destName)}"
                    data-dest-coords="${escapeHTML(route.destCoords)}"
                    onclick="downloadTransferGPX(this.dataset.originName, this.dataset.originCoords, this.dataset.destName, this.dataset.destCoords)"
                ><svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 19h16"/></svg> Download GPX</button>
                <a class="btn-brouter" href="${escapeHTML(route.brouterUrl)}" target="_blank" rel="noopener noreferrer"><svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M8 5h11v11"/></svg> Open in BRouter</a>
            </div>`;
}

function renderItineraryInsights(insights) {
    const list = document.getElementById('drawer-insights-list');
    const bar = document.getElementById('smart-assistant-bar');
    const summary = document.getElementById('assistant-summary-text');

    if (list) {
        list.innerHTML = insights.map((insight) => `
        <article class="insight-card ${insight.type}" ${insight.type === 'warning' ? 'role="alert"' : 'role="status"'}>
            <h4>${escapeHTML(insight.title)}</h4>
            <p>${escapeHTML(insight.text)}</p>
            ${insight.note ? `<p class="insight-note">${escapeHTML(insight.note)}</p>` : ''}
            ${renderInsightRouteActions(insight.route)}
        </article>
    `).join('');
    }

    if (summary) {
        const warnings = insights.filter((insight) => insight.type === 'warning').length;
        const suggestions = insights.length - warnings;
        const parts = [];
        if (warnings) parts.push(`${warnings} schedule ${warnings === 1 ? 'conflict' : 'conflicts'}`);
        if (suggestions) parts.push(`${suggestions} transfer ${suggestions === 1 ? 'tip' : 'tips'}`);
        summary.textContent = parts.length ? parts.join(' • ') : 'Insights available';
    }

    if (bar) {
        bar.classList.toggle('hidden', insights.length === 0);
    }

    if (!insights.length) {
        toggleAssistantDrawer(false);
    }
}

function toggleAssistantDrawer(show) {
    const overlay = document.getElementById('assistant-drawer-overlay');
    if (!overlay) return;

    const shouldOpen = show === true;
    const wasOpen = overlay.classList.contains('open');
    overlay.classList.toggle('open', shouldOpen);
    overlay.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');

    if (shouldOpen) {
        const closeButton = overlay.querySelector('.close-btn');
        if (closeButton) closeButton.focus();
    } else if (wasOpen) {
        const bar = document.getElementById('smart-assistant-bar');
        if (bar && !bar.classList.contains('hidden')) bar.focus();
    }
}

function handleAssistantBarKeydown(event) {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    toggleAssistantDrawer(true);
}

document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const overlay = document.getElementById('assistant-drawer-overlay');
    if (overlay && overlay.classList.contains('open')) toggleAssistantDrawer(false);
});

function renderSaved() {
    const container = document.getElementById('saved-events-container');
    if (!container) return;
    container.innerHTML = '';

    const passportHTML = renderRiderPassportWidget();
    const savedEvents = getSavedEvents();
    const displayEvents = allEvents.filter((e) => savedEvents.includes(String(e.id)));
    generateItineraryInsights(displayEvents);

    let savedEventsHTML = '';
    if (displayEvents.length === 0) {
        savedEventsHTML = `
            <div style="text-align:center; padding:30px 20px; color:#666; background:white; border-radius:16px; border:1px solid #e0e0e0; margin-top:16px;">
                <i class="far fa-heart" style="font-size:2.2rem; color:#ccc; margin-bottom:10px; display:block;"></i>
                <p style="margin:0 0 8px 0; font-weight:700;">No saved events yet</p>
                <p style="margin:0; font-size:0.85rem; color:#888;">Tap the heart icon on any event in the Schedule to pin it to your personal itinerary.</p>
            </div>
        `;
    } else {
        savedEventsHTML = '<div class="saved-cards-list" style="margin-top:16px;">' +
            displayEvents.map((event, index) => {
                const eventId = String(event.id || index + 1);
                return createEventCardHTML(event, eventId, true);
            }).join('') +
            '</div>';
    }

    container.innerHTML = passportHTML + savedEventsHTML;
}

function createChoiceButtons(buttons, selectedValue, onClickName) {
    return buttons.map((button) => `
        <button
            type="button"
            class="choice-btn ${selectedValue === button.id ? 'active' : ''}"
            aria-pressed="${selectedValue === button.id ? 'true' : 'false'}"
            onclick="${onClickName}('${button.id}')"
        >
            ${escapeHTML(button.label)}
        </button>
    `).join('');
}

function renderRecommendationFlow() {
    const launchBtn = document.getElementById('recommendation-launch-btn');
    const flow = document.getElementById('recommendation-flow');
    const intentButtons = document.getElementById('recommendation-intent-buttons');
    const stepTwo = document.getElementById('recommendation-step-two');
    const optionButtons = document.getElementById('recommendation-option-buttons');
    const backBtn = document.getElementById('recommendation-back-btn');
    const results = document.getElementById('recommendation-results');

    if (!launchBtn || !flow || !intentButtons || !stepTwo || !optionButtons || !backBtn || !results) return;

    launchBtn.setAttribute('aria-expanded', recommendationState.isOpen ? 'true' : 'false');
    flow.hidden = !recommendationState.isOpen;
    intentButtons.innerHTML = createChoiceButtons(INTENT_BUTTONS, recommendationState.intent, 'selectRecommendationIntent');

    const options = RECOMMENDATION_OPTIONS[recommendationState.intent] || [];
    stepTwo.hidden = !recommendationState.intent;
    optionButtons.innerHTML = recommendationState.intent
        ? createChoiceButtons(options, recommendationState.option, 'selectRecommendationOption')
        : '';

    backBtn.hidden = !recommendationState.intent;

    if (!recommendationState.isOpen) {
        results.innerHTML = '';
        return;
    }

    if (!recommendationState.intent) {
        results.innerHTML = "<p class='helper-copy'>Start with one of the three intent buttons above.</p>";
        return;
    }

    if (!recommendationState.option) {
        const intentCopy = recommendationState.intent === 'ride'
            ? 'We will only suggest participatory ride events here.'
            : recommendationState.intent === 'watch'
                ? 'We will only suggest race stages here.'
                : 'We will only suggest social, family, food, or featured community events here.';
        results.innerHTML = `<p class='helper-copy'>${intentCopy}</p>`;
        return;
    }

    const result = getRecommendationResult(recommendationState.intent, recommendationState.option);

    if (!result.matches.length) {
        results.innerHTML = `<div class="placeholder-card">${escapeHTML(result.emptyMessage)}</div>`;
        return;
    }

    results.innerHTML = `
        <div class="helper-copy">${escapeHTML(result.summary)}</div>
        <div class="recommendation-list">
            ${result.matches.map(({ event, reason }, index) => {
                const rating = getEventRatingVibes(event);
                const meta = [getEventType(event) || event.category, formatDate(event.date), rating ? `TDU rating: ${rating}` : ''].filter(Boolean).join(' • ');
                const eventId = String(event.id || index + 1);
                return `
                    <article class="recommendation-card">
                        <div class="recommendation-meta">${escapeHTML(meta)}</div>
                        <h3>${escapeHTML(event.title || 'Recommended event')}</h3>
                        <p>${escapeHTML(reason)}</p>
                        <button class="btn btn-primary recommendation-action" onclick="openEventInSchedule('${escapeHTML(eventId)}', 'recommendation')">View in schedule</button>
                    </article>
                `;
            }).join('')}
        </div>
    `;

    trackAnalyticsEvent('open_recommendation_result', {
        recommendation_intent: recommendationState.intent,
        recommendation_option: recommendationState.option,
        result_count: result.matches.length,
        top_result_id: result.matches[0] ? String(result.matches[0].event.id || '') : ''
    });
}

function matchRecommendationOption(event, intent, optionId) {
    const tags = getEventTags(event);

    if (intent === 'ride') {
        if (!isRideEvent(event)) return false;
        const profile = getRideRecommendationProfile(event);
        if (optionId === 'hills') return profile.hills;
        if (optionId === 'gravel') return tags.includes('gravel');
        if (optionId === 'easy-social') return profile.easySocial;
        if (optionId === 'fast-flat') return profile.fastFlat;
        return false;
    }

    if (intent === 'watch') {
        if (!isWatchEvent(event)) return false;
        if (optionId === 'climbing') return tags.includes('climbing') || tags.includes('hills');
        if (optionId === 'coastal') return tags.includes('coastal');
        if (optionId === 'city') return tags.includes('city');
        if (optionId === 'any-stage') return true;
        return false;
    }

    if (intent !== 'social' || !isSocialEvent(event)) return false;
    if (optionId === 'coffee') return tags.includes('coffee');
    if (optionId === 'beer-atmosphere') return tags.some((tag) => ['beer', 'food', 'drink', 'party', 'music', 'festival', 'hub', 'live-stream', 'atmosphere', 'spectator'].includes(tag));
    if (optionId === 'family-friendly') return tags.includes('family');
    if (optionId === 'featured') return tags.includes('featured');
    return false;
}

function getRecommendationSummary(intent, optionId, count) {
    if (intent === 'ride') {
        return `${count} ride option${count > 1 ? 's' : ''} matched for ${formatOptionLabel(optionId)}.`;
    }
    if (intent === 'watch') {
        return `${count} race option${count > 1 ? 's' : ''} matched for ${formatOptionLabel(optionId)}.`;
    }
    return `${count} social option${count > 1 ? 's' : ''} matched for ${formatOptionLabel(optionId)}.`;
}

function getRecommendationEmptyMessage(intent) {
    if (intent === 'ride') {
        return 'No ride matches yet. Group rides, gravel options, and social spins will appear here as they are added.';
    }
    if (intent === 'social') {
        return 'No social matches yet. Clubhouses, coffee stops, festivals, and family events will appear here as they are added.';
    }
    return 'No matching races were found for that choice just now.';
}

function buildRecommendationReason(event, intent, optionId) {
    const rating = getEventRatingVibes(event);
    const area = String(event.finish_location || event.location || '').trim();

    if (intent === 'watch') {
        if (optionId === 'climbing') {
            return `Watch the race in ${area || 'the Adelaide Hills'} for a climbing-focused race option${rating ? ` with ${rating}.` : '.'}`;
        }
        if (optionId === 'coastal') {
            return `Watch the race in ${area || 'a coastal setting'} for a seaside race day${rating ? ` with ${rating}.` : '.'}`;
        }
        if (optionId === 'city') {
            return `Watch the race in ${area || 'a city setting'} for a city-based race option${rating ? ` with ${rating}.` : '.'}`;
        }
        return `Watch the race in ${area || 'South Australia'} on ${formatDate(event.date)}${rating ? ` with ${rating}.` : '.'}`;
    }

    if (intent === 'ride') {
        return `This ${String(getEventType(event) || event.category || 'ride event').toLowerCase()} matched your ${formatOptionLabel(optionId)} ride preference${rating ? ` and carries ${rating}.` : '.'}`;
    }

    return `This ${String(getEventType(event) || event.category || 'social event').toLowerCase()} matched your ${formatOptionLabel(optionId)} social pick${rating ? ` and carries ${rating}.` : '.'}`;
}

function getRecommendationResult(intent, optionId) {
    const options = Object.prototype.hasOwnProperty.call(RECOMMENDATION_OPTIONS, intent) ? RECOMMENDATION_OPTIONS[intent] : null;
    if (!options || !options.some((option) => option.id === optionId)) {
        throw new RangeError(`Unknown recommendation choice: ${intent}/${optionId}`);
    }
    const eligibleEvents = allEvents
        .filter((event) => getEventStatus(event) !== 'cancelled')
        .filter((event) => {
            if (intent === 'ride') return isRideEvent(event);
            if (intent === 'watch') return isWatchEvent(event);
            return isSocialEvent(event);
        });

    let candidates = eligibleEvents.filter((event) => matchRecommendationOption(event, intent, optionId));
    if (intent === 'social') {
        const nonRides = candidates.filter((event) => !isRideEvent(event));
        if (nonRides.length) candidates = nonRides;
    }
    const priority = (event) => {
        if (intent === 'watch' && optionId === 'city') return Number(isCityCentreEvent(event));
        if (intent === 'social' && optionId === 'beer-atmosphere') {
            const tags = getEventTags(event);
            if (!isRideEvent(event) && tags.some((tag) => ['hub', 'festival', 'party', 'music', 'live-stream', 'atmosphere'].includes(tag))) return 2;
            if (isWatchEvent(event)) return 1;
        }
        return 0;
    };
    const matches = candidates
        .sort((a, b) => {
            const preference = priority(b) - priority(a);
            if (preference) return preference;
            if (a.featured !== b.featured) return a.featured ? -1 : 1;
            return String(a.date || '').localeCompare(String(b.date || ''));
        })
        .slice(0, 3)
        .map((event) => ({
            event,
            reason: buildRecommendationReason(event, intent, optionId)
        }));

    return {
        summary: getRecommendationSummary(intent, optionId, matches.length),
        matches,
        emptyMessage: getRecommendationEmptyMessage(intent)
    };
}

function resetScheduleFilters() {
    currentSearchQuery = '';
    const input = document.getElementById('schedule-search-input');
    if (input) input.value = '';
    const clearBtn = document.getElementById('schedule-search-clear');
    if (clearBtn) clearBtn.style.display = 'none';

    currentDayFilter = 'All';
    currentLumaFilter = 'All';
    currentHubFilter = '';

    document.querySelectorAll('#luma-category-filters .luma-pill').forEach((button) => {
        button.classList.toggle('active', button.textContent.includes('All'));
    });
    document.querySelectorAll('#day-filters .filter-btn').forEach((button) => {
        button.classList.toggle('active', button.textContent.trim() === 'All Days');
    });
}

window.openEventInSchedule = function(eventId, source = 'schedule') {
    trackAnalyticsEvent('view_in_schedule_click', {
        source,
        ...getEventAnalyticsPayload(eventId)
    });
    resetScheduleFilters();
    showView('schedule');
    renderSchedule();
    updateScheduleMapMarkers();

    window.requestAnimationFrame(() => {
        highlightEventCard(eventId);
    });
};

window.showTourVillageEvents = function() {
    resetScheduleFilters();
    currentHubFilter = 'tour-village';
    if (isMobileScheduleMapActive) toggleMobileScheduleView();
    showView('schedule');
    window.requestAnimationFrame(() => {
        const container = document.getElementById('events-container');
        if (container) container.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
};

window.clearTourVillageFilter = function() {
    currentHubFilter = '';
    renderSchedule();
    updateScheduleMapMarkers();
};

/* ==========================================================================
   Event Card HTML Generator & Lifecycle Status
   ========================================================================== */

function getEventLifecycleStatus(event) {
    if (!event || !event.date) {
        return { status: 'upcoming', label: 'UPCOMING', className: 'status-upcoming' };
    }

    const now = new Date();
    const dateParts = String(event.date).trim().split('-');
    if (dateParts.length !== 3) {
        return { status: 'upcoming', label: 'UPCOMING', className: 'status-upcoming' };
    }

    const year = parseInt(dateParts[0], 10);
    const month = parseInt(dateParts[1], 10) - 1;
    const day = parseInt(dateParts[2], 10);

    const startMinutes = timeToMinutes(event.start_time) ?? 0;
    const calculatedEnd = calculateEventEndTime(event);
    const endMinutes = timeToMinutes(event.end_time) ?? (calculatedEnd.minutes ?? (startMinutes + 240));

    const startDate = new Date(year, month, day, Math.floor(startMinutes / 60), startMinutes % 60, 0);
    const endDateParts = String(event.end_date || event.date).split('-').map(Number);
    const endDate = new Date(endDateParts[0], endDateParts[1] - 1, endDateParts[2], Math.floor(endMinutes / 60), endMinutes % 60, 0);

    if (now < startDate) {
        return { status: 'upcoming', label: 'UPCOMING', className: 'status-upcoming' };
    } else if (now >= startDate && now <= endDate) {
        return { status: 'live', label: 'LIVE NOW', className: 'status-live' };
    } else {
        return { status: 'finished', label: 'FINISHED', className: 'status-finished' };
    }
}

function renderSaveButtonContent(isSaved) {
    return `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.8a5.5 5.5 0 0 0-7.8 0L12 5.9l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.4a5.5 5.5 0 0 0 0-7.8Z"/></svg> ${isSaved ? 'Saved' : 'Save'}`;
}

function getEventBrandColorStyle(event) {
    const colors = event && event.brand_colors;
    if (!colors || typeof colors !== 'object' || Array.isArray(colors)) return '';

    const {
        accent,
        accent_secondary: accentSecondary,
        contrast,
        contrast_secondary: contrastSecondary,
        background
    } = colors;
    const isHexColor = (color) => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color);
    if (![accent, accentSecondary, contrast].every(isHexColor)) return '';

    if (background !== undefined && !isHexColor(background)) return '';
    if (contrastSecondary !== undefined && !isHexColor(contrastSecondary)) return '';

    return [
        `--event-accent: ${accent}`,
        `--event-accent-secondary: ${accentSecondary}`,
        `--event-contrast: ${contrast}`,
        ...(background ? [`--event-background: ${background}`] : []),
        ...(contrastSecondary ? [`--event-contrast-secondary: ${contrastSecondary}`] : [])
    ].join('; ') + ';';
}

function renderRideStatStrip(event) {
    if (!event || typeof event !== 'object') return '';
    const statKeys = ['distanceKm', 'elevationM', 'difficulty', 'rollTime', 'parcours'];
    if (!statKeys.some((key) => event[key] !== undefined && event[key] !== null && event[key] !== '')) return '';

    const formatMetric = (value, unit, allowZero = false) => {
        if (value === undefined || value === null || value === '') return 'TBC';
        const numericValue = Number(value);
        if (!Number.isFinite(numericValue) || numericValue < 0 || (!allowZero && numericValue === 0)) return 'TBC';
        const formattedValue = Number.isInteger(numericValue) ? String(numericValue) : String(Number(numericValue.toFixed(1)));
        return `${event.statsApproximate === true ? '≈' : ''}${formattedValue} ${unit}`;
    };
    const difficulty = String(event.difficulty || '').trim() || 'TBC';
    const rollTime = String(event.rollTime || '').trim() || 'TBC';
    const parcours = String(event.parcours || '').trim();
    let intensityMarkup = '';
    if (Number.isFinite(event.distanceKm) && event.distanceKm > 0
        && Number.isFinite(event.elevationM) && event.elevationM >= 0) {
        const climbPerKm = event.elevationM / event.distanceKm;
        const [terrainLabel, terrainWidth] = climbPerKm < 6 ? ['Flat / Coastal', 25]
            : climbPerKm < 11 ? ['Rolling', 50]
                : climbPerKm <= 16 ? ['Punchy', 75]
                    : ['Steep / Big Hills', 100];
        const label = event.climbIntensityLabel === 'Big Day' ? `Big Day · ${terrainLabel}`
            : event.climbIntensityLabel === 'Punchy' ? 'Punchy' : terrainLabel;
        const width = event.climbIntensityLabel === 'Punchy' ? 75 : terrainWidth;
        intensityMarkup = `
            <div class="ride-intensity">
                <span>Climb intensity: <strong>${escapeHTML(label)}${event.statsApproximate === true ? ' (approx.)' : ''}</strong></span>
                <span class="ride-intensity__track" aria-hidden="true"><span class="ride-intensity__fill" style="width: ${width}%"></span></span>
            </div>
        `;
    }

    return `
        <section class="ride-stat-strip" aria-label="Ride statistics">
            <div class="ride-stat-pills">
                <span class="ride-stat-pill"><span>Distance</span><strong>${escapeHTML(formatMetric(event.distanceKm, 'km'))}</strong></span>
                <span class="ride-stat-pill"><span>Climbing</span><strong>${escapeHTML(formatMetric(event.elevationM, 'm', true))}</strong></span>
                <span class="ride-stat-pill"><span>Difficulty</span><strong>${escapeHTML(difficulty)}</strong></span>
                <span class="ride-stat-pill"><span>Roll</span><strong>${escapeHTML(rollTime)}</strong></span>
            </div>
            ${event.statsQualifier ? `<p class="ride-stats-qualifier">${escapeHTML(event.statsQualifier)}</p>` : ''}
            ${parcours ? `<p class="ride-parcours" title="${escapeHTML(parcours)}"><strong>Parcours</strong> ${escapeHTML(parcours)}</p>` : ''}
            ${intensityMarkup}
        </section>
    `;
}

function createEventCardHTML(event, eventId, isSaved) {
    const title = event.title || 'Untitled Event';
    const category = event.category || '';
    const dateDisplay = formatEventDateRange(event);
    const startTime = event.start_time || '';
    const endTime = event.end_time || '';
    const description = event.description || '';
    const rideStatStrip = renderRideStatStrip(event);
    const cardSummary = (rideStatStrip || event.type === 'Test Ride') && typeof event.card_summary === 'string' && event.card_summary.trim()
        ? event.card_summary.trim()
        : description;
    const routeUrl = getSafeExternalUrl(event.route_url);
    const externalUrl = getSafeExternalUrl(event.external_link);
    const rideWithGpsLink = renderRideWithGpsLink(event, eventId);
    const subtitle = String(event.subtitle || '').trim();
    const weatherText = event.weather || 'TBC';
    const rating = getEventRatingVibes(event);
    const { start, finish, hasDistinctFinish } = getEventLocations(event);
    const primaryLocation = start || finish;
    const primaryMapLink = primaryLocation ? `https://maps.google.com/?q=${encodeURIComponent(primaryLocation)}` : '#';
    const finishMapLink = hasDistinctFinish ? `https://maps.google.com/?q=${encodeURIComponent(finish)}` : primaryMapLink;
    const distance = Number(event.distance_km);
    const elevation = Number(event.elevation_m);
    const locationMeta = hasDistinctFinish
        ? `
            <span><i class="fas fa-map-marker-alt" aria-hidden="true"></i> Start: ${escapeHTML(start)}</span>
            <span><i class="fas fa-flag-checkered" aria-hidden="true"></i> Finish: ${escapeHTML(finish)}</span>
        `
        : primaryLocation
            ? `<span><i class="fas fa-map-marker-alt" aria-hidden="true"></i> ${escapeHTML(primaryLocation)}</span>`
            : '';

    let timeRange = startTime;
    if (startTime && endTime) {
        timeRange += ' - ' + (event.end_time_approximate === true ? '~' : '') + endTime;
    } else if (startTime && hasRideDistanceData(event)) {
        const estimatedEnd = calculateEventEndTime(event);
        if (estimatedEnd.isEstimated && estimatedEnd.time) {
            timeRange += ' - ' + estimatedEnd.time + ' (est.)';
        }
    }

    const isCheckedIn = isEventCheckedIn(eventId);
    const checkpoints = getStageMapCheckpoints(event);
    const lifecycle = getEventLifecycleStatus(event);
    const isSponsored = event.is_sponsored === true;
    const isPedla = /pedla/i.test(String(event.id || '')) || /the road/i.test(title);
    const isOfficialTduStage = /^2027-(?:men-[1-6]|women-[1-3])$/.test(String(event.id || eventId));
    const isOceaniaChampionship = ['2027-oceania-tt', '2027-psl-sakickit-crit', '2027-oceania-rr'].includes(String(event.id || eventId));
    const isFestival = isTourVillageEvent(event) || /\bfestival\b/i.test(`${category} ${event.type || ''}`);
    const sponsorName = getSponsorName(event);
    const brandColorStyle = isFestival ? '' : getEventBrandColorStyle(event);
    const hasCardAccent = Boolean(brandColorStyle) || isOfficialTduStage || isOceaniaChampionship || isFestival;

    return `
        <div class="card event-card ${isSponsored ? 'sponsored-card' : ''} ${isPedla ? 'event-card--pedla' : ''}${hasCardAccent ? ' event-card--brand-accent' : ''}${isOfficialTduStage ? ' event-card--tdu-stage' : ''}${isOceaniaChampionship ? ' event-card--oceania' : ''}${isFestival ? ' event-card--festival' : ''}"${brandColorStyle ? ` style="${brandColorStyle}"` : ''} id="event-${eventId}">
            ${dateDisplay || timeRange ? `<div class="event-date-line">${escapeHTML(dateDisplay)}${dateDisplay && timeRange ? ' <span aria-hidden="true">/</span> ' : ''}${escapeHTML(timeRange)}</div>` : ''}
            <div class="event-badges">
                ${isSponsored ? `<span class="tag sponsor-tag"><i class="fas fa-bullhorn"></i> ${escapeHTML(sponsorName || 'SPONSORED')}</span>` : ''}
                <span class="lifecycle-badge ${lifecycle.className}">${lifecycle.label}</span>
                ${category ? `<span class="tag">${escapeHTML(category)}</span>` : ''}
                ${renderTourVillageBadge(event)}
                ${rating ? `<span class="tag secondary-tag">${escapeHTML(rating)}</span>` : ''}
                <button type="button" class="fav-btn ${isSaved ? 'saved' : ''}" onclick="toggleSave('${eventId}', this)" aria-label="Save event" aria-pressed="${isSaved ? 'true' : 'false'}">
                    ${renderSaveButtonContent(isSaved)}
                </button>
            </div>
            <h3 class="event-title">${escapeHTML(title)}</h3>
            ${subtitle ? `<p class="event-subtitle">${escapeHTML(subtitle)}</p>` : ''}
            <div class="event-meta">
                ${locationMeta}
                ${Number.isFinite(distance) && distance > 0 && !(rideStatStrip && distance === Number(event.distanceKm)) ? `<span class="event-stat"><strong>${escapeHTML(distance)}</strong> km</span>` : ''}
                ${Number.isFinite(elevation) && elevation > 0 && !(rideStatStrip && elevation === Number(event.elevationM)) ? `<span class="event-stat"><strong>${escapeHTML(elevation)}</strong> m elevation</span>` : ''}
                <span class="event-weather"><i class="fas fa-cloud-sun" aria-hidden="true"></i> Weather: ${weatherText}</span>
            </div>

            ${rideStatStrip}
            ${cardSummary ? `<div class="event-desc">${escapeHTML(cardSummary)}</div>` : ''}
            ${renderEventHighlights(event)}
            ${renderEventSchedule(event)}
            ${rideWithGpsLink}

            <div class="card-primary-actions">
                <button type="button" class="btn btn-checkin ${isCheckedIn ? 'checked-in' : ''}" onclick="handleEventCheckIn('${escapeHTML(eventId)}', this)">
                    <i class="${isCheckedIn ? 'fas fa-check-circle' : 'fas fa-map-pin'}" aria-hidden="true"></i>
                    ${isCheckedIn ? 'Checked In' : 'Check In'}
                </button>
                <button type="button" class="btn btn-map-pin" onclick="panMapToEvent('${escapeHTML(eventId)}')">
                    <i class="fas fa-map-location-dot" aria-hidden="true"></i> Show on Map
                </button>
                ${routeUrl && !rideWithGpsLink ? `<a href="${escapeHTML(routeUrl)}" target="_blank" rel="noopener" class="btn btn-route-link" onclick="trackEventAction('open_route_link', '${escapeHTML(eventId)}')"><svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M8 5h11v11"/></svg> ${escapeHTML(event.route_label || 'Route Details')}</a>` : ''}
                ${externalUrl && externalUrl !== routeUrl ? `<a href="${escapeHTML(externalUrl)}" target="_blank" rel="noopener" class="btn btn-route-link" onclick="trackEventAction('open_external_link', '${escapeHTML(eventId)}')"><svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M8 5h11v11"/></svg> ${escapeHTML(String(event.external_link_label || 'Event Details'))}</a>` : ''}
            </div>

            <details class="card-details-toggle">
                <summary class="details-summary-btn">
                    <span><i class="fas fa-compass" aria-hidden="true"></i> Route &amp; Options</span>
                    <i class="fas fa-chevron-down summary-arrow" aria-hidden="true"></i>
                </summary>
                ${description && cardSummary !== description ? `<div class="event-desc event-full-notes"><strong>Full event notes:</strong> ${escapeHTML(description)}</div>` : ''}
                <div class="secondary-actions-grid">
                    ${primaryLocation ? `<a href="${primaryMapLink}" target="_blank" rel="noopener" class="btn btn-secondary-action" onclick="trackEventAction('open_start_map', '${escapeHTML(eventId)}')"><i class="fas fa-directions" aria-hidden="true"></i> ${hasDistinctFinish ? 'Start Directions' : 'Directions'}</a>` : ''}
                    ${hasDistinctFinish ? `<a href="${finishMapLink}" target="_blank" rel="noopener" class="btn btn-secondary-action" onclick="trackEventAction('open_finish_map', '${escapeHTML(eventId)}')"><i class="fas fa-flag-checkered" aria-hidden="true"></i> Finish Map</a>` : ''}
                    ${renderStageGpxLink(event, eventId)}
                    ${checkpoints.length ? `<button type="button" class="btn btn-secondary-action" onclick="openStageMap('${escapeHTML(eventId)}')"><i class="fas fa-chart-line" aria-hidden="true"></i> Checkpoints</button>` : ''}
                    <button type="button" class="btn btn-secondary-action" onclick="exportStageToCalendar('${escapeHTML(eventId)}')"><i class="far fa-calendar-plus" aria-hidden="true"></i> Add to Calendar</button>
                </div>
            </details>
        </div>
    `;
}

window.toggleSave = function(id, btnElement) {
    let savedEvents = getSavedEvents();
    const strId = String(id);

    if (savedEvents.includes(strId)) {
        savedEvents = savedEvents.filter((eventId) => eventId !== strId);
        if (btnElement) {
            btnElement.classList.remove('saved');
            btnElement.innerHTML = renderSaveButtonContent(false);
        }
        playAudioCue('unsave');
        trackAnalyticsEvent('remove_saved_event', getEventAnalyticsPayload(strId));
    } else {
        savedEvents.push(strId);
        if (btnElement) {
            btnElement.classList.add('saved');
            btnElement.innerHTML = renderSaveButtonContent(true);
        }
        playAudioCue('save');
        trackAnalyticsEvent('save_event', getEventAnalyticsPayload(strId));
    }

    if (btnElement) btnElement.setAttribute('aria-pressed', savedEvents.includes(strId) ? 'true' : 'false');
    localStorage.setItem('savedTDU', JSON.stringify(savedEvents));
    updateSavedBadge();

    const activeView = document.querySelector('.view.active');
    if (activeView && activeView.id === 'view-saved') {
        renderSaved();
    }
};

window.openRecommendationFlow = function() {
    recommendationState.isOpen = true;
    renderRecommendationFlow();
    trackAnalyticsEvent('open_recommendation_flow');
};

window.selectRecommendationIntent = function(intent) {
    recommendationState.isOpen = true;
    recommendationState.intent = intent;
    recommendationState.option = '';
    renderRecommendationFlow();
    trackAnalyticsEvent('select_recommendation_intent', {
        recommendation_intent: intent
    });
};

window.selectRecommendationOption = function(optionId) {
    recommendationState.option = optionId;
    renderRecommendationFlow();
    trackAnalyticsEvent('select_recommendation_option', {
        recommendation_intent: recommendationState.intent,
        recommendation_option: optionId
    });
};

window.goBackRecommendation = function() {
    recommendationState.option = '';
    recommendationState.intent = '';
    renderRecommendationFlow();
};

window.resetRecommendationFlow = function() {
    recommendationState.isOpen = false;
    recommendationState.intent = '';
    recommendationState.option = '';
    renderRecommendationFlow();
};

function updateSavedBadge() {
    const savedEvents = getSavedEvents();
    const badge = document.getElementById('nav-badge');
    const homeCount = document.getElementById('home-saved-count');

    if (savedEvents.length > 0) {
        if (badge) {
            badge.innerText = savedEvents.length;
            badge.style.display = 'block';
        }
        if (homeCount) homeCount.innerText = savedEvents.length + ' event' + (savedEvents.length > 1 ? 's' : '') + ' saved';
    } else {
        if (badge) badge.style.display = 'none';
        if (homeCount) homeCount.innerText = '0 events saved';
    }
}

/* ==========================================================================
   View Navigation & Filter Controllers
   ========================================================================== */

window.showView = function(viewName) {
    const viewEl = document.getElementById('view-' + viewName);
    const navEl = document.getElementById('nav-' + viewName);
    if (!viewEl || (!navEl && viewName !== 'settings')) return;

    const isSameView = currentViewName === viewName && viewEl.classList.contains('active') && (!navEl || navEl.classList.contains('active'));
    const shouldTrackView = !isSameView || !hasTrackedInitialView;

    if (!isSameView) {
        if (window.TDUHaptics) window.TDUHaptics.navigation();
        document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
        document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
        viewEl.classList.add('active');
        if (navEl) navEl.classList.add('active');
        currentViewName = viewName;
    }
    const settingsBtn = document.getElementById('header-settings-btn');
    if (settingsBtn) settingsBtn.classList.toggle('active', viewName === 'settings');

    if (viewName === 'schedule') {
        renderSchedule();
        initScheduleMap();
        setTimeout(() => {
            if (scheduleMap) {
                scheduleMap.invalidateSize();
                updateScheduleMapMarkers();
            }
        }, 200);
    } else if (viewName === 'saved') {
        renderSaved();
    }

    if (shouldTrackView) {
        trackVirtualPageView(viewName);
        hasTrackedInitialView = true;
    }

    window.scrollTo(0, 0);
};

window.applyLumaCategory = function(category, btn) {
    if (btn && category !== currentLumaFilter && window.TDUHaptics) window.TDUHaptics.navigation();
    currentLumaFilter = category;
    document.querySelectorAll('#luma-category-filters .luma-pill').forEach((b) => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderSchedule();
    updateScheduleMapMarkers();
    trackAnalyticsEvent('filter_category_pill', { category });
};

window.applyDayFilter = function(day, btn) {
    if (btn && day !== currentDayFilter && window.TDUHaptics) window.TDUHaptics.navigation();
    currentDayFilter = day;
    document.querySelectorAll('#day-filters .filter-btn').forEach((b) => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderSchedule();
    updateScheduleMapMarkers();
    trackAnalyticsEvent('filter_day', { day });
};

window.trackEventAction = function(action, eventId) {
    trackAnalyticsEvent(action, getEventAnalyticsPayload(eventId));
    return true;
};

/* ==========================================================================
   Leaflet.js Interactive Schedule Map
   ========================================================================== */

function getEventCategoryColor(event) {
    const cat = `${event.category || ''} ${event.type || ''}`.toLowerCase();
    const tags = Array.isArray(event.tags) ? event.tags.map((t) => String(t).toLowerCase()) : [];
    const text = `${cat} ${event.title || ''} ${tags.join(' ')}`.toLowerCase();

    if (cat.includes('stage') || cat.includes('race') || tags.includes('race')) {
        return { bg: '#f26522', icon: 'fa-bicycle', label: 'Race Stage' };
    }
    if (tags.includes('coffee') || text.includes('coffee') || text.includes('espresso') || text.includes('cafe')) {
        return { bg: '#795548', icon: 'fa-mug-hot', label: 'Coffee' };
    }
    if (cat.includes('ride') || text.includes('ride') || tags.includes('ride')) {
        return { bg: '#007aff', icon: 'fa-person-biking', label: 'Group Ride' };
    }
    if (cat.includes('social') || cat.includes('pop-up') || cat.includes('popup') || tags.includes('beer') || tags.includes('social')) {
        return { bg: '#af52de', icon: 'fa-beer-mug-empty', label: 'Beer / Social' };
    }
    if (cat.includes('family') || tags.includes('family') || tags.includes('kids')) {
        return { bg: '#34c759', icon: 'fa-people-roof', label: 'Family' };
    }
    return { bg: '#f26522', icon: 'fa-location-dot', label: 'Event' };
}

function isTourVillageEvent(event) {
    if (!event) return false;
    const villagePattern = /\b(?:tour|tdu)\s+village\b|\bvictoria\s+square\b|\btarntanyangga\b/i;
    const venue = `${event.location || ''} ${event.address || ''}`.trim();
    if (venue) return villagePattern.test(venue);
    return event.hub_id === 'tour-village' || villagePattern.test(event.name || event.title || '');
}

function renderTourVillageBadge(event) {
    return isTourVillageEvent(event)
        ? '<span class="tour-village-badge"><i class="fas fa-tents" aria-hidden="true"></i> Tour Village</span>'
        : '';
}

function getBrandLogoPath(event) {
    const path = event && event.brand_logo;
    if (path) {
        return typeof path === 'string' && /^(?:\.\/)?(?:assets\/brands|icons)\/[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*\.(?:png|jpe?g|webp|avif|svg)$/i.test(path)
            ? path : '';
    }
    if (!event) return '';

    const name = `${event.title || ''} ${event.name || ''}`;
    const proVeloPattern = /\b(?:pro\s*velo(?:\s+super\s+league)?|adelaide\s+city\s+criterium)\b/i;
    const brands = [
        [proVeloPattern, 'icons/provelosuperleague.png'],
        [/\bport adelaide\s+(?:cycling club|night\s*shift)\b/i, 'icons/portadelaidecyclingclub.png'],
        [/\b(?:black\s*sheep|trackhouse)\b/i, 'icons/blacksheep.jpeg'],
        [/\bmaap\b/i, 'icons/maap.png'],
        [/\b(?:pedla|the road)\b/i, 'icons/pedla.webp'],
        [/\bwinspace\b/i, 'icons/winspace.avif'],
        [/\bspecialized\b/i, 'icons/specialized.webp'],
        [/\bmood\b/i, 'icons/mood.jpeg'],
        [/\bauscycling\b/i, 'icons/auscycling.jpeg'],
        [/\b(?:curve|the detour)\b/i, 'icons/curve.avif'],
        [/\btour down under\b/i, 'icons/TDUlogo.png']
    ];
    const brand = brands.find(([pattern]) => pattern.test(name));
    if (brand) return brand[1];
    if (/^\d{4}-(?:men|women)-\d+$/.test(String(event.id || ''))) return 'icons/TDUlogo.png';

    const venue = String(event.location || event.address || '');
    const venueBrand = brands.find(([pattern]) => pattern.test(venue));
    if (venueBrand) return venueBrand[1];
    if (/\bwarehouse\s*16\b|\bandrew\s+st(?:reet)?\b/i.test(venue)) return 'icons/blacksheep.jpeg';
    if (/\b63\s+light\s+square\b/i.test(venue)) return 'icons/maap.png';
    if (/\b145\s+franklin\s+st(?:reet)?\b/i.test(venue)) return 'icons/pedla.webp';
    if (/\bthe detour\b|\b108\s+sturt\s+st(?:reet)?\b/i.test(venue)) return 'icons/curve.avif';
    return '';
}

function renderBrandLogo(event, inPin = false) {
    const path = getBrandLogoPath(event);
    if (!path) return '';
    // The supplied Winspace mark is white on transparent, so it needs a dark surface.
    const isLightMark = /\/winspace\.avif$/i.test(path);
    const onLoad = inPin ? ` onload="this.classList.toggle('brand-map-logo--wide', this.naturalWidth > this.naturalHeight * 1.5)"` : '';
    const image = `<img class="brand-map-logo${isLightMark ? ' brand-map-logo--light' : ''}" src="${escapeHTML(path)}" alt=""${onLoad} onerror="${inPin ? 'this.parentElement.remove()' : 'this.remove()'}">`;
    return inPin ? `<span class="marker-pin-logo-frame${isLightMark ? ' marker-pin-logo-frame--dark' : ''}" aria-hidden="true">${image}</span>` : image;
}

function renderMapPopupLogo(event) {
    return renderBrandLogo(event) || (isTourVillageEvent(event)
        ? renderBrandLogo({ brand_logo: 'icons/TDUlogo.png' })
        : '');
}

function createMapPinIcon(L, event, meta, { pinClass = '', size = 32, eventId = '' } = {}) {
    const isVillage = isTourVillageEvent(event);
    // Village pins show the venue identity; organizer logos stay in their popups.
    const logo = isVillage ? '' : renderBrandLogo(event, true);
    if (logo || isVillage) size = 40;
    return L.divIcon({
        className: 'custom-map-marker',
        html: `<div class="marker-pin ${escapeHTML(pinClass)}${logo ? ' marker-pin--brand' : ''}${isVillage ? ' pin-tour-village' : ''}" style="background-color: ${meta.bg}; width: ${size}px; height: ${size}px;"${eventId ? ` data-event-id="${escapeHTML(eventId)}"` : ''}${isVillage ? ' title="Tour Village"' : ''}>
                   <i class="fas ${isVillage ? 'fa-tents' : meta.icon}" aria-hidden="true"></i>${logo}
               </div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size],
        popupAnchor: [0, -size + 2]
    });
}

function getMapPopupOptions(withFacilityControls = true) {
    return {
        className: 'event-map-popup',
        autoPanPaddingTopLeft: [16, withFacilityControls ? 112 : 24],
        autoPanPaddingBottomRight: [16, 24]
    };
}

async function initScheduleMap() {
    const container = document.getElementById('schedule-interactive-map');
    const statusEl = document.getElementById('schedule-map-status');
    if (!container) return;

    if (scheduleMap) {
        scheduleMap.invalidateSize();
        updateScheduleMapMarkers();
        return;
    }

    let L;
    try {
        if (statusEl) statusEl.textContent = 'Loading map…';
        L = await window.TDUCdn.load('leaflet');
    } catch (err) {
        if (statusEl) statusEl.textContent = 'Map unavailable (offline or failed to load).';
        return;
    }

    if (scheduleMap) return;

    scheduleMap = L.map(container, {
        center: [-34.9285, 138.6007],
        zoom: 11,
        scrollWheelZoom: false
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    }).addTo(scheduleMap);
    scheduleRouteLayer = L.layerGroup().addTo(scheduleMap);
    scheduleMarkersLayer = L.layerGroup().addTo(scheduleMap);
    // Facility layers stay off the map until toggled so the race route stays uncluttered.
    waterLayer = L.layerGroup();
    toiletLayer = L.layerGroup();
    addFacilityToggleControl(L);
    loadFacilities().then(renderFacilityLayers);
    if (statusEl) statusEl.textContent = '';
    scheduleMap.invalidateSize();
    updateScheduleMapMarkers();
}

function fitScheduleMapToBounds(points) {
    if (!scheduleMap || !window.L) return;
    if (Array.isArray(points) && points.length > 0) {
        scheduleMap.fitBounds(window.L.latLngBounds(points), { padding: [35, 35], maxZoom: 13 });
        return;
    }
    scheduleMap.setView([-34.9285, 138.6007], 9);
}

function getSpectatorHub(event) {
    if (!event || !Array.isArray(event.checkpoints)) return null;
    return event.checkpoints.find((cp) => cp && cp.type === 'spectator_hub' && cp.name) || null;
}

function buildSchedulePopup(event, meta, eventId) {
    const timeRange = formatTimeRange(event.start_time, event.end_time, event.end_time_approximate === true);
    const loc = event.location || event.finish_location || 'Adelaide';
    const hub = getSpectatorHub(event);
    const routeUrl = getSafeExternalUrl(event.route_url);
    return `
        <div class="map-popup-card">
            <div class="map-popup-header">
                ${renderMapPopupLogo(event)}
                ${renderTourVillageBadge(event)}
                <div class="popup-tag" style="background:${meta.bg}20; color:${meta.bg};"><i class="fas ${meta.icon}" aria-hidden="true"></i> ${escapeHTML(meta.label)}</div>
                <h4 class="popup-title">${escapeHTML(event.title || 'Event')}</h4>
            </div>
            <div class="popup-meta">
                ${event.date ? `<span><i class="far fa-calendar"></i> ${escapeHTML(formatEventDateRange(event))}</span>` : ''}
                ${timeRange ? `<span><i class="far fa-clock"></i> ${escapeHTML(timeRange)}</span>` : ''}
                <span><i class="fas fa-location-dot"></i> ${escapeHTML(loc)}</span>
                ${hub ? `<span><i class="fas fa-champagne-glasses"></i> Hub: ${escapeHTML(hub.name)}</span>` : ''}
            </div>
            ${isRideWithGpsUrl(routeUrl) ? `<a href="${escapeHTML(routeUrl)}" target="_blank" rel="noopener" class="popup-btn popup-btn-rwgps"><i class="fas fa-route"></i> View Route on Ride with GPS</a>` : ''}
            ${routeUrl && !isRideWithGpsUrl(routeUrl) ? `<a href="${escapeHTML(routeUrl)}" target="_blank" rel="noopener" class="popup-btn popup-btn-rwgps"><i class="fas fa-route"></i> ${escapeHTML(event.route_label || 'Route Details')}</a>` : ''}
            <button type="button" class="btn btn-primary popup-action-btn" onclick="${isTourVillageEvent(event) ? 'showTourVillageEvents()' : `focusEventFromMap('${escapeHTML(eventId)}')`}">
                <i class="fas fa-arrow-down"></i> ${isTourVillageEvent(event) ? 'Events at the Village · View in List' : 'View in List'}
            </button>
        </div>
    `;
}

function buildTourVillagePopup(events) {
    const hub = { name: 'City of Adelaide Tour Village', location: 'Victoria Square / Tarntanyangga' };
    return `<div class="map-popup-card">
                <div class="map-popup-header">
                    ${renderMapPopupLogo(hub)}
                    ${renderTourVillageBadge(hub)}
                    <h4 class="popup-title">${escapeHTML(hub.name)}</h4>
                </div>
                <div class="popup-meta">
                    <span>Victoria Square / Tarntanyangga</span>
                    <span>${events.length} matching ${events.length === 1 ? 'event' : 'events'}</span>
                </div>
                <ul class="tour-village-popup-events">${events.map((event) => `<li>${escapeHTML(event.title || 'Event')}</li>`).join('')}</ul>
                <button type="button" class="btn btn-primary popup-action-btn" onclick="showTourVillageEvents()">
                    <i class="fas fa-arrow-down"></i> Events at the Village · View in List
                </button>
            </div>`;
}

function updateScheduleMapMarkers() {
    if (!scheduleMap || !scheduleMarkersLayer || !window.L) return;
    scheduleMarkersLayer.clearLayers();
    if (scheduleRouteLayer) scheduleRouteLayer.clearLayers();

    const events = getFilteredScheduleEvents();
    const bounds = [];
    const isMacroView = currentDayFilter === 'All';

    events.forEach((event, idx) => {
        const eventId = String(event.id || idx + 1);
        const checkpoints = Array.isArray(event.checkpoints) ? event.checkpoints : [];
        const coords = parseCoordinates(event.coords) || (checkpoints.length ? parseCoordinates(checkpoints[0].coords) : null);
        const isStage = `${event.category || ''} ${event.type || ''}`.toLowerCase().includes('stage');
        const routePoints = [];
        const meta = getEventCategoryColor(event);

        if (coords) {
            const point = [coords.lat, coords.lng];
            if (isStage) routePoints.push(point);
            if (!isTourVillageEvent(event)) {
                bounds.push(point);
                const customIcon = createMapPinIcon(window.L, event, meta, { eventId });
                const marker = window.L.marker(point, { icon: customIcon });
                marker.eventId = eventId;
                marker.bindPopup(buildSchedulePopup(event, meta, eventId), getMapPopupOptions());
                marker.on('click', () => highlightEventCard(eventId));
                scheduleMarkersLayer.addLayer(marker);
            }
        }

        if (isMacroView || !isStage) return;

        checkpoints.forEach((cp, cpIdx) => {
            const cpCoords = parseCoordinates(cp.coords);
            if (!cpCoords) return;
            const point = [cpCoords.lat, cpCoords.lng];
            bounds.push(point);
            routePoints.push(point);

            const name = cp.name || '';
            const isHub = cp.type === 'spectator_hub';
            const isFinish = !isHub && (cpIdx === checkpoints.length - 1 || cp.type === 'finish_hub' || /finish/i.test(name));
            let pinClass = 'pin-checkpoint';
            let iconClass = 'fa-location-dot';
            if (isHub) {
                pinClass = 'pin-hub';
                iconClass = 'fa-champagne-glasses';
            } else if (isFinish) {
                pinClass = 'pin-finish';
                iconClass = 'fa-flag-checkered';
            } else if (cp.type === 'gravel' || /gravel/i.test(name)) {
                pinClass = 'pin-gravel';
                iconClass = 'fa-road';
            } else if (cp.type === 'kom' || /\bkom\b/i.test(name)) {
                pinClass = 'pin-kom';
                iconClass = 'fa-mountain';
            } else if (cp.type === 'sprint' || /sprint/i.test(name)) {
                pinClass = 'pin-sprint';
                iconClass = 'fa-bolt';
            } else if (cp.type === 'feed_zone' || /feed/i.test(name)) {
                pinClass = 'pin-feed';
                iconClass = 'fa-apple-whole';
            }

            const size = pinClass === 'pin-checkpoint' ? 24 : 32;
            const cpIcon = createMapPinIcon(window.L, cp, { bg: '#f26522', icon: iconClass }, { pinClass, size });
            const cpMarker = window.L.marker(point, { icon: cpIcon });
            const address = cp.address || name;
            const addressText = address ? `<br><span class="popup-cp-address"><i class="fas fa-location-dot"></i> ${escapeHTML(address)}</span>` : '';
            const passText = Array.isArray(cp.pass_times) && cp.pass_times.length ? `<br>Passes: ${escapeHTML(cp.pass_times.join(', '))}` : '';
            const descText = cp.description ? `<br>${escapeHTML(cp.description)}` : '';
            const cpUrl = getSafeExternalUrl(cp.url);
            const linkRow = cpUrl || isHub || isTourVillageEvent(cp)
                ? `<div class="popup-actions-row">
                        ${cpUrl ? `<a href="${escapeHTML(cpUrl)}" target="_blank" rel="noopener" class="popup-btn popup-btn-rwgps"><i class="fas fa-route"></i> ${escapeHTML(cp.url_label || 'View route')}</a>` : ''}
                        ${isTourVillageEvent(cp) ? '<button type="button" class="popup-btn popup-btn-copy" onclick="showTourVillageEvents()"><i class="fas fa-arrow-down"></i> Events at the Village</button>' : isHub ? `<button type="button" class="popup-btn popup-btn-copy" onclick="focusEventFromMap('${escapeHTML(eventId)}')"><i class="fas fa-arrow-down"></i> View event</button>` : ''}
                   </div>`
                : '';
            const popupContent = `
                <div class="map-popup-card cp-popup-card${isHub ? ' hub-popup-card' : ''}">
                    <div class="map-popup-header">
                        ${renderMapPopupLogo(cp)}
                        ${renderTourVillageBadge(cp)}
                        ${isHub ? '<div class="popup-tag popup-tag-hub">Spectator Hub</div>' : ''}
                        <strong>${escapeHTML(name)}</strong>
                    </div>
                    ${addressText}${passText}${descText}
                    ${linkRow}
                    <div class="popup-actions-row">
                        <a href="https://www.google.com/maps/dir/?api=1&destination=${cpCoords.lat},${cpCoords.lng}" target="_blank" rel="noopener" class="popup-btn popup-btn-nav"><i class="fas fa-location-arrow"></i> Navigate</a>
                        <button type="button" class="popup-btn popup-btn-copy" onclick="copyGpsCoordinates(${cpCoords.lat}, ${cpCoords.lng}, this)"><i class="far fa-copy"></i> Copy GPS</button>
                    </div>
                </div>
            `.trim();
            cpMarker.bindPopup(popupContent, getMapPopupOptions());
            cpMarker.on('click', () => highlightEventCard(eventId));
            scheduleMarkersLayer.addLayer(cpMarker);
        });

        if (routePoints.length > 1 && scheduleRouteLayer) {
            window.L.polyline(routePoints, {
                color: '#f26522',
                weight: 4,
                opacity: 0.85,
                dashArray: '8, 12'
            }).addTo(scheduleRouteLayer);
        }
    });

    const villageEvents = events.filter(isTourVillageEvent);
    const villageVenue = villageEvents.find((event) => parseCoordinates(event.coords));
    if (villageVenue) {
        const coords = parseCoordinates(villageVenue.coords);
        const point = [coords.lat, coords.lng];
        const hub = { name: 'City of Adelaide Tour Village', hub_id: 'tour-village' };
        const icon = createMapPinIcon(window.L, hub, { bg: '#D99A2B', icon: 'fa-tents' });
        const marker = window.L.marker(point, { icon, zIndexOffset: 1000, title: 'City of Adelaide Tour Village' });
        marker.hubId = 'tour-village';
        marker.eventIds = villageEvents.map((event) => String(event.id));
        marker.bindPopup(buildTourVillagePopup(villageEvents), getMapPopupOptions());
        scheduleMarkersLayer.addLayer(marker);
        bounds.push(point);
    }

    fitScheduleMapToBounds(bounds);
}

/* ==========================================================================
   Water & Toilets Facility Layers
   ========================================================================== */

const FACILITIES_CACHE_KEY = 'tdu-facilities-cache-v1';
const FACILITY_TYPES = {
    water: { label: 'Water', icon: 'fa-droplet', className: 'facility-pin-water', togglePath: 'M12 3S6 10 6 14a6 6 0 0 0 12 0c0-4-6-11-6-11Z' },
    toilet: { label: 'Toilets', icon: 'fa-restroom', className: 'facility-pin-toilet', togglePath: 'M5 4h14v16H5zM9 8h6M9 12h6M9 16h6' }
};

function normalizeFacilities(data) {
    if (!Array.isArray(data)) return [];
    return data.filter((item) => item
        && Object.prototype.hasOwnProperty.call(FACILITY_TYPES, item.type)
        && Number.isFinite(Number(item.lat)) && Math.abs(Number(item.lat)) <= 90
        && Number.isFinite(Number(item.lng)) && Math.abs(Number(item.lng)) <= 180)
        .map((item) => ({
            id: String(item.id || ''),
            name: String(item.name || (item.type === 'water' ? 'Drinking water' : 'Public toilet')),
            type: item.type,
            lat: Number(item.lat),
            lng: Number(item.lng),
            notes: item.notes ? String(item.notes) : ''
        }));
}

function readCachedFacilities() {
    try {
        return normalizeFacilities(JSON.parse(localStorage.getItem(FACILITIES_CACHE_KEY) || 'null'));
    } catch (error) {
        return [];
    }
}

function loadFacilities() {
    if (facilitiesLoadPromise) return facilitiesLoadPromise;
    facilitiesLoadPromise = (async () => {
        try {
            const response = await fetch('./facilities.json');
            if (!response.ok) throw new Error('Could not load facilities.json');
            const data = await response.json();
            facilitiesData = normalizeFacilities(data);
            try {
                localStorage.setItem(FACILITIES_CACHE_KEY, JSON.stringify(data));
            } catch (storageError) { /* storage full or disabled */ }
        } catch (error) {
            facilitiesData = readCachedFacilities();
            // Allow a retry next time if nothing usable was found.
            if (!facilitiesData.length) facilitiesLoadPromise = null;
        }
        return facilitiesData;
    })();
    return facilitiesLoadPromise;
}

function buildFacilityPopup(facility) {
    const meta = FACILITY_TYPES[facility.type];
    const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${Number(facility.lat)},${Number(facility.lng)}`;
    return `
        <div class="map-popup-card facility-popup-card">
            <div class="popup-tag facility-tag facility-tag-${facility.type}"><i class="fas ${meta.icon}" aria-hidden="true"></i> ${escapeHTML(meta.label)}</div>
            <h4 class="popup-title">${escapeHTML(facility.name)}</h4>
            ${facility.notes ? `<p class="facility-notes">${escapeHTML(facility.notes)}</p>` : ''}
            <div class="popup-actions-row">
                <a href="${directionsUrl}" target="_blank" rel="noopener" class="popup-btn popup-btn-nav"><i class="fas fa-location-arrow"></i> Get Directions</a>
            </div>
        </div>
    `.trim();
}

function renderFacilityLayers(facilities) {
    if (!waterLayer || !toiletLayer || !window.L) return;
    waterLayer.clearLayers();
    toiletLayer.clearLayers();
    (facilities || facilitiesData || []).forEach((facility) => {
        const meta = FACILITY_TYPES[facility.type];
        if (!meta) return;
        const icon = window.L.divIcon({
            className: 'custom-map-marker facility-marker',
            html: `<div class="facility-pin ${meta.className}" aria-label="${escapeHTML(meta.label)}"><i class="fas ${meta.icon}" aria-hidden="true"></i></div>`,
            iconSize: [26, 26],
            iconAnchor: [13, 13],
            popupAnchor: [0, -13]
        });
        const marker = window.L.marker([facility.lat, facility.lng], { icon, title: facility.name });
        marker.bindPopup(buildFacilityPopup(facility));
        (facility.type === 'water' ? waterLayer : toiletLayer).addLayer(marker);
    });
}

async function setFacilityLayerVisible(type, visible, button) {
    const layer = type === 'water' ? waterLayer : toiletLayer;
    if (!scheduleMap || !layer) return;
    if (button) {
        button.setAttribute('aria-pressed', String(visible));
        button.classList.toggle('is-active', visible);
        const state = button.querySelector('.facility-toggle-state');
        if (state) state.textContent = visible ? 'On' : 'Off';
    }
    if (!visible) {
        scheduleMap.removeLayer(layer);
        return;
    }
    if (!facilitiesData || !facilitiesData.length) {
        const facilities = await loadFacilities();
        renderFacilityLayers(facilities);
        if (!facilities || !facilities.length) {
            if (typeof showToast === 'function') showToast('Water & toilet locations are unavailable offline right now');
        }
    }
    if (button && button.getAttribute('aria-pressed') !== 'true') return;
    layer.addTo(scheduleMap);
}

function addFacilityToggleControl(L) {
    if (!scheduleMap || !L || !L.Control) return;
    const FacilityToggle = L.Control.extend({
        options: { position: 'topright' },
        onAdd() {
            const bar = L.DomUtil.create('div', 'facility-toggle-bar');
            bar.setAttribute('role', 'group');
            bar.setAttribute('aria-label', 'Show water and toilet locations');
            Object.entries(FACILITY_TYPES).forEach(([type, meta]) => {
                const btn = L.DomUtil.create('button', `facility-toggle-btn facility-toggle-${type}`, bar);
                btn.type = 'button';
                btn.setAttribute('aria-pressed', 'false');
                btn.innerHTML = `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${meta.togglePath}"/></svg> ${escapeHTML(meta.label)} <span class="facility-toggle-state">Off</span>`;
                L.DomEvent.on(btn, 'click', (event) => {
                    L.DomEvent.stop(event);
                    setFacilityLayerVisible(type, btn.getAttribute('aria-pressed') !== 'true', btn);
                });
            });
            L.DomEvent.disableClickPropagation(bar);
            L.DomEvent.disableScrollPropagation(bar);
            return bar;
        }
    });
    new FacilityToggle().addTo(scheduleMap);
}

window.copyGpsCoordinates = function(lat, lng, btnElement) {
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return;
    const formatted = `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`;
    const originalHTML = btnElement ? btnElement.innerHTML : '';

    const showCopied = () => {
        if (btnElement) {
            btnElement.innerHTML = '<i class="fas fa-check"></i> Copied!';
            setTimeout(() => {
                btnElement.innerHTML = originalHTML;
            }, 1800);
        }
        if (typeof showToast === 'function') {
            showToast('GPS coordinates copied to clipboard');
        }
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(formatted).then(() => {
            showCopied();
        }).catch(() => {
            fallbackCopyGps(formatted);
            showCopied();
        });
    } else {
        fallbackCopyGps(formatted);
        showCopied();
    }
};

function fallbackCopyGps(text) {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    textArea.style.top = '-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
        document.execCommand('copy');
    } catch (e) {}
    document.body.removeChild(textArea);
}

function highlightEventCard(eventId) {
    const card = document.getElementById(`event-${eventId}`);
    if (!card) return;

    document.querySelectorAll('.event-card.highlighted').forEach((c) => c.classList.remove('highlighted'));
    card.classList.add('highlighted');

    card.scrollIntoView({ behavior: 'smooth', block: 'center' });

    setTimeout(() => {
        card.classList.remove('highlighted');
    }, 2500);
}

window.focusEventFromMap = function(eventId) {
    if (isMobileScheduleMapActive) {
        toggleMobileScheduleView();
    }
    highlightEventCard(eventId);
};

window.panMapToEvent = async function(eventId) {
    const event = allEvents.find((e) => String(e.id) === String(eventId));
    if (!event) return;

    let coords = parseCoordinates(event.coords);
    if (!coords && Array.isArray(event.checkpoints) && event.checkpoints.length) {
        coords = parseCoordinates(event.checkpoints[0].coords);
    }
    
    if (!coords) {
        const { start, finish } = getEventLocations(event);
        const loc = start || finish;
        if (loc) {
            window.open(`https://maps.google.com/?q=${encodeURIComponent(loc)}`, '_blank', 'noopener');
        }
        return;
    }

    if ((currentHubFilter === 'tour-village' && !isTourVillageEvent(event))
        || !matchesSearchQuery(event, currentSearchQuery) || !matchesCategoryFilter(event, currentLumaFilter)) {
        resetScheduleFilters();
    }
    if (event.date && currentDayFilter !== event.date) {
        currentDayFilter = event.date;
        document.querySelectorAll('#day-filters .filter-btn').forEach((button) => {
            button.classList.toggle('active', button.getAttribute('onclick').includes(`'${event.date}'`));
        });
        renderSchedule();
        updateScheduleMapMarkers();
    }
    if (currentViewName !== 'schedule') showView('schedule');
    if (window.innerWidth < 900 && !isMobileScheduleMapActive) {
        toggleMobileScheduleView();
    }

    await initScheduleMap();
    // Let navigation and mobile layout corrections finish before focusing the event.
    await new Promise((resolve) => setTimeout(resolve, 220));
    if (scheduleMap) {
        scheduleMap.invalidateSize();
        updateScheduleMapMarkers();
        scheduleMap.stop();
        scheduleMap.once('moveend', () => {
            if (scheduleMarkersLayer) {
                scheduleMarkersLayer.eachLayer((layer) => {
                    if (layer.eventId === String(eventId) || (Array.isArray(layer.eventIds) && layer.eventIds.includes(String(eventId)))) {
                        layer.openPopup();
                    }
                });
            }
        });
        scheduleMap.flyTo([coords.lat, coords.lng], 14, { duration: 0.8 });
    }
};

window.toggleMobileScheduleView = function() {
    const scheduleView = document.getElementById('view-schedule');
    const toggleLabel = document.getElementById('mobile-toggle-label');
    const toggleIcon = document.getElementById('mobile-toggle-icon');
    if (!scheduleView) return;

    isMobileScheduleMapActive = !isMobileScheduleMapActive;
    scheduleView.classList.toggle('mobile-map-active', isMobileScheduleMapActive);

    if (toggleLabel) toggleLabel.textContent = isMobileScheduleMapActive ? 'List View' : 'Map View';
    if (toggleIcon) {
        toggleIcon.className = isMobileScheduleMapActive ? 'fas fa-list' : 'fas fa-map';
    }

    if (isMobileScheduleMapActive) {
        setTimeout(() => {
            if (scheduleMap) {
                scheduleMap.invalidateSize();
                updateScheduleMapMarkers();
            }
        }, 200);
    }

    if (window.TDUHaptics) window.TDUHaptics.navigation();
};

/* ==========================================================================
   PWA Installation & Feedback Modals
   ========================================================================== */

function checkPWAStatus() {
    const btn = document.getElementById('header-install-btn');
    if (!btn) return;

    if (isStandaloneMode()) {
        btn.style.display = 'none';
    } else if (isIOS) {
        btn.style.display = 'flex';
    }
}

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = document.getElementById('header-install-btn');
    if (btn && !isStandaloneMode()) {
        btn.style.display = 'flex';
    }
});

window.openFeedbackModal = function() {
    const modal = document.getElementById('feedback-modal');
    const frame = document.getElementById('feedback-form-frame');

    if (frame) {
        const formSrc = String(frame.dataset.formSrc || '').trim();
        const hasConfiguredForm = formSrc && !formSrc.includes('REPLACE_WITH_REAL_FORM_ID');
        if (hasConfiguredForm) {
            if (frame.hasAttribute('srcdoc')) {
                frame.removeAttribute('srcdoc');
            }
            if (frame.src !== formSrc) {
                frame.src = formSrc;
            }
        }
    }

    if (modal) {
        trackAnalyticsEvent('open_feedback_modal');
        modal.classList.add('active');
        const closeButton = modal.querySelector('.close-btn');
        if (closeButton) closeButton.focus();
    }
};

window.closeFeedbackModal = function(e) {
    if (!e || e.target.classList.contains('modal-overlay') || e.target.classList.contains('close-btn')) {
        const modal = document.getElementById('feedback-modal');
        if (modal) modal.classList.remove('active');
    }
};

window.openFeedbackForm = function() {
    const frame = document.getElementById('feedback-form-frame');
    const shareUrl = String(frame && frame.dataset ? frame.dataset.formShareUrl || '' : '').trim();

    if (!shareUrl || !isAllowedFeedbackUrl(shareUrl)) return false;

    trackAnalyticsEvent('click_feedback_form_link');
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
    return false;
};

window.openSupportModal = function() {
    trackAnalyticsEvent('click_support_coming_soon');
    const modal = document.getElementById('support-modal');
    if (modal) {
        modal.classList.add('active');
        const closeButton = modal.querySelector('.close-btn');
        if (closeButton) closeButton.focus();
    }
};

window.closeSupportModal = function(e) {
    if (!e || e.target.classList.contains('modal-overlay') || e.target.classList.contains('close-btn')) {
        const modal = document.getElementById('support-modal');
        if (modal) modal.classList.remove('active');
    }
};

window.triggerInstall = function() {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then((result) => {
            if (result.outcome === 'accepted') {
                const btn = document.getElementById('header-install-btn');
                if (btn) btn.style.display = 'none';
                trackAnalyticsEvent('app_install_accepted');
            }
            deferredPrompt = null;
        });
    } else {
        const modal = document.getElementById('install-modal');
        if (modal) modal.classList.add('active');
    }
};

window.closeInstallModal = function(e) {
    if (!e || e.target.classList.contains('modal-overlay') || e.target.classList.contains('close-btn') || e.target.tagName === 'BUTTON') {
        const modal = document.getElementById('install-modal');
        if (modal) modal.classList.remove('active');
    }
};

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js');
    });
}

function trackStandaloneLaunchIfNeeded() {
    const alreadyTracked = sessionStorage.getItem(STANDALONE_LAUNCH_SESSION_KEY) === 'true';
    if (isStandaloneMode() && !alreadyTracked) {
        trackAnalyticsEvent('standalone_launch');
        sessionStorage.setItem(STANDALONE_LAUNCH_SESSION_KEY, 'true');
    }
}

if (document.readyState === 'complete') {
    trackStandaloneLaunchIfNeeded();
} else {
    window.addEventListener('load', trackStandaloneLaunchIfNeeded, { once: true });
}

const SPONSOR_API_URL = 'https://tdu-push-backend.mytdu-push.workers.dev/sponsor';

function getSafeSponsorLink(link) {
    try {
        const url = new URL(String(link || ''), window.location.href);
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '#';
    } catch (error) {
        return '#';
    }
}

function buildSponsorShowcaseInnerHTML(sponsor) {
    return `
        <div class="sponsor-spotlight-label">
            <i class="fas fa-star"></i> OFFICIAL PARTNER SPOTLIGHT
        </div>
        <h3 class="sponsor-spotlight-title">${escapeHTML(sponsor.title)}</h3>
        <p class="sponsor-spotlight-description">${escapeHTML(sponsor.description || '')}</p>
        <a href="${escapeHTML(getSafeSponsorLink(sponsor.link))}" target="_blank" rel="noopener" class="btn btn-primary" style="display: inline-block; width: 100%; text-align: center; text-decoration: none; padding: 0.75rem 1rem;">
            <i class="fas fa-arrow-up-right-from-square"></i> ${escapeHTML(sponsor.cta || 'Visit Partner')}
        </a>
    `;
}

async function loadDynamicSponsor() {
    try {
        const response = await fetch(SPONSOR_API_URL, { cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json();
        const sponsor = data && data.sponsor && typeof data.sponsor === 'object' ? data.sponsor : data;
        if (!sponsor || typeof sponsor.title !== 'string' || !sponsor.title.trim()) return;

        const innerHTML = buildSponsorShowcaseInnerHTML(sponsor);
        const existingCard = document.querySelector('#view-home .sponsor-showcase-card');
        if (existingCard) {
            existingCard.innerHTML = innerHTML;
            return;
        }

        const featuredSection = document.getElementById('featured-events')?.closest('.home-section');
        if (!featuredSection) return;

        const card = document.createElement('div');
        card.className = 'card sponsor-showcase-card';
        card.style.cssText = 'border: 2px dashed #f26522; padding: 1.25rem; margin: 1rem 0; border-radius: 12px; background: #fff8f5;';
        card.innerHTML = innerHTML;
        featuredSection.insertAdjacentElement('afterend', card);
    } catch (error) {
        console.warn('Failed to load dynamic sponsor:', error);
    }
}

function enableFilterScrolling(strip) {
    if (!strip) return;
    let startX = 0;
    let startScroll = 0;
    let pointerId = null;
    let dragged = false;
    let suppressClick = false;

    strip.addEventListener('wheel', (event) => {
        if (event.ctrlKey || event.metaKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
        const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? strip.clientWidth : 1;
        const next = Math.max(0, Math.min(strip.scrollWidth - strip.clientWidth, strip.scrollLeft + event.deltaY * scale));
        if (next !== strip.scrollLeft) {
            strip.scrollLeft = next;
            event.preventDefault();
        }
    }, { passive: false });

    strip.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'mouse' || event.button !== 0) return;
        pointerId = event.pointerId;
        startX = event.clientX;
        startScroll = strip.scrollLeft;
        dragged = false;
    });
    strip.addEventListener('pointermove', (event) => {
        if (event.pointerId !== pointerId) return;
        const distance = event.clientX - startX;
        if (!dragged && Math.abs(distance) > 5) {
            dragged = true;
            suppressClick = true;
            strip.setPointerCapture(pointerId);
            strip.classList.add('is-dragging');
        }
        if (dragged) {
            strip.scrollLeft = startScroll - distance;
            event.preventDefault();
        }
    });
    const endDrag = (event) => {
        if (event.pointerId !== pointerId) return;
        pointerId = null;
        strip.classList.remove('is-dragging');
        if (dragged) setTimeout(() => { suppressClick = false; }, 0);
    };
    strip.addEventListener('pointerup', endDrag);
    strip.addEventListener('pointercancel', endDrag);
    strip.addEventListener('pointerleave', (event) => {
        if (!dragged) endDrag(event);
    });
    strip.addEventListener('click', (event) => {
        if (suppressClick) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, true);
}

['luma-category-filters', 'day-filters'].forEach((id) => enableFilterScrolling(document.getElementById(id)));

let scheduleMapResizeFrame = null;
function resizeScheduleMap() {
    if (scheduleMapResizeFrame !== null) cancelAnimationFrame(scheduleMapResizeFrame);
    scheduleMapResizeFrame = requestAnimationFrame(() => {
        scheduleMapResizeFrame = null;
        if (scheduleMap) scheduleMap.invalidateSize({ pan: false, debounceMoveend: true });
    });
}
window.addEventListener('resize', resizeScheduleMap);
if (window.visualViewport) window.visualViewport.addEventListener('resize', resizeScheduleMap);

checkPWAStatus();
updateSoundButtonUI(isAudioFeedbackEnabled());
updateWeatherWidget();
renderRecommendationFlow();
showView(currentViewName);
fetchEvents();
loadDynamicSponsor();
