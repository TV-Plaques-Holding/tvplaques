import React, { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { PlaqueSelector } from './SVGPlaqueCard';
import { addFontSizes } from './plaques';

// need to set to 3 to avoid a scroll bar on 4k resolution.
export const MARGIN_PIXELS = 1;

function getImagesFromMetadata(metadata, dim) {
  let images = [];
  for (let i = 0; i < metadata.length; i++) {
    let m = {
      ...metadata[i],
      targetWidth: dim.width,
      targetHeight: dim.height,
    };
    images.push(m);
  }
  return images;
}

function SVGPlaqueView(props) {
  const plaqueOnPage = useSelector((state) => state.allPlaques[props.page]);
  const singleRowHeight = useSelector((state) => state.singleRowHeight);
  const doubleRowHeight = useSelector((state) => state.rowHeight);
  const singleRowImagesPerRow = useSelector((state) => state.singleRowImagesPerRow);
  const doubleRowImagesPerRow = useSelector((state) => state.picsPerCol);
  const colWidth = useSelector((s) => s.colWidth);
  const isPhotoBooth = useSelector(
    (state) => state.location?.toLowerCase() === 'photobooth'
  );
  const visiblePlaques = useMemo(
    () =>
      isPhotoBooth
        ? plaqueOnPage.plaques.map(addFontSizes)
        : plaqueOnPage.plaques,
    [isPhotoBooth, plaqueOnPage]
  );

  const dispatch = useDispatch();

  const rowHeight = plaqueOnPage.rows === 1 ? singleRowHeight : doubleRowHeight;
  const imagesPerRow = Math.max(
    1,
    plaqueOnPage.rows === 1 ? singleRowImagesPerRow : doubleRowImagesPerRow
  );

  const arrangedPlaques = getImagesFromMetadata(visiblePlaques, {
    width: colWidth,
    height: rowHeight,
  });

  if (plaqueOnPage.rows === 1) {
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${imagesPerRow}, max-content)`,
          gap: '20px',
          justifyContent: isPhotoBooth ? 'flex-start' : 'space-evenly',
          alignItems: 'start',
          margin: isPhotoBooth ? '12px 20px' : '12px 0',
          backgroundColor: 'black',
        }}
      >
        {arrangedPlaques.map((item, idx) => (
          <div
            key={item.id ?? item.img ?? idx}
            onClick={
              isPhotoBooth
                ? undefined
                : () => dispatch({ type: 'clickHighlight', payload: item })
            }
          >
            <PlaqueSelector item={item} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${imagesPerRow}, max-content)`,
        rowGap: '20px',
        columnGap: '25px',
        justifyContent: 'space-evenly',
        alignContent: 'start',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        padding: '12px 0',
        boxSizing: 'border-box',
        backgroundColor: 'black',
      }}
    >
      {arrangedPlaques.map((item, idx) => (
        <div
          key={item.id ?? item.img ?? idx}
          onClick={
            isPhotoBooth
              ? undefined
              : () => dispatch({ type: 'clickHighlight', payload: item })
          }
        >
          <PlaqueSelector item={item} />
        </div>
      ))}
    </div>
  );
}

export default SVGPlaqueView;
