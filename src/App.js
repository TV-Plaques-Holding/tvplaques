import './App.css';
import React, { useEffect } from 'react';
import PlaqueCarousel from './Carousel';
import { useDispatch, useSelector } from 'react-redux';
import HighlightPlaque from './HighlightPlaque';
import Box from '@mui/material/Box';
import SearchBar from './SearchBox';
import { NUM_ROWS } from './plaques';
import { CARD_HEIGHT, CARD_WIDTH, CARD_MARGIN, W_CARD_HEIGHT, W_CARD_MARGIN, W_CARD_WIDTH } from './SVGPlaqueCard';
import { MARGIN_PIXELS } from './SVGPlaqueView';
import axios from 'axios';
import {
  createDisplayController,
  createWeeklyRefreshController,
  getDisplayState,
  maybeRefreshForWeeklyWindow,
} from './displaySchedule';

const MINUTES_PER_DAY = 24 * 60;
const DISPLAY_DAILY_BOUNDARIES = [
  [0, 0],
  [3, 50],
  [19, 0],
  [19, 20],
  [21, 30],
  [22, 15],
  [23, 0],
];

function getMinuteOfDay(date) {
  return date.getHours() * 60 + date.getMinutes();
}

function getNextTimeOfDay(now, hour, minute) {
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);
  if (next <= now) {
    next.setDate(next.getDate() + 1);
  }
  return next;
}

function getNextV2DisplayDelayMs(now = new Date()) {
  const dailyBoundaries = DISPLAY_DAILY_BOUNDARIES.map(([hour, minute]) =>
    getNextTimeOfDay(now, hour, minute)
  );
  const nextBoundary = dailyBoundaries.reduce(
    (earliest, date) => (date < earliest ? date : earliest),
    new Date(now.getTime() + MINUTES_PER_DAY * 60 * 1000)
  );
  const delayToBoundary = nextBoundary.getTime() - now.getTime() + 250;
  return Math.max(1000, Math.min(delayToBoundary, 10 * 60 * 1000));
}

function parseTimeToMinutes(hhmm) {
  const [h, m] = String(hhmm || '').split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
}

function getScheduleSpecificity(rule) {
  if (rule.rule_scope === 'default') return 1;
  if (rule.repeat_kind === 'yearly') return 2;
  if (rule.repeat_kind === 'monthly') return 3;
  if (rule.repeat_kind === 'weekly') return 4;
  if (rule.start_date && (!rule.end_date || rule.end_date === rule.start_date)) return 6;
  return 5;
}

function getV2DisplayState(rules, now = new Date()) {
  if (!Array.isArray(rules) || rules.length === 0) return getDisplayState(now);
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const todayIso = `${yyyy}-${mm}-${dd}`;

  const matching = rules.filter((r) => {
    if (!r.is_active) return false;
    if (r.rule_scope === 'default') return true;
    const start = r.start_date;
    const end = r.end_date || r.start_date;
    if (!start) return false;
    if (!r.repeat_kind || r.repeat_kind === 'none') return todayIso >= start && todayIso <= end;
    if (todayIso < start) return false;
    if (r.repeat_kind === 'weekly') {
      const s = new Date(`${start}T00:00:00Z`);
      const e = new Date(`${end}T00:00:00Z`);
      const t = new Date(`${todayIso}T00:00:00Z`);
      const diff = Math.round((t - s) / 86400000);
      const span = Math.max(0, Math.round((e - s) / 86400000));
      return (diff % 7) <= span;
    }
    if (r.repeat_kind === 'monthly') {
      return Number(dd) >= Number(start.slice(8, 10)) && Number(dd) <= Number(end.slice(8, 10));
    }
    if (r.repeat_kind === 'yearly') {
      const tMd = todayIso.slice(5);
      const sMd = start.slice(5);
      const eMd = end.slice(5);
      return sMd <= eMd ? (tMd >= sMd && tMd <= eMd) : (tMd >= sMd || tMd <= eMd);
    }
    return false;
  });

  if (matching.length === 0) return getDisplayState(now);
  matching.sort((a, b) => getScheduleSpecificity(b) - getScheduleSpecificity(a));
  const active = matching[0];
  const onMin = parseTimeToMinutes(active.on_time);
  const offMin = parseTimeToMinutes(active.off_time);
  const curMin = getMinuteOfDay(now);
  if (onMin === null || offMin === null) return getDisplayState(now);
  const isOff = onMin <= offMin ? (curMin < onMin || curMin >= offMin) : (curMin >= offMin && curMin < onMin);
  return {
    mode: active.name || 'Schedule',
    showBlackScreen: isOff,
    dimDisplay: false,
    reason: `${active.name}: ${active.on_time}-${active.off_time}`,
  };
}

