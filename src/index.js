import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import V2Router from './v2/V2Router';
import reportWebVitals from './reportWebVitals';
import { Provider } from 'react-redux';
import { createStore } from '@reduxjs/toolkit';
import reducer from './reducer';
import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
} from 'react-router-dom';
import SearchPage from './search';
import { searchTheme } from './SVGOverlay';
import { ThemeProvider } from '@mui/material/styles';
import SearchGalleryView from './SearchGalleryView';
import { DTT_Left_TV, DTT_Right_TV } from './DTT-TV';
import { WMT_Rebirth_TV, WMT_MMB_TV } from './WMT-TV';
import { JMT_Rebirth_TV, JMT_MMB_TV } from './JMT-TV';
import { GF_Rebirth_TV, GF_MMB_TV } from './GF-TV';

const store = createStore(reducer);

const legacyTvPathMap = {
  dtttv1: 'dttmmbtv',
  dtttv2: 'dttrebirthtv',
  wmttv1: 'wmtmmbtv',
  wmttv2: 'wmtrebirthtv',
  gftv1: 'gfmmbtv',
  gftv2: 'gfrebirthtv',
  photobooth: 'flex',
  photoBooth: 'flex',
};

const V2_MODES = new Set(['request', 'event', 'my-plaques', 'account', 'admin']);

function LegacyTvRedirect({ children }) {
  const params = new URLSearchParams(window.location.search);
  const tv = params.get('tv');
  const isV2 = params.get('v2') === '1';
  const path = legacyTvPathMap[tv];

  if (path && !isV2 && window.location.pathname !== `/${path}`) {
    return <Navigate to={`/${path}${window.location.search}`} replace />;
  }

  return children;
}

function RootEntry() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  const tv = params.get('tv');
  const isV2 = params.get('v2') === '1';

  if (V2_MODES.has(mode)) {
    return <V2Router />;
  }

  if (isV2 || (tv && !legacyTvPathMap[tv])) {
    return <App />;
  }

  return (
    <LegacyTvRedirect>
      <ThemeProvider theme={searchTheme}>
        <SearchPage />
      </ThemeProvider>
    </LegacyTvRedirect>
  );
}

const router = createBrowserRouter([
  {
    path: '/flex',
    element: (
      <LegacyTvRedirect>
        <App />
      </LegacyTvRedirect>
    ),
  },
  { path: '/v2', element: <V2Router /> },
  { path: '/dttlefttv', element: <DTT_Left_TV /> },
  { path: '/dttmmbtv', element: <DTT_Left_TV /> },
  { path: '/dttrighttv', element: <DTT_Right_TV /> },
  { path: '/dttrebirthtv', element: <DTT_Right_TV /> },
  { path: '/wmtmmbtv', element: <WMT_MMB_TV /> },
  { path: '/wmtrebirthtv', element: <WMT_Rebirth_TV /> },
  { path: '/jmtmmbtv', element: <JMT_MMB_TV /> },
  { path: '/jmtrebirthtv', element: <JMT_Rebirth_TV /> },
  { path: '/gfbacktv', element: <GF_MMB_TV /> },
  { path: '/gfmmbtv', element: <GF_MMB_TV /> },
  { path: '/gfsidetv', element: <GF_Rebirth_TV /> },
  { path: '/gfrebirthtv', element: <GF_Rebirth_TV /> },
  {
    path: '/',
    element: <RootEntry />,
  },
  {
    path: '/search',
    element: (
      <ThemeProvider theme={searchTheme}>
        <SearchPage />
      </ThemeProvider>
    ),
  },
  {
    path: '/search-gallery-view',
    element: <SearchGalleryView />,
  },
]);

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  </React.StrictMode>
);

reportWebVitals();
