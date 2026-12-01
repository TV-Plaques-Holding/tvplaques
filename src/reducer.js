import {
  preprocessSvgPlaques,
  CreatePlaquePages,
  addFontSizes,
  isPlaqueAllowedAtLocation,
  NUM_ROWS,
} from './plaques';
import FuzzySearch from 'fuzzy-search';

const initialState = {
  allPlaques: [
    {
      id: 2024040001,
      beneficiary: 'Permanent MMB Beneficiary',
      beneficiaryTextSize: 30,
      sponsor: 'Permanent MMB Sponsor',
      sponsorTextSize: 20,
      dateStringSize: 10,
      type: 'mmb',
      requestDate: '04/01/2024',
      expiryDate: 'Permanent',
      searchTerms: [],
      mediaFiles: [],
      locations: ['DTT'],
      showOnTv: true,
      jotformSubmissionId: '001',
    },
    {
      id: 2024040002,
      beneficiary: 'Temporary MMB Beneficiary',
      beneficiaryTextSize: 30,
      sponsor: 'Temporary MMB Sponsor',
      sponsorTextSize: 20,
      dateStringSize: 10,
      type: 'mmb',
      requestDate: '04/01/2024',
      expiryDate: '01/01/9999',
      searchTerms: [],
      mediaFiles: [],
      locations: ['DTT'],
      showOnTv: true,
      jotformSubmissionId: '002',
    },
    {
      id: 2024040003,
      beneficiary: 'Temporary Rebirth Beneficiary',
      beneficiaryTextSize: 30,
      sponsor: 'Temporary Rebirth Sponsor',
      sponsorTextSize: 20,
      dateStringSize: 10,
      type: 'rebirth',
      requestDate: '04/01/2024',
      expiryDate: '01/01/9999',
      searchTerms: [],
      mediaFiles: [],
      locations: ['DTT'],
      showOnTv: true,
      jotformSubmissionId: '003',
    },
  ],
  totalPages: 0,
  plaquesOnFile: [],
  searchIndex: new FuzzySearch(),
  searchTerm: null,
  searchResults: [],
  highlightPlaque: null,
  picsPerCol: 1,
  rowHeight: 1,
  singleRowHeight: 1,
  singleRowImagesPerRow: 1,
  highlightPlaqueHeight: 1,
  currentPage: null,
  searchResultPage: 0,
  highlightPlaqueWidth: 1,
  isTyping: false,
  initDone: false,
  showSearchBar: false,
  location: 'DTT',
  plaqueTypes: ['mmb', 'wmmb', 'ayw'],
  lastRefreshDate: new Date(),
  colWidth: 1,
  carouselAutoplay: true,
  showBlackScreen: false,
  dimDisplay: false,
  mmbColor: 'old',
  emptySearchResults: false,
  versionHash: null,
  useConfigOrder: false,
};

