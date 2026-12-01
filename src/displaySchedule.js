const MINUTES_PER_DAY = 24 * 60;
const REGULAR_SCREEN_ON_MINUTE = 3 * 60 + 50;
const REGULAR_SCREEN_OFF_MINUTE = 23 * 60;
const FOQI_SCREEN_OFF_MINUTE = 22 * 60 + 15;
const CHANQI_BRIGHT_START_MINUTE = 19 * 60;
const CHANQI_BRIGHT_END_MINUTE = 21 * 60 + 30;
const FOQI_START = new Date(2026, 4, 17, 0, 0, 0, 0);
const CHANQI_START = new Date(2026, 11, 26, 20, 0, 0, 0);
const CHANQI_END = new Date(2027, 0, 30, 12, 0, 0, 0);
const WEEKLY_REFRESH_KEY = "tvplaques.weeklyRefresh";
const NIGHTLY_REFRESH_KEY = "tvplaques.nightlyRefresh";

const DISPLAY_DAILY_BOUNDARIES = [
  [0, 0],
  [3, 50],
  [19, 0],
  [19, 20],
  [22, 15],
  [23, 0],
];

function getMinuteOfDay(date) {
  return date.getHours() * 60 + date.getMinutes();
}

export function getDisplayMode(now) {
  if (now >= CHANQI_START && now < CHANQI_END) {
    return "ChanQi";
  }

  if (now >= FOQI_START) {
    return "FoQi";
  }

  return "Regular";
}

export function getDisplayState(now = new Date()) {
  const mode = getDisplayMode(now);
  const minuteOfDay = getMinuteOfDay(now);
  const isRegularOvernightOff =
    minuteOfDay < REGULAR_SCREEN_ON_MINUTE ||
    minuteOfDay >= REGULAR_SCREEN_OFF_MINUTE;

  if (mode === "FoQi") {
    const isFoQiNightOff =
      minuteOfDay < REGULAR_SCREEN_ON_MINUTE ||
      minuteOfDay >= FOQI_SCREEN_OFF_MINUTE;

    return {
      mode,
      showBlackScreen: isFoQiNightOff,
      dimDisplay: false,
      reason: isFoQiNightOff ? "FoQi night off" : "FoQi full brightness",
    };
  }

  if (mode === "ChanQi") {
    const isBrightWindow =
      minuteOfDay >= CHANQI_BRIGHT_START_MINUTE &&
      minuteOfDay < CHANQI_BRIGHT_END_MINUTE;

    return {
      mode,
      showBlackScreen: isRegularOvernightOff,
      dimDisplay: !isRegularOvernightOff && !isBrightWindow,
      reason: isRegularOvernightOff
        ? "ChanQi overnight off"
        : isBrightWindow && minuteOfDay < 19 * 60 + 20
          ? "ChanQi full brightness by 7:20 PM"
          : isBrightWindow
            ? "ChanQi full brightness"
            : minuteOfDay >= FOQI_SCREEN_OFF_MINUTE
              ? "ChanQi dim after 10:15 PM"
              : "ChanQi dim",
    };
  }

  return {
    mode,
    showBlackScreen: isRegularOvernightOff,
    dimDisplay: false,
    reason: isRegularOvernightOff
      ? "Regular overnight off"
      : "Regular full brightness",
  };
}

// DTT TVs: never dim, always use regular 11 PM off (no early FoQi/ChanQi off or dim)
export function getDTTDisplayState(now = new Date()) {
  const mode = getDisplayMode(now);
  const minuteOfDay = getMinuteOfDay(now);
  const isOvernightOff =
    minuteOfDay < REGULAR_SCREEN_ON_MINUTE ||
    minuteOfDay >= REGULAR_SCREEN_OFF_MINUTE;

  return {
    mode,
    showBlackScreen: isOvernightOff,
    dimDisplay: false,
    reason: isOvernightOff ? "DTT overnight off" : "DTT full brightness",
  };
}

function getNextTimeOfDay(now, hour, minute) {
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);

  if (next <= now) {
    next.setDate(next.getDate() + 1);
  }

  return next;
}

export function getNextDisplayDelayMs(now = new Date()) {
  const dailyBoundaries = DISPLAY_DAILY_BOUNDARIES.map(([hour, minute]) =>
    getNextTimeOfDay(now, hour, minute)
  );
  const modeBoundaries = [FOQI_START, CHANQI_START, CHANQI_END].filter((date) => date > now);
  const nextBoundary = [...dailyBoundaries, ...modeBoundaries].reduce(
    (earliest, date) => (date < earliest ? date : earliest),
    new Date(now.getTime() + MINUTES_PER_DAY * 60 * 1000)
  );

  const delayToBoundary = nextBoundary.getTime() - now.getTime() + 250;
  return Math.max(1000, Math.min(delayToBoundary, 10 * 60 * 1000));
}

export function applyDisplayState(dispatch, displayState) {
  dispatch({ type: displayState.showBlackScreen ? "turnOffDisplay" : "turnOnDisplay" });
  dispatch({ type: displayState.dimDisplay ? "turnOnDimDisplay" : "turnOffDimDisplay" });
}

export function createDisplayController(dispatch, getStateFn = getDisplayState) {
  let displayController = null;

  const updateDisplayState = () => {
    const now = new Date();
    const displayState = getStateFn(now);

    console.log(
      `[${now.toLocaleString()}] Display controller: mode=${displayState.mode}, ` +
      `blackScreen=${displayState.showBlackScreen}, dimDisplay=${displayState.dimDisplay}, ` +
      `reason=${displayState.reason}`
    );

    applyDisplayState(dispatch, displayState);
    displayController = setTimeout(updateDisplayState, getNextDisplayDelayMs(now));
  };

  updateDisplayState();

  return () => clearTimeout(displayController);
}

