import './App.css';
import React, { useEffect } from 'react';
import PlaqueCarousel from './Carousel';
import { useDispatch } from 'react-redux';
import HighlightPlaque from './HighlightPlaque';
import Box from '@mui/material/Box';
import SearchBar from './SearchBox';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  W_CARD_HEIGHT,
  W_CARD_MARGIN,
  W_CARD_WIDTH,
} from './SVGPlaqueCard';
import { MARGIN_PIXELS } from './SVGPlaqueView';
import axios from 'axios';
import useKeypress from 'react-use-keypress';
import { useNavigate } from 'react-router-dom';

export function JMT_TV(props) {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  useKeypress(['h'], (event) => {
    event.preventDefault();
    dispatch({ type: 'closeHighlightPopup' });
    navigate('/');
  });

  function handleResize() {
    const singleRowHeight = (window.innerHeight - MARGIN_PIXELS) * 0.98;
    const singleRowScale = singleRowHeight / W_CARD_HEIGHT;
    const singleRowPicWidth = Math.floor(W_CARD_WIDTH * singleRowScale);
    const singleRowImagesPerRow = Math.max(
      1,
      Math.floor(
        ((window.innerWidth - MARGIN_PIXELS) * 0.98) /
          (singleRowPicWidth + 2 * W_CARD_MARGIN)
      )
    );

    const highlightPlaqueHeight = Math.floor(window.innerHeight * 0.8);
    const rowHeight = Math.floor(window.innerHeight / 2);
    const scale = rowHeight / CARD_HEIGHT;
    const picWidth = Math.floor(CARD_WIDTH * scale);
    const picsPerCol = Math.max(
      1,
      Math.floor(window.innerWidth / (picWidth + 2 * 12))
    );
    const colWidth = Math.floor(window.innerWidth / picsPerCol);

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

  useEffect(() => {
    // JMT is always on. Clear display state that may have been left by another route.
    dispatch({ type: 'turnOnDisplay' });
    dispatch({ type: 'turnOffDimDisplay' });

    const fetchData = async () => {
      const response = await axios.get('/plaques.json');
      if (response.status === 200 && Array.isArray(response.data)) {
        dispatch({ type: 'remoteLoadAllPlaques', payload: response.data });
      }
    };

    handleResize();

    const initializationTimer = setTimeout(() => {
      fetchData()
        .catch((error) => {
          console.log('error during JMT initialization', error);
        })
        .finally(() => {
          dispatch({ type: 'initDone' });
        });
    }, 1000);

    const plaqueUpdater = setInterval(async () => {
      try {
        const response = await axios.get('/plaques.json', {
          headers: {
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
            Expires: '0',
          },
        });

        if (response.status === 200 && Array.isArray(response.data)) {
          dispatch({ type: 'remoteLoadAllPlaques', payload: response.data });
        }
      } catch (error) {
        console.log('error updating JMT plaques', error);
      }
    }, 30 * 60 * 1000);

    return () => {
      clearTimeout(initializationTimer);
      clearInterval(plaqueUpdater);
    };
  }, [dispatch]);

  return (
    <div style={{ overflow: 'hidden', overflowX: 'hidden' }}>
      <SearchBar />
      <Box style={{ width: window.innerWidth, height: window.innerHeight }}>
        <PlaqueCarousel />
      </Box>
      <HighlightPlaque />
    </div>
  );
}

export function JMT_MMB_TV(props) {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch({
      type: 'setTV',
      payload: {
        location: 'JMT',
        plaqueTypes: ['mmb', 'wmmb', 'ayw'],
        mmbColor: 'new',
      },
    });
  }, [dispatch]);

  return <JMT_TV {...props} />;
}

export function JMT_Rebirth_TV(props) {
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch({
      type: 'setTV',
      payload: {
        location: 'JMT',
        plaqueTypes: ['rebirth', 'wrebirth'],
        mmbColor: 'old',
      },
    });
  }, [dispatch]);

  return <JMT_TV {...props} />;
}