export default function appReducer(state = initialState, action) {
  switch (action.type) {
    case 'setCurrentPage': {
      if (action.payload == state.currentPage) {
        return state;
      }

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

      console.time('fuzzy search');

      const results = state.searchIndex
        .search(searchTerm)
        .filter((p) => isPlaqueAllowedAtLocation(p, state.location));

      console.timeEnd('fuzzy search');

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
      if (term == '') {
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
        .filter((x) => ['wmmb', 'wrebirth'].includes(x.type))
        .map(addFontSizes)
        .sort((x, y) => orderDict[x.type] - orderDict[y.type]);
      const smallPlaques = searchResults
        .filter((x) => ['mmb', 'rebirth', 'ayw'].includes(x.type))
        .map(addFontSizes)
        .sort((x, y) => orderDict[x.type] - orderDict[y.type]);

      console.log(
        `converting ${wPlaques.length} W plaques and ${smallPlaques.length} small plaques from search results to carousel pages`
      );

      let smallPlaquesPages = [];
      const mmbPlaques = smallPlaques.filter((p) => p.type === 'mmb');
      if (mmbPlaques) {
        smallPlaquesPages = smallPlaquesPages.concat(
          CreatePlaquePages(mmbPlaques, state.picsPerCol, 2, 'mmb', smallPlaquesPages.length)
        );
      }

      const rebirthPlaques = smallPlaques.filter((p) => p.type === 'rebirth');
      if (rebirthPlaques) {
        smallPlaquesPages = smallPlaquesPages.concat(
          CreatePlaquePages(
            rebirthPlaques,
            state.picsPerCol,
            2,
            'rebirth',
            smallPlaquesPages.length
          )
        );
      }

      const aywPlaques = smallPlaques.filter((p) => p.type === 'ayw');
      if (aywPlaques) {
        smallPlaquesPages = smallPlaquesPages.concat(
          CreatePlaquePages(aywPlaques, state.picsPerCol, 2, 'ayw', smallPlaquesPages.length)
        );
      }

      let wPlaquePages = [];

      const wMmbPlaques = wPlaques.filter((p) => p.type === 'wmmb');
      if (wMmbPlaques) {
        wPlaquePages = wPlaquePages.concat(
          CreatePlaquePages(
            wMmbPlaques,
            state.singleRowImagesPerRow,
            1,
            'wmmb',
            wPlaquePages.length
          )
        );
      }

      const wRebirthPlaques = wPlaques.filter((p) => p.type === 'wrebirth');
      if (wRebirthPlaques) {
        wPlaquePages = wPlaquePages.concat(
          CreatePlaquePages(
            wRebirthPlaques,
            state.singleRowImagesPerRow,
            1,
            'wrebirth',
            wPlaquePages.length
          )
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
      // remote load plaques at initialization, and every half an hour after that
      if (action.payload == null || (action.payload.length == 0 && !action.versionHash)) {
        return state;
      }

      // In v2 mode, compare versionHash so in-place edits/hides always reflect.
      if (action.versionHash && state.versionHash === action.versionHash) {
        return state;
      }

      const validPlaques = action.payload.filter(
        (x) =>
          x.expiryDate &&
          (x.expiryDate.toLowerCase() === 'permanent' || new Date() - new Date(x.expiryDate) < 0)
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

      console.time('fuzzySearch indexing');

      const fuzzySearch = new FuzzySearch(validPlaques, ['beneficiary', 'sponsor'], {
        caseSensitive: false,
        sort: true,
      });
      console.timeEnd('fuzzySearch indexing');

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
      return {
        ...state,
        highlightPlaque: null,
      };
    }
    case 'clickHighlight': {
      return {
        ...state,
        highlightPlaque: action.payload,
        showSearchBar: false,
      };
    }
    case 'setWinSize': {
      if (state.initDone) {
        return state;
      }

      if (action.payload.picsPerCol === state.picsPerCol) {
        return state;
      }

      const picsPerCol = action.payload.picsPerCol;
      const allPlaques = preprocessSvgPlaques(
        action.payload.singleRowImagesPerRow,
        picsPerCol,
        state.location,
        state.plaqueTypes,
        state.plaquesOnFile,
        state.useConfigOrder
      );

      return {
        ...state,
        picsPerCol: picsPerCol,
        rowHeight: action.payload.rowHeight,
        singleRowHeight: action.payload.singleRowHeight,
        singleRowImagesPerRow: action.payload.singleRowImagesPerRow,
        allPlaques: allPlaques,
        totalPages: allPlaques.length,
        colWidth: action.payload.colWidth,
        highlightPlaqueHeight: action.payload.highlightPlaqueHeight,
      };
    }
    case 'setHighlightPlaqueHeight': {
      if (state.initDone) {
        return state;
      }

      const highlightPlaqueWidth = action.payload - 5;
      if (highlightPlaqueWidth === state.highlightPlaqueWidth) {
        return state;
      }

      return {
        ...state,
        highlightPlaqueHeight: highlightPlaqueWidth,
      };
    }
    case 'setHighlightPlaqueWidth': {
      const highlightPlaqueWidth = action.payload;
      if (highlightPlaqueWidth === state.highlightPlaqueWidth) {
        return state;
      }

      return {
        ...state,
        highlightPlaqueWidth: highlightPlaqueWidth,
      };
    }
    case 'initDone': {
      return {
        ...state,
        initDone: true,
      };
    }
    case 'setShowSearchBar': {
      if (action.payload === state.showSearchBar) {
        return state;
      }

      if (action.payload == true && state.highlightPlaque != null) {
        return state;
      }

      let newState = {
        ...state,
        showSearchBar: action.payload,
      };

      if (state.searchResultPage != state.currentPage) {
        newState = {
          ...newState,
          searchResultPage: state.currentPage,
        };
      }

      return newState;
    }
    case 'setTV': {
      if (
        action.payload.location === state.location &&
        action.payload.plaqueTypes === state.plaqueTypes &&
        (action.payload.mmbColor ?? state.mmbColor) === state.mmbColor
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
        location: location,
        plaqueTypes: plaqueTypes,
        mmbColor: mmbColor,
        allPlaques: allPlaques,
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
        location: location,
        allPlaques: allPlaques,
        totalPages: allPlaques.length,
        currentPage: 0,
      };
    }
    case 'setPlaqueTypes': {
      if (action.payload === state.plaqueTypes) {
        return state;
      }

      const plaqueTypes = action.payload;
      const allPlaques = preprocessSvgPlaques(
        state.singleRowImagesPerRow,
        state.picsPerCol,
        state.location,
        plaqueTypes,
        state.plaquesOnFile,
        state.useConfigOrder
      );

      return {
        ...state,
        plaqueTypes: plaqueTypes,
        allPlaques: allPlaques,
        totalPages: allPlaques.length,
        currentPage: 0,
      };
    }
    case 'setCarouselAutoplay': {
      if (action.payload === state.carouselAutoplay) {
        return state;
      }

      return {
        ...state,
        carouselAutoplay: action.payload,
      };
    }
    case 'turnOnDisplay': {
      if (state.showBlackScreen === false) {
        return state;
      }

      return {
        ...state,
        showBlackScreen: false,
      };
    }
    case 'turnOffDisplay': {
      if (state.showBlackScreen == true) {
        return state;
      }

      return {
        ...state,
        showBlackScreen: true,
      };
    }
    case 'turnOnDimDisplay': {
      if (state.dimDisplay === true) {
        return state;
      }

      return {
        ...state,
        dimDisplay: true,
      };
    }
    case 'turnOffDimDisplay': {
      if (state.dimDisplay == false) {
        return state;
      }

      return {
        ...state,
        dimDisplay: false,
      };
    }
    default:
      return state;
  }
}
