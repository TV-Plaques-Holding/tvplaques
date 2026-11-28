
import React, { useMemo } from 'react';
import Gallery from 'react-grid-gallery';
import {ImageList, ImageListItem, ImageListItemBar} from '@mui/material'
import { useDispatch, useSelector } from 'react-redux';
import { PlaqueSelector, CARD_MARGIN } from './SVGPlaqueCard';
import {Stack, Box} from '@mui/material';
import Masonry from '@mui/lab/Masonry';
import { addFontSizes } from './plaques';

// need to set to 3 to avoid a scroll bar on 4k resolution.
export const MARGIN_PIXELS = 1;

function getImagesFromMetadata(metadata, thumbnailSize) {
  const fetchPlaque = (p) => ({
    ...p,
    src: "",
    thumbnail: "",
    targetHeight: thumbnailSize.height,
    // targetHeight: thumbnailSize.height,
    thumbnailHeight: thumbnailSize.height,
    thumbnailWidth: thumbnailSize.width- 2*CARD_MARGIN
  });
  return metadata.map(fetchPlaque);
}

function SVGPlaqueView(props) {
  const plaqueOnPage = useSelector((state) => state.allPlaques[props.page]);
  const singleRowHeight = useSelector((state) => state.singleRowHeight);
  const doubleRowHeight=useSelector((state) => state.rowHeight);
  const singleRowImagesPerRow = useSelector((state) => state.singleRowImagesPerRow);
  const doubleRowImagesPerRow=useSelector((state) => state.picsPerCol);
  const colWidth=useSelector((s)=>s.colWidth);
  const isPhotoBooth = useSelector((state) => state.location === "photobooth");
  const visiblePlaques = useMemo(() => isPhotoBooth
    ? plaqueOnPage.plaques.map(addFontSizes)
    : plaqueOnPage.plaques, [isPhotoBooth, plaqueOnPage]);

  const dispatch = useDispatch();

  const rowHeight=(plaqueOnPage.rows===1)?singleRowHeight:doubleRowHeight;
  const imagesPerRow=(plaqueOnPage.rows===1)?singleRowImagesPerRow:doubleRowImagesPerRow;

  const arrangedPlaques = getImagesFromMetadata(visiblePlaques, {width: colWidth, height: rowHeight});

  if (plaqueOnPage.rows===1) {

// try variant='woven'
    return  <ImageList sx={isPhotoBooth ? { margin: '12px 20px', overflow: 'visible' } : {}} cols={Math.max(1, imagesPerRow)} rowHeight={rowHeight} gap={20} variant='masonry'>
  {arrangedPlaques.map((item) => (
    <ImageListItem key={item.id ?? item.img} >
    <div onClick={isPhotoBooth ? undefined : ()=>dispatch({type:"clickHighlight", payload: item})}>
      <PlaqueSelector item={item}/>
      </div>
    </ImageListItem>
    
  ))}
</ImageList>
  }
  return (<>
  <ImageList  cols={imagesPerRow} rowHeight={rowHeight} gap={25} variant='masonry'>
  {arrangedPlaques.map((item) => (
    <ImageListItem key={item.img} >
    <div onClick={isPhotoBooth ? undefined : ()=>dispatch({type:"clickHighlight", payload: item})}>
      <PlaqueSelector item={item}/>
      </div>
    </ImageListItem>
    
  ))}
</ImageList>
</>
);
}

export default SVGPlaqueView;
