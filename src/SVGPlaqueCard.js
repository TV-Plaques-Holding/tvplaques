import mmb from './resources/mmb-border.svg';
import rebirth from './resources/rebirth-border.svg';
import wish from './resources/RuYiPlaque_7_24.svg';
import wmmb from './resources/W_mmb.svg';
import wrebirth from './resources/W_rebirth.svg';
import './WPlaque.css';
import { useSelector } from 'react-redux';

import { TextOverlay } from './SVGOverlay';

export const CARD_HEIGHT = 612;
export const CARD_WIDTH = 204;
export const CARD_MARGIN = 0;
const OLD_MMB_COLOR = '#ee203b';
const NEW_MMB_COLOR = '#ee203b';

// the text boxes width of each type of plaques
export const plaqueMeasurements = {
  mmb: {
    beneficiary: {
      width: 250,
      height: 64,
      defaultFontSize: 30,
    },
    sponsor: {
      width: 180,
      height: 35,
      defaultFontSize: 20,
    },
    dateString: {
      width: 106,
      height: 18,
      defaultFontSize: 10,
    },
  },
  rebirth: {
    beneficiary: {
      width: 265,
      height: 60,
      defaultFontSize: 30,
    },
    sponsor: {
      width: 180,
      height: 35,
      defaultFontSize: 20,
    },
    dateString: {
      width: 105,
      height: 20,
      defaultFontSize: 10,
    },
  },
  ayw: {
    beneficiary: {
      width: 239,
      height: 64,
      defaultFontSize: 30,
    },
    sponsor: {
      width: 180,
      height: 35,
      defaultFontSize: 20,
    },
    dateString: {
      width: 105,
      height: 20,
      defaultFontSize: 10,
    },
  },
  wmmb: {
    beneficiary: {
      width: 260,
      height: 101,
      defaultFontSize: 45,
    },
    sponsor: {
      width: 208,
      height: 51,
      defaultFontSize: 30,
    },
    dateString: {
      width: 114,
      height: 14,
      defaultFontSize: 14,
    },
  },
  wrebirth: {
    beneficiary: {
      width: 232,
      height: 93,
      defaultFontSize: 45,
    },
    sponsor: {
      width: 209,
      height: 59,
      defaultFontSize: 30,
    },
    dateString: {
      width: 138,
      height: 17,
      defaultFontSize: 15,
    },
  },
};

// Outer wrapper reserves the exact scaled layout dimensions so grids and modals
// measure the visual card size rather than the unscaled 204x612 box.
const CARD_WRAPPER_STYLE = (props) => {
  const scale = (props.item.targetHeight || CARD_HEIGHT) / CARD_HEIGHT;
  return {
    position: 'relative',
    width: `${CARD_WIDTH * scale}px`,
    height: `${CARD_HEIGHT * scale}px`,
    flexShrink: 0,
  };
};

// CARD_STYLE scales the plaque (svg file, shadow, overlay text) to the display size
// and provides a clean relative positioning context for TextOverlay spans.
const CARD_STYLE = (props) => ({
  position: 'relative',
  width: `${CARD_WIDTH}px`,
  height: `${CARD_HEIGHT}px`,
  transform: `scale(${(props.item.targetHeight || CARD_HEIGHT) / CARD_HEIGHT})`,
  transformOrigin: 'top left',
});

const SVG_STYLE = (color, shadowColor = color) => ({
  background: color,
  width: CARD_WIDTH,
  height: CARD_HEIGHT,
  boxShadow: `0 2px 17px 0px ${shadowColor}`,
});

export function MmbPlaque(props) {
  const mmbColor = props.mmbColor === 'new' ? NEW_MMB_COLOR : OLD_MMB_COLOR;
  let svgDivStyle = SVG_STYLE(mmbColor);
  let svgStyle = {
    height: '619px',
    width: '203px',
  };

  if (props.isHighlight) {
    svgDivStyle.boxShadow = '';
  }

  return (
    <div style={CARD_WRAPPER_STYLE(props)}>
      <div style={CARD_STYLE(props)}>
        <div
          style={svgDivStyle}
          plaqueId={props.item.id}
          jotformSubmissionId={props.item.jotformSubmissionId ?? null}
          beneficiary={props.item.beneficiary ?? ''}
          sponsor={props.item.sponsor ?? ''}
          type={props.item.type ?? ''}
          eventName={props.item.eventName ?? ''}
        >
          <img src={mmb} alt="svg" style={svgStyle} />
        </div>
        <TextOverlay
          text={props.item.beneficiary}
          position={{ x: 105, y: 375 }}
          vertical={true}
          maxHeight={64}
          maxExtent={250}
          fontSize={props.item.beneficiaryTextSize}
          variant="h1"
        />
        <TextOverlay
          text={props.item.sponsor}
          position={{ x: 56, y: 420 }}
          vertical={true}
          maxExtent={180}
          maxHeight={35}
          fontSize={props.item.sponsorTextSize}
          variant="h2"
        />
        <TextOverlay
          text={props.item.dateString}
          position={{ x: 102, y: 576 }}
          fontSize={props.item.dateStringSize}
          variant="h6"
        />
      </div>
    </div>
  );
}

