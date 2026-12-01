import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import SVGPlaqueView from './SVGPlaqueView';
import Carousel from 'react-bootstrap/Carousel';
import 'bootstrap/dist/css/bootstrap.min.css';
import './carousel.css';
import { useNavigate } from 'react-router-dom';

function PlaqueCarousel() {
  const dispatch = useDispatch();

  useEffect(() => {
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, []);
  const navigate = useNavigate();

  const highlightPlaque = useSelector((state) => state.highlightPlaque);
  const totalPages = useSelector((state) => state.totalPages);
  const showSearchBar = useSelector((state) => state.showSearchBar);
  const carouselAutoplay = useSelector((s) => s.carouselAutoplay);
  const currentPage = useSelector((s) => s.currentPage);
  const location = useSelector((s) => s.location);

  const isPhotoBooth = location?.toLowerCase() === 'photobooth';
  if (totalPages === 0) {
    if (isPhotoBooth) {
      return (
        <div
          style={{
            backgroundColor: 'black',
            color: 'white',
            width: '100vw',
            height: '100vh',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 40,
            boxSizing: 'border-box',
          }}
        >
          <h2>Photobooth: No pages found</h2>
          <p style={{ opacity: 0.8, maxWidth: 800, textAlign: 'center' }}>
            No eligible plaques were found. Photobooth includes ordinary and Dharma Assembly
            plaques with request and expiry dates that are unexpired or permanent.
          </p>
          <p style={{ fontSize: 12, opacity: 0.6 }}>
            location={location} | totalPages={totalPages}
          </p>
        </div>
      );
    }
    return <></>;
  }

  if (isPhotoBooth) {
    // Mount only the current page. Navigation is exclusively through these arrows.
    const page = Math.min(Math.max(currentPage ?? 0, 0), totalPages - 1);
    const movePage = (direction) =>
      dispatch({
        type: 'setCurrentPage',
        payload: (page + direction + totalPages) % totalPages,
      });
    return (
      <div
        className="carousel slide"
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          backgroundColor: 'black',
          overflow: 'hidden',
        }}
      >
        <div className="carousel-inner">
          <div className="carousel-item active">
            <SVGPlaqueView key={page} page={page} />
          </div>
        </div>
        <button
          type="button"
          className="carousel-control-prev"
          aria-label="Previous page"
          disabled={totalPages < 2}
          onClick={() => movePage(-1)}
        >
          <span className="carousel-control-prev-icon" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="carousel-control-next"
          aria-label="Next page"
          disabled={totalPages < 2}
          onClick={() => movePage(1)}
        >
          <span className="carousel-control-next-icon" aria-hidden="true" />
        </button>
      </div>
    );
  }

  let autoPlayCarousel = carouselAutoplay;
  if (highlightPlaque != null || showSearchBar || isPhotoBooth) {
    autoPlayCarousel = false;
  }

  console.log(`creating carousel of ${totalPages} pages`);
  let pages = [];
  for (let i = 0; i < totalPages; i++) {
    pages.push(
      <Carousel.Item
        key={i}
        style={{
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          backgroundColor: 'black',
        }}
      >
        <SVGPlaqueView page={i} style={{ overflow: 'hidden', overflowX: 'hidden' }} />
      </Carousel.Item>
    );
  }

  const onItemChange = (selectedIndex) => {
    dispatch({ type: 'setCurrentPage', payload: selectedIndex });
  };

  const scrollInterval = 30000;

  return (
    <div style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', overflow: 'hidden', backgroundColor: 'black' }}>
      <Carousel
        indicators={false}
        controls={true}
        interval={autoPlayCarousel ? scrollInterval : null}
        pause={false}
        activeIndex={currentPage}
        onSelect={onItemChange}
        style={{
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          boxSizing: 'border-box',
          backgroundColor: 'black',
        }}
      >
        {pages}
      </Carousel>
    </div>
  );
}

export default PlaqueCarousel;
