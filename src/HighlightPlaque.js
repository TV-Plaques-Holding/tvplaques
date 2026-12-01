import React, { useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import Dialog from '@mui/material/Dialog';
import CloseIcon from '@mui/icons-material/Close';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Modal from 'react-bootstrap/Modal';
import SVGPlaqueCardDetail from './SVGPlaqueCardDetail';
import {
  PlaqueSelector,
  W_CARD_HEIGHT,
  W_CARD_WIDTH,
  CARD_WIDTH,
  CARD_HEIGHT,
} from './SVGPlaqueCard';

function HighlightPlaque() {
  const dispatch = useDispatch();
  const modalRef = useRef(null);
  const highlightPlaqueHeight = useSelector((state) => state.highlightPlaqueHeight);
  const highlightPlaque = useSelector((state) => state.highlightPlaque);

  if (highlightPlaque == null) {
    return null;
  }

  const handleClose = () => dispatch({ type: 'closeHighlightPopup' });

  // Preserve main's full-screen media detail view for rebirth plaques with attached mediaFiles
  if (
    ['rebirth', 'wrebirth', '49days'].includes(highlightPlaque.type) &&
    Array.isArray(highlightPlaque.mediaFiles) &&
    highlightPlaque.mediaFiles.length > 0
  ) {
    const dialogTitle = (
      <DialogTitle sx={{ m: 3, p: 0 }}>
        <IconButton
          color="primary"
          aria-label="close"
          onClick={handleClose}
          sx={{
            position: 'absolute',
            right: 8,
            top: 8,
          }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
    );

    return (
      <Dialog fullScreen open={true} onClose={handleClose}>
        {dialogTitle}
        <SVGPlaqueCardDetail />
      </Dialog>
    );
  }

  let highlightPlaqueWidth = 1;

  switch (highlightPlaque.type) {
    case 'mmb':
    case 'rebirth':
    case 'ayw': {
      highlightPlaqueWidth = (highlightPlaqueHeight / CARD_HEIGHT) * CARD_WIDTH;
      break;
    }
    case 'wrebirth':
    case 'wmmb': {
      highlightPlaqueWidth = (highlightPlaqueHeight / W_CARD_HEIGHT) * W_CARD_WIDTH;
      break;
    }
    default: {
      highlightPlaqueWidth = (highlightPlaqueHeight / CARD_HEIGHT) * CARD_WIDTH;
      break;
    }
  }
  highlightPlaqueWidth = Math.floor(highlightPlaqueWidth * 1.08);

  console.log(
    `highlight plaque container height: ${highlightPlaqueHeight}, width: ${highlightPlaqueWidth}`
  );

  return (
    <Modal
      ref={modalRef}
      show={Boolean(highlightPlaque)}
      onHide={handleClose}
      width={Math.floor(highlightPlaqueWidth)}
      centered
      style={{
        position: 'absolute',
        top: '10%',
        left: '50%',
        transform: 'translate(-50%, -10%)',
        '--bs-modal-width': `${highlightPlaqueWidth}px`,
        width: highlightPlaqueWidth,
      }}
    >
      <Modal.Header closeButton />
      <Modal.Body style={{ height: `${Math.floor(highlightPlaqueHeight * 1.02)}px` }}>
        <PlaqueSelector
          item={{ ...highlightPlaque, targetHeight: highlightPlaqueHeight }}
          isHighlight={true}
        />
      </Modal.Body>
    </Modal>
  );
}

export default HighlightPlaque;
