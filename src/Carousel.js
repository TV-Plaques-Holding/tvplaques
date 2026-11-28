import SVGPlaqueView from './SVGPlaqueView';
import React, { useEffect, Children } from 'react';
// import { Carousel } from 'react-responsive-carousel';
// import "react-responsive-carousel/lib/styles/carousel.min.css";
import { useDispatch } from 'react-redux'
import { useSelector } from 'react-redux'
import { Box } from '@mui/material';
import { current } from '@reduxjs/toolkit';
import Carousel from 'react-bootstrap/Carousel'
import 'bootstrap/dist/css/bootstrap.min.css';
import "./carousel.css";
import { Fab } from "@mui/material";
import SearchOffIcon from '@mui/icons-material/SearchOff';
import SearchIcon from '@mui/icons-material/Search';
import { useNavigate } from 'react-router-dom';


function PlaqueCarousel() {
  const dispatch = useDispatch();
    const navigate = useNavigate();
    
  const highlightPlaque = useSelector((state) => state.highlightPlaque);
  const searchResult = useSelector((state) => state.searchResults);
  const totalPages = useSelector((state) => state.totalPages);
  const showSearchBar=useSelector((state)=>state.showSearchBar);
  const carouselAutoplay=useSelector(s=>s.carouselAutoplay);
  const currentPage=useSelector(s=>s.currentPage);
  const location=useSelector(s=>s.location);

  const isPhotoBooth = location === "photobooth";
  if (totalPages ===0) {
    if (isPhotoBooth) {
      return (
        <div style={{backgroundColor:"black", color:"white", width:"100vw", height:"100vh", display:"flex", flexDirection:"column", justifyContent:"center", alignItems:"center", padding:40, boxSizing:"border-box"}}>
          <h2>Photobooth: No pages found</h2>
          <p style={{opacity:0.8, maxWidth:800, textAlign:"center"}}>
            No eligible plaques were found. Photobooth includes ordinary and Dharma Assembly
            plaques with request and expiry dates that are unexpired or permanent.
          </p>
          <p style={{fontSize:12, opacity:0.6}}>location={location} | totalPages={totalPages}</p>
        </div>
      );
    }
    return <></>
  }

  if (isPhotoBooth) {
    // Mount only the current page. Navigation is exclusively through these arrows.
    const page = Math.min(Math.max(currentPage ?? 0, 0), totalPages - 1);
    const movePage = (direction) => dispatch({
      type: "setCurrentPage",
      payload: (page + direction + totalPages) % totalPages
    });
    return (
      <div className="carousel slide" style={{ width: "100vw", height: window.innerHeight, backgroundColor: "black", overflow: "hidden" }}>
        <div className="carousel-inner">
          <div className="carousel-item active">
            <SVGPlaqueView key={page} page={page} />
          </div>
        </div>
        <button type="button" className="carousel-control-prev" aria-label="Previous page" disabled={totalPages < 2} onClick={() => movePage(-1)}>
          <span className="carousel-control-prev-icon" aria-hidden="true" />
        </button>
        <button type="button" className="carousel-control-next" aria-label="Next page" disabled={totalPages < 2} onClick={() => movePage(1)}>
          <span className="carousel-control-next-icon" aria-hidden="true" />
        </button>
      </div>
    );
  }

  let autoPlayCarousel = carouselAutoplay;
  if (highlightPlaque != null || showSearchBar || isPhotoBooth) {
    autoPlayCarousel = false;

  }

  // the pages are layed out horizontally from left to right like a long horizontal scrolls that span many screens
  // there is some gap between adjacent pages
  // a segment of the scroll is shown at any given time, 
  console.log(`creating carousel of ${totalPages} pages`);
  let pages=[];
  for (let i = 0; i < totalPages; i++) {
    // setting the background color of <Box> to black
    // so the gaps between two <SVGPlaqueView> pages appears black instead of white.
    pages.push(<Carousel.Item style={{width: `${Math.floor(0.995*window.innerWidth)}px`, height: window.innerHeight, backgroundColor:"black"}}><SVGPlaqueView page={i} style={{overflow: "hidden", overflowX: "hidden" }} /></Carousel.Item>);
  }

  const onItemChange = (selectedIndex) => {
    dispatch({type:"setCurrentPage", payload: selectedIndex});
  };

  const scrollInterval=30000;

  // no page indicator, have left right arrows to flip left or right (controls), 
  // scroll the page automatically with scrollInterval, except in photo booth mode.
  // do not pause the automatic scroll when mouse hover on the object. In this app, the object in carousel is the entire page, so the mouse is likely always hovering over it.
  // when autoplayCarousel is set to false, set the interval to null, which will stop the automatic scrolling.
  // React will omit activeIndex attribute if currentPage==null. (an answer from StackOverflow)
  return (
    <div>
    <Carousel indicators={false} controls={true} interval={autoPlayCarousel? scrollInterval:null} pause={false} activeIndex={currentPage} onSelect={onItemChange} style={{ width: "fit-content", height: window.innerHeight, padding: `0px ${Math.floor(0.005*window.innerHeight)}px`, boxSizing: "border-box", backgroundColor:"black" }}>
      {pages}
      </Carousel>
      
      </div>
  );
}

export default PlaqueCarousel;
