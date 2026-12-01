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

function LegacyTvRedirect({ children }) {
  const params = new URLSearchParams(window.location.search);
  const tv = params.get('tv');
  const isV2 = params.get('v2') === '1';

  // Keep v2 TV feed URLs (e.g. /?tv=dtttv1&v2=1) on <App /> rather than redirecting.
  if (isV2) {
    return children;
  }

  const path = legacyTvPathMap[tv];

  if (path && window.location.pathname !== `/${path}`) {
    return <Navigate to={`/${path}${window.location.search}`} replace />;
  }

  return children;
}

function RootRoute() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  const tv = params.get('tv');
  const isV2 = params.get('v2') === '1';

  // Preserve v2 portal routes (?mode=request, ?mode=event, ?mode=my-plaques, ?mode=account, ?mode=admin)
  if (mode) {
    return <V2Router />;
  }

  // Preserve v2 TV feed (?v2=1&tv=...)
  if (isV2) {
    return <App />;
  }

  // Redirect legacy ?tv=... URLs to flex TV routes, or fall back to <App /> for unmapped values (e.g. wplaque)
  if (tv) {
    return (
      <LegacyTvRedirect>
        <App />
      </LegacyTvRedirect>
    );
  }

  return (
    <ThemeProvider theme={searchTheme}>
      <SearchPage />
    </ThemeProvider>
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
  {
    path: '/search',
    element: (
      <ThemeProvider theme={searchTheme}>
        <SearchPage />
      </ThemeProvider>
    ),
  },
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
    element: <RootRoute />,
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
