import './App.css';
import React, { useEffect } from 'react';
import PlaqueCarousel from './Carousel';
import { useDispatch, useSelector } from 'react-redux';
import HighlightPlaque from './HighlightPlaque';
import Box from '@mui/material/Box';
import SearchBar from './SearchBox';
import { NUM_ROWS } from './plaques';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  CARD_MARGIN,
  W_CARD_HEIGHT,
  W_CARD_MARGIN,
  W_CARD_WIDTH,
} from './SVGPlaqueCard';
import { MARGIN_PIXELS } from './SVGPlaqueView';
import axios from 'axios';
import {
  applyDisplayState,
  createDisplayController,
  createWeeklyRefreshController,
  getDisplayState,
  maybeRefreshForWeeklyWindow,
} from './displaySchedule';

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
  const curMin = now.getHours() * 60 + now.getMinutes();
  if (onMin === null || offMin === null) return getDisplayState(now);
  const isOff =
    onMin <= offMin
      ? curMin < onMin || curMin >= offMin
      : curMin >= offMin && curMin < onMin;
  return {
    mode: active.name || 'Schedule',
    showBlackScreen: isOff,
    dimDisplay: false,
    reason: `${active.name}: ${active.on_time}-${active.off_time}`,
  };
}

function App(props) {
  const dispatch = useDispatch();

  function handleResize() {
    const isPhotoBooth =
      new URLSearchParams(window.location.search).get('tv')?.toLowerCase() === 'photobooth';
    const singleRowHeight = isPhotoBooth
      ? Math.max(1, window.innerHeight - 24)
      : (window.screen.height - MARGIN_PIXELS) * 0.98;
    const singleRowScale = singleRowHeight / W_CARD_HEIGHT;
    const singleRowPicWidth = Math.floor(W_CARD_WIDTH * singleRowScale);
    const singleRowImagesPerRow = isPhotoBooth
      ? Math.max(1, Math.floor((window.innerWidth - 40) / (singleRowPicWidth + 20)))
      : Math.floor(
          ((window.screen.width - MARGIN_PIXELS) * 0.98) /
            (singleRowPicWidth + 2 * W_CARD_MARGIN)
        );

    const highlightPlaqueHeight = Math.floor(window.screen.height * 0.85);

    let rowHeight = Math.floor(((window.screen.height - MARGIN_PIXELS) * 0.94) / NUM_ROWS);
    let scale = rowHeight / CARD_HEIGHT;
    let picWidth = Math.floor(CARD_WIDTH * scale);
    let picsPerCol = Math.floor(
      ((window.screen.width - MARGIN_PIXELS) * 0.94) / (picWidth + 2 * CARD_MARGIN)
    );
    let colWidth = Math.floor(((window.screen.width - MARGIN_PIXELS) * 0.94) / picsPerCol);

    dispatch({
      type: 'setWinSize',
      payload: {
        picsPerCol,
        rowHeight,
        singleRowImagesPerRow,
        singleRowHeight,
        colWidth,
        highlightPlaqueHeight,
      },
    });
  }

  const rowHeight = useSelector((state) => state.rowHeight);
  const totalPages = useSelector((state) => state.totalPages);
  const showSearchBar = useSelector((state) => state.showSearchBar);
  const initDone = useSelector((state) => state.initDone);
  const showBlackScreen = useSelector((state) => state.showBlackScreen);
  const dimDisplay = useSelector((state) => state.dimDisplay);
  const l = useSelector((state) => state.location);
  const t = useSelector((state) => state.plaqueTypes);

  useEffect(() => {
    const queryParameters = new URLSearchParams(window.location.search);
    const tv = queryParameters.get('tv');
    const isV2 = queryParameters.get('v2') === '1';
    const forceOn = queryParameters.get('forceOn') === '1';
    const apiBase = process.env.REACT_APP_API_BASE || '/api';
    let location = null,
      types = [],
      mmbColor = 'old';

    // DTT TV left hand side
    // shows MMB, W-MMB, and as you wish plaques
    if (tv == 'dtttv1') {
      location = 'DTT';
      types = ['mmb', 'wmmb', 'ayw'];
    }
    // DTT TV right hand side
    // shows Rebirth, W-Rebirth plaques
    else if (tv == 'dtttv2') {
      location = 'DTT';
      types = ['rebirth', 'wrebirth'];
    }
    // GF side wall TV, front of TV is perpendicular to altar
    // shows MMB, W-MMB, and as you wish plaques
    else if (tv == 'gftv1') {
      location = 'GF';
      types = ['mmb', 'wmmb', 'ayw'];
    }
    // GF back wall TV, front of TV face altar
    // shows Rebirth, W-Rebirth plaques.
    else if (tv == 'gftv2') {
      location = 'GF';
      types = ['rebirth', 'wrebirth'];
    }
    // WMT TV on right side of Buddha hall
    // display MMB, as you wish and W-MMB plaques.
    else if (tv == 'wmttv1') {
      location = 'WMT';
      types = ['mmb', 'wmmb', 'ayw'];
      mmbColor = 'new';
    } else if (tv == 'wmttv2') {
      // WMT TV on left side of Buddha hall,
      // shows rebirth plaques. do not display W-Rebirth plaque.
      location = 'WMT';
      types = ['rebirth'];
    } else if (tv == 'wplaque') {
      location = 'DTT';
      types = ['wmmb', 'wrebirth'];
      // photo booth mode, for taking plaque photos.
      // include all plaque types, no location filter
    } else if (tv?.toLowerCase() === 'photobooth') {
      location = 'photobooth';
      types = ['wmmb', 'wrebirth', 'ayw', 'mmb', 'rebirth'];
    } else {
      location = l;
      types = t;
    }

    let v2ScheduleRules = null;

    // initialization. Fetch plaques, load fetched plaques, set screen size, set location and plaque types.
    new Promise((resolve) => {
      handleResize();
      setTimeout(resolve, 1000);
    })
      .then(
        () =>
          new Promise((resolve) => {
            dispatch({ type: 'setTV', payload: { location, plaqueTypes: types, mmbColor } });
            setTimeout(resolve, 1000);
          })
      )
      .then(async () => {
        if (isV2) {
          const res = await axios.get(`${apiBase}/tv/feed`, {
            params: { tv: tv || 'dtttv1' },
          });
          const cfg = res.data.config;
          v2ScheduleRules = res.data.displaySchedule || null;
          if (!forceOn && v2ScheduleRules) {
            applyDisplayState(dispatch, getV2DisplayState(v2ScheduleRules, new Date()));
          }
          const v2Loc = cfg.temple_code === 'ALL' ? 'photobooth' : cfg.temple_code;
          dispatch({
            type: 'setTV',
            payload: { location: v2Loc, plaqueTypes: cfg.type_order, mmbColor },
          });
          dispatch({
            type: 'remoteLoadAllPlaques',
            payload: res.data.plaques,
            versionHash: res.data.versionHash,
            useConfigOrder: true,
          });
          return;
        }

        const res = await axios.get('./plaques.json');

        if (res.statusText == 'OK') {
          console.log(
            `loading ${res.data.length} plaques from plaques.json. last five are\n`,
            res.data.slice(res.data.length - 5)
          );

          dispatch({ type: 'remoteLoadAllPlaques', payload: res.data });
        }
      })
      .catch((error) => {
        console.log('error during initialization', error);
      })
      .finally(() => {
        dispatch({ type: 'initDone' });
      });
    // end of initialization.

    console.log('creating plaque updater.');

    // refresh plaques every half an hour, bypassing browser cache.
    const plaqueUpdater = setInterval(async () => {
      console.log('updater wakes up');

      console.log('check if browser should reload site');
      maybeRefreshForWeeklyWindow();

      if (isV2) {
        const res = await axios.get(`${apiBase}/tv/feed`, {
          params: { tv: tv || 'dtttv1' },
        });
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

      console.log('fetching plaques.json from server.');
      await axios
        .get('./plaques.json', {
          headers: {
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
            Expires: '0',
          },
        })
        .then((response) => {
          console.log(
            `updater received response of status code ${response.statusText} from server.`
          );

          if (response.statusText == 'OK') {
            console.log(
              `updater successfully fetch plaques.json from server. plaques.json has ${response.data.length} rows. The last and latest record is\n${JSON.stringify(response.data.at(-1))}.\nDispatching remote loading event.`
            );

            dispatch({ type: 'remoteLoadAllPlaques', payload: response.data });
          }
        });
    }, 30 * 60 * 1000);

    console.log('creating display controller.');
    const isPb = tv?.toLowerCase() === 'photobooth';
    let clearDisplayController = () => {};
    let weeklyRefreshController = null;

    if (isPb || forceOn) {
      console.log(
        isPb
          ? 'photobooth mode: skipping display controller, forcing display ON'
          : 'forceOn=1: skipping display controller, forcing display ON'
      );
      dispatch({ type: 'turnOnDisplay' });
      dispatch({ type: 'turnOffDimDisplay' });
    } else if (isV2) {
      clearDisplayController = createDisplayController(dispatch, (now) =>
        v2ScheduleRules ? getV2DisplayState(v2ScheduleRules, now) : getDisplayState(now)
      );
      weeklyRefreshController = createWeeklyRefreshController();
    } else {
      clearDisplayController = createDisplayController(dispatch);
      weeklyRefreshController = createWeeklyRefreshController();
    }

    return () => {
      clearInterval(plaqueUpdater);
      clearDisplayController();
      clearInterval(weeklyRefreshController);
    };
  }, []);

  const isPhotoBoothMode = l?.toLowerCase() === 'photobooth';

  if (showBlackScreen && !isPhotoBoothMode) {
    return (
      <div
        style={{
          height: '100vh',
          width: '100vw',
          overflow: 'hidden',
          backgroundColor: 'black',
        }}
      />
    );
  }

  let dimScreen = <></>;
  if (dimDisplay && !isPhotoBoothMode) {
    dimScreen = (
      <div
        style={{
          height: `${window.screen.height}px`,
          width: `${window.screen.width}px`,
          backgroundColor: 'black',
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          zIndex: 10,
          opacity: 0.95,
        }}
      />
    );
  }

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', backgroundColor: 'black' }}>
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