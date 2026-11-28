import {
  preprocessSvgPlaques,
  CreatePlaquePages,
  addFontSizes,
  isPlaqueAllowedAtLocation,
} from './plaques';
import { NUM_ROWS } from './plaques';
import FuzzySearch from 'fuzzy-search';

const initialState = {
  allPlaques: [
    {"id": 2024040001, "beneficiary": "Permanent MMB Beneficiary", "beneficiaryTextSize": 30, "sponsor": "Permanent MMB Sponsor", "sponsorTextSize": 20,"dateStringSize":10, "type": "mmb", "requestDate": "04/01/2024", "expiryDate": "Permanent", "searchTerms": [], "mediaFiles": [], "locations": ["DTT"], "showOnTv": true, "jotformSubmissionId": "001"},
    {"id": 2024040002, "beneficiary": "Temporary MMB Beneficiary", "beneficiaryTextSize": 30, "sponsor": "Temporary MMB Sponsor", "sponsorTextSize": 20,"dateStringSize":10, "type": "mmb", "requestDate": "04/01/2024", "expiryDate": "01/01/9999", "searchTerms": [], "mediaFiles": [], "locations": ["DTT"], "showOnTv": true, "jotformSubmissionId": "002"},
    {"id": 2024040003, "beneficiary": "Dharma Assembly MMB Beneficiary", "beneficiaryTextSize": 30, "sponsor": "Dharma Assembly MMB Sponsor", "sponsorTextSize": 20,"dateStringSize":10, "type": "mmb", "requestDate": "04/01/2024", "expiryDate": "01/01/9999", "eventName": "Dharma Assembly Name", "searchTerms": [], "mediaFiles": [], "locations": ["DTT"], "showOnTv": true, "jotformSubmissionId": "003"},
  ],
  totalPages: 0,
  plaquesOnFile: [],
  searchIndex: new FuzzySearch(),
  searchTerm: null,
  searchResults: [],
  highlightPlaque: null,
  picsPerCol: 1,
  singleRowHeight: 1,
  doubleRowHeight: 1,
  singleRowImagesPerRow: 1,
  highlightPlaqueHeight: 1,
  highlightPlaqueWidth: 1,
  searchResultPage: 0,
  currentPage: 0,
  initDone: false,
  showSearchBar: false,
  location: "DTT",
  plaqueTypes: ["mmb", "wmmb", "ayw"],
  lastRefreshDate: new Date(),
  colWidth: 1,
  carouselAutoplay: true,
  showBlackScreen: false,
  dimDisplay: false,
  mmbColor: "old",
  emptySearchResults: false,
  versionHash: null,
  useConfigOrder: false,
};