function applyDisplayState(dispatch, displayState) {
  dispatch({ type: displayState.showBlackScreen ? "turnOffDisplay" : "turnOnDisplay" });
  dispatch({ type: displayState.dimDisplay ? "turnOnDimDisplay" : "turnOffDimDisplay" });
}

function App(props) {
  const dispatch = useDispatch();

  function handleResize() {
    const isPhotoBooth = new URLSearchParams(window.location.search).get("tv")?.toLowerCase() === "photobooth";
    const singleRowHeight = isPhotoBooth
      ? Math.max(1, window.innerHeight - 24)
      : (window.screen.height - MARGIN_PIXELS) * 0.98;
    const singleRowScale = singleRowHeight / W_CARD_HEIGHT;
    const singleRowPicWidth = Math.floor(W_CARD_WIDTH * singleRowScale);
    const singleRowImagesPerRow = isPhotoBooth
      ? Math.max(1, Math.floor((window.innerWidth - 40) / (singleRowPicWidth + 20)))
      : Math.floor((window.screen.width - MARGIN_PIXELS) * 0.98 / (singleRowPicWidth + 2 * W_CARD_MARGIN));

    const highlightPlaqueHeight = Math.floor(window.screen.height * 0.85);
    const doubleRowHeight = Math.floor((window.screen.height - MARGIN_PIXELS) * 0.97 / NUM_ROWS);
    const doubleRowScale = doubleRowHeight / CARD_HEIGHT;
    const doubleRowPicWidth = Math.floor(CARD_WIDTH * doubleRowScale);
    const doubleRowImagesPerRow = Math.floor((window.screen.width - MARGIN_PIXELS) * 0.98 / (doubleRowPicWidth + 2 * CARD_MARGIN));

    console.log("window size: ", window.screen.width, " x ", window.screen.height);
    console.log("single row height: ", singleRowHeight, " pics per row: ", singleRowImagesPerRow);
    console.log("double row height: ", doubleRowHeight, " pics per row: ", doubleRowImagesPerRow);
    console.log("highlight plaque height: ", highlightPlaqueHeight);

    dispatch({
      type: "resize",
      payload: {
        singleRowHeight,
        singleRowImagesPerRow,
        doubleRowHeight,
        picsPerCol: doubleRowImagesPerRow,
        highlightPlaqueHeight,
      },
    });
  }

  const showBlackScreen = useSelector((state) => state.showBlackScreen);
  const dimDisplay = useSelector((state) => state.dimDisplay);
  const l = useSelector((state) => state.location);
  const t = useSelector((state) => state.plaqueTypes);

  useEffect(() => {
    const queryParameters = new URLSearchParams(window.location.search);
    const tv = queryParameters.get("tv");
    const isV2 = queryParameters.get("v2") === "1";
    const forceOn = queryParameters.get("forceOn") === "1";
    const apiBase = process.env.REACT_APP_API_BASE || '/api';
    let location = null, types = [], mmbColor = "old";

    // DTT TV left hand side
    if (tv == "dtttv1") {
      location = "DTT";
      types = ["mmb", "wmmb", "ayw"];
    } else if (tv == "dtttv2") {
      // DTT TV right hand side
      location = "DTT";
      types = ["rebirth", "wrebirth"];
    } else if (tv == "gftv1") {
      // GF TV back wall
      location = "GF";
      types = ["mmb", "wmmb", "ayw"];
    } else if (tv == "gftv2") {
      // GF TV side wall
      location = "GF";
      types = ["rebirth", "wrebirth"];
    } else if (tv == "wmttv1") {
      // WMT TV on right side of Buddha hall
      location = "WMT";
      types = ["mmb", "wmmb", "ayw"];
      mmbColor = "new";
    } else if (tv == "wmttv2") {
      // WMT TV on left side of Buddha hall
      location = "WMT";
      types = ["rebirth"];
    } else if (tv == "wplaque") {
      location = "DTT";
      types = ["wmmb", "wrebirth"];
    } else if (tv?.toLowerCase() === "photobooth") {
      location = "photobooth";
      types = ["wmmb", "wrebirth", "ayw", "mmb", "rebirth"];
    } else {
      location = l;
      types = t;
    }

    let v2ScheduleRules = null;

    // Initialization: fetch plaques, set screen size, location, and plaque types.
    new Promise((resolve) => {
      handleResize();
      setTimeout(resolve, 1000);
    }).then(() => new Promise((resolve) => {
      dispatch({ type: 'setTV', payload: { location, plaqueTypes: types, mmbColor } });
      setTimeout(resolve, 1000);
    })).then(async () => {
      if (isV2) {
        const res = await axios.get(`${apiBase}/tv/feed`, { params: { tv: tv || 'dtttv1' } });
        const cfg = res.data.config;
        v2ScheduleRules = res.data.displaySchedule || null;
        if (!forceOn && v2ScheduleRules) {
          applyDisplayState(dispatch, getV2DisplayState(v2ScheduleRules, new Date()));
        }
        const v2Loc = cfg.temple_code === 'ALL' ? 'photobooth' : cfg.temple_code;
        dispatch({ type: 'setLocation', payload: v2Loc });
        dispatch({ type: 'setPlaqueTypes', payload: cfg.type_order });
        dispatch({
          type: 'remoteLoadAllPlaques',
          payload: res.data.plaques,
          versionHash: res.data.versionHash,
          useConfigOrder: true,
        });
        return;
      }

      const res = await axios.get('./plaques.json');

      if (res.statusText == "OK") {
        console.log(
          `loading ${res.data.length} plaques from plaques.json. last five are\n`,
          res.data.slice(res.data.length - 5)
        );
        dispatch({ type: 'remoteLoadAllPlaques', payload: res.data });
      }
    });

    console.log("creating plaque updater.");

    const plaqueUpdater = setInterval(
      async () => {
        console.log("updater wakes up");
        console.log("check if browser should reload site");
        maybeRefreshForWeeklyWindow();

        if (isV2) {
          const res = await axios.get(`${apiBase}/tv/feed`, { params: { tv: tv || 'dtttv1' } });
          v2ScheduleRules = res.data.displaySchedule || v2ScheduleRules;
          if (!forceOn && v2ScheduleRules) {
            applyDisplayState(dispatch, getV2DisplayState(v2ScheduleRules, new Date()));
          }
          dispatch({
            type: 'remoteLoadAllPlaques',
            payload: res.data.plaques,
            versionHash: res.data.versionHash,
            useConfigOrder: true,
          });
          return;
        }

        console.log("fetching plaques.json from server.");
        await axios.get('./plaques.json', {
          headers: {
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache',
            'Expires': '0',
          },
        }).then((response) => {
          console.log(`updater received response of status code ${response.statusText} from server.`);
          if (response.statusText == "OK") {
            console.log(
              `updater successfully fetch plaques.json from server. plaques.json has ${response.data.length} rows. The last and latest record is\n${JSON.stringify(response.data.at(-1))}.\nDispatching remote loading event.`
            );
            dispatch({ type: 'remoteLoadAllPlaques', payload: response.data });
          }
        });
      },
      30 * 60 * 1000
    );

    console.log("creating display controller.");
    const isPb = tv?.toLowerCase() === "photobooth";
    let clearDisplayController = () => {};
    let weeklyRefreshController = null;
    let v2DisplayTimer = null;

    if (isPb || forceOn) {
      console.log(isPb ? "photobooth mode: skipping display controller, forcing display ON" : "forceOn=1: forcing display ON");
      dispatch({ type: "turnOnDisplay" });
      dispatch({ type: "turnOffDimDisplay" });
    } else if (isV2) {
      const updateV2DisplayState = () => {
        const now = new Date();
        const displayState = v2ScheduleRules
          ? getV2DisplayState(v2ScheduleRules, now)
          : getDisplayState(now);
        applyDisplayState(dispatch, displayState);
        v2DisplayTimer = setTimeout(updateV2DisplayState, getNextV2DisplayDelayMs(now));
      };
      updateV2DisplayState();
      weeklyRefreshController = createWeeklyRefreshController();
    } else {
      clearDisplayController = createDisplayController(dispatch);
      weeklyRefreshController = createWeeklyRefreshController();
    }

    return () => {
      clearInterval(plaqueUpdater);
      clearDisplayController();
      clearInterval(weeklyRefreshController);
      clearTimeout(v2DisplayTimer);
    };
  }, []);

  const isPhotoBoothMode = l?.toLowerCase() === "photobooth";

  if (showBlackScreen && !isPhotoBoothMode) {
    return <div style={{ height: `${window.screen.height}px`, width: `${window.screen.width}px`, backgroundColor: "black" }} />;
  }

  let dimScreen = <></>;
  if (dimDisplay && !isPhotoBoothMode) {
    dimScreen = (
      <div
        style={{
          height: `${window.screen.height}px`,
          width: `${window.screen.width}px`,
          backgroundColor: "black",
          opacity: 0.75,
          zIndex: 9999999999,
          position: "fixed",
          top: 0,
          left: 0,
        }}
      />
    );
  }

  return (
    <div style={{ overflow: "hidden" }}>
      {dimScreen}
      <SearchBar />
      <Box>
        <PlaqueCarousel />
      </Box>
      <HighlightPlaque />
    </div>
  );
}

export default App;