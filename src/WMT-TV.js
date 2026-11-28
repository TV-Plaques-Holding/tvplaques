
import './App.css';
import React, { useEffect } from 'react';
import PlaqueCarousel from './Carousel';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux'
import { useSelector } from 'react-redux'
import HighlightPlaque from './HighlightPlaque';
//import HighlightPlaque from './HighlightPlaque-gpt';
import Box from '@mui/material/Box';
import SearchBar from './SearchBox';
import {NUM_ROWS} from "./plaques";
import {CARD_HEIGHT, CARD_WIDTH, CARD_MARGIN, W_CARD_HEIGHT, W_CARD_MARGIN, W_CARD_WIDTH} from './SVGPlaqueCard';
import {MARGIN_PIXELS} from './SVGPlaqueView';
import axios from 'axios';
import useKeypress from 'react-use-keypress';
import {
  createDisplayController,
  createNightlyRefreshController,
  createWeeklyRefreshController,
  maybeRefreshForNightlyWindow,
  maybeRefreshForWeeklyWindow,
} from './displaySchedule';

export function WMT_TV({ isCanary = false, ...props }) {

  const dispatch = useDispatch();
      const navigate = useNavigate();
  const rowHeight = useSelector((state) => state.rowHeight);
  const totalPages = useSelector((state) => state.totalPages);
  const showSearchBar=useSelector((state)=>state.showSearchBar);
  const initDone=useSelector((state)=>state.initDone);
  const showBlackScreen=useSelector((state)=>state.showBlackScreen);
  const dimDisplay=useSelector((state)=>state.dimDisplay);
  
    useKeypress(["h"], (event) => {
    event.preventDefault();
    dispatch({type:"closeHighlightPopup"});
      navigate('/');
    
  });
  
    function handleResize() {
  
    const singleRowHeight=(window.screen.height - MARGIN_PIXELS)*0.98;
    const singleRowScale=singleRowHeight/W_CARD_HEIGHT;
    const singleRowPicWidth=Math.floor(W_CARD_WIDTH*singleRowScale);
    const singleRowImagesPerRow = Math.floor((window.screen.width - MARGIN_PIXELS) *0.98/ (singleRowPicWidth + 2*W_CARD_MARGIN));
    // const singleRowImagesPerRow =1;
  
    const highlightPlaqueHeight=Math.floor(window.screen.height*0.8)
    
    let rowHeight = Math.floor(window.screen.height / 2)
    let scale = rowHeight / CARD_HEIGHT;
    let picWidth = Math.floor(CARD_WIDTH * scale);
    let picsPerCol = Math.floor(window.screen.width/ (picWidth + 2*12));
    let colWidth = Math.floor(window.screen.width / picsPerCol);
  
    dispatch({
      type: 'setWinSize',
      payload: { picsPerCol, rowHeight,singleRowImagesPerRow,singleRowHeight, colWidth, highlightPlaqueHeight }
    });
  
  }  
  
  useEffect(() => {
    const fetchData=async ()=> {
      const res=await axios.get('./plaques.json');
    
      if (res.statusText=="OK") {
        console.log(`loading ${res.data.length} plaques from plaques.json. last five are\n`, 
          // res.data
          res.data.slice(res.data.length-5)
        );

        dispatch({type:"remoteLoadAllPlaques", payload:res.data});
      }
    };
    
    new Promise((resolve)=>{
      handleResize();
      setTimeout(resolve, 1000);
    }).then(fetchData)
    .catch(error => {
      console.log('error during initialization', error);
    }).finally(()=>{
      dispatch({type:"initDone"});
    })
    
    console.log("creating plaque updater.");

    // refresh the plaques.json every half an hour.
    // bypass browser cache. the request will keep getting the same file from cache if cache is not bypassed.
    const plaqueUpdater=setInterval(
      async ()=> {
        console.log("updater wakes up");

        console.log("check if browser should reload site");
        if (isCanary) {
          maybeRefreshForNightlyWindow();
        } else {
          maybeRefreshForWeeklyWindow();
        }

        console.log("fetching plaques.json from server.")
        await axios.get('./plaques.json', {
          headers: {
            'Cache-Control': 'no-cache',
            'Pragma': 'no-cache',
            'Expires': '0',
          },
        })
        .then(response => {
          console.log(`updater received response of status code ${response.statusText} from server.`);

          if (response.statusText=="OK") {
            console.log(`updater successfully fetch plaques.json from server. plaques.json has ${response.data.length} rows. The last and latest record is\n${JSON.stringify(response.data.at(-1))}.\nDispatching remote loading event.`)

            // remote load plaques handler will not use remote loaded plaques.json if it is null or empty array.
            // no need to check for null or empty array here.
            dispatch({type:"remoteLoadAllPlaques", payload:response.data});
          }})
      },
      30*60*1000)

      console.log("creating display controller.");
      const clearDisplayController = createDisplayController(dispatch);
      const refreshController = isCanary
        ? createNightlyRefreshController()
        : createWeeklyRefreshController();
        
    return ()=>{
      clearInterval(plaqueUpdater);
      clearDisplayController();
      clearInterval(refreshController);
    }
  }, [isCanary]);

  if (showBlackScreen) {
    return <div style={{height: `${window.screen.height}px`, width: `${window.screen.width}px`, backgroundColor: "black"}} />
  }
  
    let dimScreen=<></>
  if (dimDisplay) {
    dimScreen=<div style={{
      height: `${window.screen.height}px`, 
      width: `${window.screen.width}px`, backgroundColor: "black", 
      position: "absolute", 
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      zIndex: 10,
      opacity: .95}} />
  }


  return (
    <div style={{overflow: "hidden", overflowX: "hidden" }}>
          {dimScreen}
      <SearchBar />
      <Box
        // onMouseMove={handleMouseMove}
        style={{width: window.screen.width, height: window.screen.height }}>
      <PlaqueCarousel />
      </Box>
      <HighlightPlaque />
    </div>
  );
}

export function WMT_MMB_TV(props) {
  const dispatch = useDispatch();
dispatch({type:'setTV', payload:{location:"WMT", plaqueTypes:["mmb","wmmb","ayw",], mmbColor:"new"}});
return WMT_TV(props);
}

// WMT Rebirth is the canary for nightly builds: refresh every night instead of once a week.
export function WMT_Rebirth_TV(props) {
  const dispatch = useDispatch();
dispatch({type:'setTV', payload:{location:"WMT", plaqueTypes:["rebirth","wrebirth",], mmbColor:"old"}});
return WMT_TV({ ...props, isCanary: true });
}