export default function appReducer(state = initialState, action) {
  switch (action.type) {
    case 'turnOffDimDisplay': {
      return { ...state, dimDisplay: false };
    }
    case 'turnOnDimDisplay': {
      return { ...state, dimDisplay: true };
    }
    case 'turnOffDisplay': {
      return { ...state, showBlackScreen: true };
    }
    case 'turnOnDisplay': {
      return { ...state, showBlackScreen: false };
    }
    case 'setCurrentPage': {
      let lastRefreshDate = state.lastRefreshDate;
      const currentDate = new Date();
      const elapsedSeconds = (currentDate.getTime() - lastRefreshDate.getTime()) / 1000;

      // JMT runs continuously and refreshes plaque data in place. Reloading its
      // route can leave the TV on a blank page instead of the plaque carousel.
      // Other displays refresh every 7 days between 1:00 AM and 4:00 AM.
      const REFRESH_INTERVAL_S = 7 * 24 * 60 * 60;

      if (
        state.location !== 'JMT' &&
        elapsedSeconds >= REFRESH_INTERVAL_S &&
        currentDate.getHours() > 0 &&
        currentDate.getHours() < 4
      ) {
        window.location.reload();
        lastRefreshDate = currentDate;
      }

      console.log(`setting current page state to ${action.payload}`);
      return {
        ...state,
        lastRefreshDate: lastRefreshDate,
        currentPage: action.payload,
      };
    }
    case 'search': {
      const searchTerm = state.searchTerm;

      if (!searchTerm) {
        return state;
      }

      console.time("fuzzy search");
      const results = state.searchIndex
        .search(searchTerm)
        .filter((p) => isPlaqueAllowedAtLocation(p, state.location));
      console.timeEnd("fuzzy search");

      const emptyResults = results.length == 0;
      return {
        ...state,
        searchResults: results,
        emptySearchResults: emptyResults,
      };
    }
    case 'updateSearchTerm': {
      const term = action.payload;

      if (state.searchTerm == term || term == null) {
        return state;
      }

      let results = state.searchResults;
      let emptyResults = state.emptySearchResults;
      if (term == "") {
        results = [];
        emptyResults = false;
      }

      return {
        ...state,
        searchTerm: term,
        searchResults: results,
        emptySearchResults: emptyResults,
      };
    }
    case 'showSearchResult': {
      const searchResults = state.searchResults.filter((p) =>
        isPlaqueAllowedAtLocation(p, state.location)
      );
      const orderDict = { mmb: 1, rebirth: 2, ayw: 3, wmmb: 1, wrebirth: 2 };
      const wPlaques = searchResults
        .filter((x) => ["wmmb", "wrebirth"].includes(x.type))
        .map(addFontSizes)
        .sort((x, y) => orderDict[x.type] - orderDict[y.type]);
      const smallPlaques = searchResults
        .filter((x) => ["mmb", "rebirth", "ayw"].includes(x.type))
        .map(addFontSizes)
        .sort((x, y) => orderDict[x.type] - orderDict[y.type]);

      console.log(
        `converting ${wPlaques.length} W plaques and ${smallPlaques.length} small plaques from search results to carousel pages`
      );

      let smallPlaquesPages = [];
      const mmbPlaques = smallPlaques.filter((p) => p.type === "mmb");
      if (mmbPlaques) {
        smallPlaquesPages = smallPlaquesPages.concat(
          CreatePlaquePages(mmbPlaques, state.picsPerCol, 2, 'mmb', smallPlaquesPages.length)
        );
      }

      const rebirthPlaques = smallPlaques.filter((p) => p.type === "rebirth");
      if (rebirthPlaques) {
        smallPlaquesPages = smallPlaquesPages.concat(
          CreatePlaquePages(rebirthPlaques, state.picsPerCol, 2, 'rebirth', smallPlaquesPages.length)
        );
      }

      const aywPlaques = smallPlaques.filter((p) => p.type === "ayw");
      if (aywPlaques) {
        smallPlaquesPages = smallPlaquesPages.concat(
          CreatePlaquePages(aywPlaques, state.picsPerCol, 2, 'ayw', smallPlaquesPages.length)
        );
      }

      let wPlaquePages = [];
      const wMmbPlaques = wPlaques.filter((p) => p.type === "wmmb");
      if (wMmbPlaques) {
        wPlaquePages = wPlaquePages.concat(
          CreatePlaquePages(wMmbPlaques, state.singleRowImagesPerRow, 1, 'wmmb', wPlaquePages.length)
        );
      }

      const wRebirthPlaques = wPlaques.filter((p) => p.type === "wrebirth");
      if (wRebirthPlaques) {
        wPlaquePages = wPlaquePages.concat(
          CreatePlaquePages(wRebirthPlaques, state.singleRowImagesPerRow, 1, 'wrebirth', wPlaquePages.length)
        );
      }

      const pages = smallPlaquesPages.concat(wPlaquePages);

      console.log(
        `search results have ${smallPlaquesPages.length} pages of small plaques, ${wPlaquePages.length} W Plaque pages. First and last pages are`,
        pages[0],
        pages[pages.length - 1]
      );

      return {
        ...state,
        allPlaques: pages,
        totalPages: pages.length,
        currentPage: 0,
        highlightPlaque: null,
        showSearchBar: false,
      };
    }
    case 'clearSearchResult': {
      const allPlaques = preprocessSvgPlaques(
        state.singleRowImagesPerRow,
        state.picsPerCol,
        state.location,
        state.plaqueTypes,
        state.plaquesOnFile,
        state.useConfigOrder
      );

      console.log(
        `cleared search results. all plaques have ${allPlaques.length} pages. First and last pages are`,
        allPlaques[0],
        allPlaques[allPlaques.length - 1]
      );

      return {
        ...state,
        searchResults: [],
        emptySearchResults: false,
        allPlaques: allPlaques,
        totalPages: allPlaques.length,
        currentPage: 0,
        highlightPlaque: null,
      };
    }
    case 'remoteLoadAllPlaques': {
      if (action.payload == null || (action.payload.length == 0 && !action.versionHash)) {
        return state;
      }

      // In v2 mode, compare versionHash so in-place edits/hides always reflect.
      if (action.versionHash) {
        if (state.versionHash === action.versionHash) {
          return state;
        }
      } else if (state.plaquesOnFile.length == action.payload.length) {
        return state;
      }

      const validPlaques = action.payload.filter(
        (x) => x.expiryDate == "Permanent" || new Date() - new Date(x.expiryDate) < 0
      );

      console.log(
        `${validPlaques.length} plaques are within expiration. Last five are`,
        validPlaques.slice(validPlaques.length - 5)
      );

      const useConfigOrder = action.useConfigOrder ?? state.useConfigOrder;
      const allPlaques = preprocessSvgPlaques(
        state.singleRowImagesPerRow,
        state.picsPerCol,
        state.location,
        state.plaqueTypes,
        action.payload,
        useConfigOrder
      );

      console.time("fuzzySearch indexing");
      const fuzzySearch = new FuzzySearch(validPlaques, ['beneficiary', 'sponsor'], {
        caseSensitive: false,
        sort: true,
      });
      console.timeEnd("fuzzySearch indexing");

      return {
        ...state,
        plaquesOnFile: action.payload,
        allPlaques: allPlaques,
        totalPages: allPlaques.length,
        searchIndex: fuzzySearch,
        versionHash: action.versionHash || state.versionHash,
        useConfigOrder,
      };
    }
    case 'closeHighlightPopup': {
      if (state.highlightPlaque == null) {
        return state;
      }
      return {
        ...state,
        highlightPlaque: null,
      };
    }
    case 'clickHighlight': {
      if (state.highlightPlaque && state.highlightPlaque.id === action.payload.id) {
        return state;
      }
      return {
        ...state,
        highlightPlaque: action.payload,
      };
    }
    case 'setShowSearchBar': {
      if (state.showSearchBar === action.payload) {
        return state;
      }
      return {
        ...state,
        showSearchBar: action.payload,
      };
    }
    case 'setSingleRowHeight': {
      return { ...state, singleRowHeight: action.payload };
    }
    case 'setDoubleRowHeight': {
      return { ...state, doubleRowHeight: action.payload };
    }
    case 'setPicsPerCol': {
      if (state.initDone) {
        return state;
      }
      return { ...state, picsPerCol: action.payload };
    }
    case 'resize': {
      if (state.initDone) {
        return state;
      }
      return {
        ...state,
        singleRowHeight: action.payload.singleRowHeight,
        singleRowImagesPerRow: action.payload.singleRowImagesPerRow,
        doubleRowHeight: action.payload.doubleRowHeight,
        picsPerCol: action.payload.picsPerCol,
        highlightPlaqueHeight: action.payload.highlightPlaqueHeight,
      };
    }
    case 'setHighlightPlaqueHeight': {
      if (state.initDone) {
        return state;
      }
      const highlightPlaqueHeight = action.payload;
      if (highlightPlaqueHeight === state.highlightPlaqueHeight) {
        return state;
      }
      return { ...state, highlightPlaqueHeight };
    }
    case 'setHighlightPlaqueWidth': {
      const highlightPlaqueWidth = action.payload;
      if (highlightPlaqueWidth === state.highlightPlaqueWidth) {
        return state;
      }
      return { ...state, highlightPlaqueWidth };
    }
    case 'setPlaqueTypes': {
      if (action.payload === state.plaqueTypes) {
        return state;
      }
      const allPlaques = preprocessSvgPlaques(
        state.singleRowImagesPerRow,
        state.picsPerCol,
        state.location,
        action.payload,
        state.plaquesOnFile,
        state.useConfigOrder
      );
      return {
        ...state,
        plaqueTypes: action.payload,
        allPlaques: allPlaques,
        totalPages: allPlaques.length,
        currentPage: 0,
      };
    }
    case 'setCarouselAutoplay': {
      if (action.payload === state.carouselAutoplay) {
        return state;
      }
      return { ...state, carouselAutoplay: action.payload };
    }
    case 'setColWidth': {
      if (state.initDone) {
        return state;
      }
      const newColWidth = action.payload;
      if (newColWidth === state.colWidth) {
        return state;
      }
      const allPlaques = preprocessSvgPlaques(
        state.singleRowImagesPerRow,
        state.picsPerCol,
        state.location,
        state.plaqueTypes,
        state.plaquesOnFile,
        state.useConfigOrder
      );
      return {
        ...state,
        colWidth: newColWidth,
        allPlaques: allPlaques,
        totalPages: allPlaques.length,
      };
    }
    case 'setTV': {
      if (
        action.payload.location === state.location &&
        action.payload.plaqueTypes === state.plaqueTypes
      ) {
        return state;
      }
      const location = action.payload.location;
      const plaqueTypes = action.payload.plaqueTypes;
      const mmbColor = action.payload.mmbColor ?? state.mmbColor;
      const allPlaques = preprocessSvgPlaques(
        state.singleRowImagesPerRow,
        state.picsPerCol,
        location,
        plaqueTypes,
        state.plaquesOnFile,
        state.useConfigOrder
      );
      return {
        ...state,
        location,
        plaqueTypes,
        mmbColor,
        allPlaques,
        totalPages: allPlaques.length,
        currentPage: 0,
      };
    }
    case 'setLocation': {
      if (action.payload === state.location) {
        return state;
      }
      const location = action.payload;
      const allPlaques = preprocessSvgPlaques(
        state.singleRowImagesPerRow,
        state.picsPerCol,
        location,
        state.plaqueTypes,
        state.plaquesOnFile,
        state.useConfigOrder
      );
      return {
        ...state,
        location,
        allPlaques,
        totalPages: allPlaques.length,
        currentPage: 0,
      };
    }
    default: {
      return state;
    }
  }
}
