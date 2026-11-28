
import './App.css';
import React, { useEffect } from 'react';
import PlaqueCarousel from './Carousel';
import { useDispatch } from 'react-redux'
import { useSelector } from 'react-redux'
import HighlightPlaque from './HighlightPlaque';
import Box from '@mui/material/Box';
import {NUM_ROWS} from "./plaques";
import {CARD_HEIGHT, CARD_WIDTH, CARD_MARGIN, W_CARD_HEIGHT, W_CARD_MARGIN, W_CARD_WIDTH} from './SVGPlaqueCard';
import {MARGIN_PIXELS} from './SVGPlaqueView';
import { Fab } from "@mui/material";
import SearchOffIcon from '@mui/icons-material/SearchOff';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate } from 'react-router-dom';
import HomeIcon from '@mui/icons-material/Home';
import { createDisplayController } from './displaySchedule';

function SearchGalleryView(props) {

  const dispatch = useDispatch();
const navigate = useNavigate();
  function handleResize() {
    const singleRowHeight=(window.screen.height - MARGIN_PIXELS)*0.98;
    const singleRowScale=singleRowHeight/W_CARD_HEIGHT;
    const singleRowPicWidth=Math.floor(W_CARD_WIDTH*singleRowScale);
    const singleRowImagesPerRow = Math.floor((window.screen.width - MARGIN_PIXELS) *0.98/ (singleRowPicWidth + 2*W_CARD_MARGIN));
    // const singleRowImagesPerRow =1;
  
    const highlightPlaqueHeight=Math.floor(window.screen.height*0.8)

    
    let rowHeight = Math.floor((window.screen.height - MARGIN_PIXELS)*0.94 / NUM_ROWS)
    let scale = rowHeight / CARD_HEIGHT;
    let picWidth = Math.floor(CARD_WIDTH * scale);
    let picsPerCol = Math.floor((window.screen.width - MARGIN_PIXELS)*0.94/ (picWidth + 2*CARD_MARGIN));
    let colWidth = Math.floor((window.screen.width - MARGIN_PIXELS)*0.94 / picsPerCol);
  
    dispatch({
      type: 'setWinSize',
      payload: { picsPerCol, rowHeight,singleRowImagesPerRow,singleRowHeight, colWidth, highlightPlaqueHeight }
    });
  
  }

  const rowHeight = useSelector((state) => state.rowHeight);
  const totalPages = useSelector((state) => state.totalPages);
const initDone=useSelector((state)=>state.initDone);
  const showBlackScreen=useSelector((state)=>state.showBlackScreen);
  const dimDisplay=useSelector((state)=>state.dimDisplay);

  useEffect(() => {

    // initialization. Fetch plaques, load fetched plaques, set screen size, set location and plaque types.
    new Promise((resolve)=>{
      handleResize();
      setTimeout(resolve, 1000);
    }).catch(error => {
      console.log('error during initialization', error);
    }).finally(()=>{
      dispatch({type:"initDone"});
    })
    // end of initialization.
 
      console.log("creating display controller.");
      const clearDisplayController = createDisplayController(dispatch);

     
    return ()=>{
         clearDisplayController();
    }
  }, []);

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
    <div style={{overflow: "hidden", height: "100%" }}>
      {dimScreen}
      <Box style={{overflow: "hidden"}}>
      <PlaqueCarousel  />
      </Box>
      <HighlightPlaque />
      

    <div>
    <Fab color='warning' sx={{
  position: 'fixed',
  bottom: "120px",
  right: "50px",
}} onClick={()=>{
  // dispatch({ type: 'showSearchResult', payload: "" });
  navigate("/");
}}>
  <SearchIcon />
</Fab>
    <Fab color="primary" sx={{
      position: 'fixed',
      bottom: "50px",
      right: "50px",
    }} onClick={()=>{
    dispatch({ type: 'updateSearchTerm', payload: "" });
      dispatch({ type: 'clearSearchResult', payload: "" });
      navigate("/");
    }}>
      <HomeIcon />
    </Fab></div>;
  
    </div>
  );
}

export default SearchGalleryView;