MmbPlaque.defaultProps = {
  beneficiary: '',
  sponsor: '',
  dateString: '',
  type: 'mmb',
};

export function RebirthPlaque(props) {
  let svgDivStyle = SVG_STYLE('#d2b000');
  let svgStyle = {
    height: '611px',
    width: '203px',
  };

  if (props.isHighlight) {
    svgDivStyle.boxShadow = '';
  }

  return (
    <div style={CARD_WRAPPER_STYLE(props)}>
      <div style={CARD_STYLE(props)}>
        <div
          style={svgDivStyle}
          plaqueId={props.item.id}
          jotformSubmissionId={props.item.jotformSubmissionId ?? null}
          beneficiary={props.item.beneficiary ?? ''}
          sponsor={props.item.sponsor ?? ''}
          type={props.item.type ?? ''}
          eventName={props.item.eventName ?? ''}
        >
          <img src={rebirth} alt="svg" style={svgStyle} />
        </div>
        <TextOverlay
          text={props.item.beneficiary}
          position={{ x: 102, y: 365 }}
          vertical={true}
          maxExtent={262}
          maxHeight={64}
          fontSize={props.item.beneficiaryTextSize}
          variant="h1"
        />
        <TextOverlay
          text={props.item.sponsor}
          position={{ x: 55, y: 410 }}
          vertical={true}
          maxExtent={180}
          maxHeight={35}
          fontSize={props.item.sponsorTextSize}
          variant="h2"
        />
        <TextOverlay
          text={props.item.dateString}
          position={{ x: 103, y: 573 }}
          maxExtent={105}
          maxHeight={20}
          fontSize={props.item.dateStringSize}
          variant="h6"
        />
      </div>
    </div>
  );
}

RebirthPlaque.defaultProps = {
  beneficiary: '',
  sponsor: '',
  dateString: '',
  type: 'rebirth',
};

export function WishPlaque(props) {
  let svgDivStyle = SVG_STYLE('#a7fe6f');
  let svgStyle = {
    height: '564px',
    width: '163px',
    translate: '20px 27px',
  };

  if (props.isHighlight) {
    svgDivStyle.boxShadow = '';
    svgStyle.translate = '20.5px 27px';
  }

  return (
    <div style={CARD_WRAPPER_STYLE(props)}>
      <div style={CARD_STYLE(props)}>
        <div
          style={svgDivStyle}
          plaqueId={props.item.id}
          jotformSubmissionId={props.item.jotformSubmissionId ?? null}
          beneficiary={props.item.beneficiary ?? ''}
          sponsor={props.item.sponsor ?? ''}
          type={props.item.type ?? ''}
          eventName={props.item.eventName ?? ''}
        >
          <img src={wish} alt="svg" style={svgStyle} />
        </div>
        <TextOverlay
          text={props.item.beneficiary}
          position={{ x: 105, y: 349 }}
          vertical={true}
          maxExtent={249}
          maxHeight={64}
          fontSize={props.item.beneficiaryTextSize}
          variant="h1"
        />
        <TextOverlay
          text={props.item.sponsor}
          position={{ x: 56, y: 380 }}
          vertical={true}
          maxExtent={180}
          maxHeight={35}
          fontSize={props.item.sponsorTextSize}
          variant="h2"
        />
        <TextOverlay
          text={props.item.dateString}
          position={{ x: 102, y: 573 }}
          maxExtent={110}
          maxHeight={20}
          fontSize={props.item.dateStringSize}
          variant="h6"
        />
      </div>
    </div>
  );
}

WishPlaque.defaultProps = {
  beneficiary: '',
  sponsor: '',
  dateString: '',
  type: 'ayw',
};

export const W_CARD_HEIGHT = 722;
export const W_CARD_WIDTH = 296;
export const W_CARD_MARGIN = 8;

const W_CARD_WRAPPER_STYLE = (props) => {
  const scale = (props.item.targetHeight || W_CARD_HEIGHT) / W_CARD_HEIGHT;
  return {
    position: 'relative',
    width: `${W_CARD_WIDTH * scale}px`,
    height: `${W_CARD_HEIGHT * scale}px`,
    flexShrink: 0,
  };
};