function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isNightlyRefreshWindow(now) {
  const mode = getDisplayMode(now);
  const minuteOfDay = getMinuteOfDay(now);

  if (mode === "ChanQi") {
    return minuteOfDay >= 21 * 60 + 20 && minuteOfDay < 21 * 60 + 30;
  }

  return minuteOfDay >= 21 * 60 + 30 && minuteOfDay < 22 * 60;
}

export function isWeeklyRefreshWindow(now) {
  if (now.getDay() !== 0) {
    return false;
  }

  return isNightlyRefreshWindow(now);
}

/**
 * Pings the server to ensure connectivity and checks asset-manifest.json
 * to determine whether a newer version of the web app has been deployed.
 */
export async function checkServerAndVersion() {
  const timestamp = Date.now();

  // 1. Server Ping: Ensure the server is online and serving index.html
  try {
    const pingRes = await fetch(`/index.html?_t=${timestamp}`, {
      method: 'HEAD',
      cache: 'no-store',
      headers: { 'Pragma': 'no-cache' }
    });
    if (!pingRes.ok && pingRes.status !== 304) {
      console.warn(`[${new Date().toLocaleString()}] Scheduled refresh aborted: Server ping returned status ${pingRes.status}`);
      return { serverAvailable: false, shouldReload: false };
    }
  } catch (err) {
    console.warn(`[${new Date().toLocaleString()}] Scheduled refresh aborted: Server unreachable:`, err);
    return { serverAvailable: false, shouldReload: false };
  }

  // 2. Hash-based version detection via asset-manifest.json
  try {
    const manifestRes = await fetch(`/asset-manifest.json?_t=${timestamp}`, {
      cache: 'no-store',
      headers: { 'Pragma': 'no-cache' }
    });

    if (manifestRes.ok) {
      const manifest = await manifestRes.json();
      const latestMainJs = manifest.files && manifest.files['main.js']
        ? manifest.files['main.js']
        : Array.isArray(manifest.entrypoints)
          ? manifest.entrypoints.find((f) => f.includes('main.') && f.endsWith('.js'))
          : null;

      if (latestMainJs && typeof document !== 'undefined') {
        const cleanLatest = latestMainJs.replace(/^\//, '');
        const currentScripts = Array.from(document.querySelectorAll('script')).map(s => s.src || '');
        const isCurrentRunning = currentScripts.some(src => src.endsWith(cleanLatest) || src.includes(cleanLatest));

        if (isCurrentRunning) {
          console.log(`[${new Date().toLocaleString()}] App is already running the latest build (${cleanLatest}). No reload needed.`);
          return { serverAvailable: true, shouldReload: false, hasNewVersion: false };
        } else {
          console.log(`[${new Date().toLocaleString()}] New version detected on server: ${cleanLatest}. Triggering reload.`);
          return { serverAvailable: true, shouldReload: true, hasNewVersion: true };
        }
      }
    }
  } catch (manifestErr) {
    console.warn(`[${new Date().toLocaleString()}] Manifest check skipped or asset-manifest.json unavailable; proceeding with reload since server is online:`, manifestErr);
  }

  // Fallback: server ping succeeded, proceed with reload if version cannot be inspected
  return { serverAvailable: true, shouldReload: true };
}

async function maybeRefreshForWindow(now, { isWindowFn, storageKey, label }) {
  if (!isWindowFn(now)) {
    return false;
  }

  const refreshKey = `${getLocalDateKey(now)}:${getDisplayMode(now)}`;

  try {
    if (window.localStorage.getItem(storageKey) === refreshKey) {
      return false;
    }
  } catch (error) {
    console.log(`${label} localStorage check failed`, error);
  }

  // Check server availability and build hash before reloading
  const check = await checkServerAndVersion();

  // If server is not responding, do not set localStorage so it can retry later in the window
  if (!check.serverAvailable) {
    return false;
  }

  // Mark localStorage so we don't repeat the check/reload in the same window
  try {
    window.localStorage.setItem(storageKey, refreshKey);
  } catch (error) {
    console.log(`${label} localStorage setItem failed`, error);
  }

  if (!check.shouldReload) {
    return false;
  }

  console.log(`[${now.toLocaleString()}] ${label} triggered in scheduled window with cache-busting version parameter.`);
  try {
    const targetUrl = new URL(window.location.href);
    targetUrl.searchParams.set("_v", Date.now().toString());
    window.location.replace(targetUrl.toString());
  } catch (navErr) {
    console.warn("URL cache-busting replace failed; falling back to window.location.reload():", navErr);
    window.location.reload();
  }
  return true;
}

export async function maybeRefreshForWeeklyWindow(now = new Date()) {
  return maybeRefreshForWindow(now, {
    isWindowFn: isWeeklyRefreshWindow,
    storageKey: WEEKLY_REFRESH_KEY,
    label: "weekly refresh",
  });
}

export async function maybeRefreshForNightlyWindow(now = new Date()) {
  return maybeRefreshForWindow(now, {
    isWindowFn: isNightlyRefreshWindow,
    storageKey: NIGHTLY_REFRESH_KEY,
    label: "nightly refresh",
  });
}

export function createWeeklyRefreshController() {
  maybeRefreshForWeeklyWindow();
  return setInterval(() => maybeRefreshForWeeklyWindow(), 60 * 1000);
}

export function createNightlyRefreshController() {
  maybeRefreshForNightlyWindow();
  return setInterval(() => maybeRefreshForNightlyWindow(), 60 * 1000);
}