const W_CARD_STYLE = (props) => ({
  position: 'relative',
  width: `${W_CARD_WIDTH}px`,
  height: `${W_CARD_HEIGHT}px`,
  transform: `scale(${(props.item.targetHeight || W_CARD_HEIGHT) / W_CARD_HEIGHT})`,
  transformOrigin: 'top left',
});

const W_SVG_STYLE = (color, shadowColor = color) => ({
  background: color,
  width: W_CARD_WIDTH,
  height: W_CARD_HEIGHT,
  boxShadow: `0 2px 17px 0px ${shadowColor}`,
});

function WMmbPlaque(props) {
  const mmbColor = props.mmbColor === 'new' ? NEW_MMB_COLOR : OLD_MMB_COLOR;
  let svgDivStyle = W_SVG_STYLE(mmbColor);
  let svgStyle = {
    height: '722px',
    width: '296px',
  };

  if (props.isHighlight) {
    svgDivStyle.boxShadow = '';
  }

  return (
    <div style={W_CARD_WRAPPER_STYLE(props)}>
      <div style={W_CARD_STYLE(props)}>
        <div
          style={svgDivStyle}
          plaqueId={props.item.id}
          jotformSubmissionId={props.item.jotformSubmissionId ?? null}
          beneficiary={props.item.beneficiary ?? ''}
          sponsor={props.item.sponsor ?? ''}
          type={props.item.type ?? ''}
          eventName={props.item.eventName ?? ''}
        >
          <img src={wmmb} alt="svg" style={svgStyle} />
        </div>
        <TextOverlay
          text={props.item.beneficiary}
          position={{ x: 155, y: 410 }}
          vertical={true}
          maxExtent={285}
          maxHeight={101}
          fontSize={props.item.beneficiaryTextSize}
          variant="h1"
        />
        <TextOverlay
          text={props.item.sponsor}
          position={{ x: 64, y: 455 }}
          vertical={true}
          maxExtent={208}
          maxHeight={51}
          fontSize={props.item.sponsorTextSize}
          variant="h2"
        />
        <TextOverlay
          text={props.item.dateString}
          position={{ x: 148, y: 659 }}
          maxExtent={114}
          maxHeight={14}
          fontSize={props.item.dateStringSize}
          variant="h6"
        />
      </div>
    </div>
  );
}

function WRebirthPlaque(props) {
  let svgDivStyle = W_SVG_STYLE('#ffcd05');
  let svgStyle = {
    height: '722px',
    width: '296px',
  };

  if (props.isHighlight) {
    svgDivStyle.boxShadow = '';
  }

  return (
    <div style={W_CARD_WRAPPER_STYLE(props)}>
      <div style={W_CARD_STYLE(props)}>
        <div
          style={svgDivStyle}
          plaqueId={props.item.id}
          jotformSubmissionId={props.item.jotformSubmissionId ?? null}
          beneficiary={props.item.beneficiary ?? ''}
          sponsor={props.item.sponsor ?? ''}
          type={props.item.type ?? ''}
          eventName={props.item.eventName ?? ''}
        >
          <img src={wrebirth} alt="svg" style={svgStyle} />
        </div>
        <TextOverlay
          text={props.item.beneficiary}
          position={{ x: 153, y: 426 }}
          vertical={true}
          maxExtent={253}
          maxHeight={97}
          fontSize={props.item.beneficiaryTextSize}
          variant="h1"
        />
        <TextOverlay
          text={props.item.sponsor}
          position={{ x: 59, y: 456 }}
          vertical={true}
          maxExtent={209}
          maxHeight={59}
          fontSize={props.item.sponsorTextSize}
          variant="h2"
        />
        <TextOverlay
          text={props.item.dateString}
          position={{ x: 148, y: 669 }}
          maxExtent={138}
          maxHeight={17}
          fontSize={props.item.dateStringSize}
          variant="h6"
        />
      </div>
    </div>
  );
}

export function PlaqueSelector(props) {
  const type = props.item.type;
  const mmbColor = useSelector((state) => state.mmbColor);
  const plaqueProps = { ...props, mmbColor };

  if (type === 'mmb') {
    return MmbPlaque(plaqueProps);
  } else if (type === 'rebirth') {
    return RebirthPlaque(plaqueProps);
  } else if (type === 'ayw') {
    return WishPlaque(plaqueProps);
  } else if (type === 'wrebirth') {
    return WRebirthPlaque(plaqueProps);
  } else if (type === 'wmmb') {
    return WMmbPlaque(plaqueProps);
  } else {
    console.log('Undefined type: ' + type);
    return `undefined: ${type}`;
  }
}

PlaqueSelector.defaultProps = {
  type: 'unspecified',
  targetHeight: CARD_HEIGHT - 2 * CARD_MARGIN,
};