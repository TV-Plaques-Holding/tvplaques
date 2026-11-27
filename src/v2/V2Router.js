import React from 'react';
import App from '../App';
import RequestPortal from './RequestPortal';
import AdminConsole from './AdminConsole';
import MyPlaques from './MyPlaques';

/**
 * Safe router that keeps existing TV display (?tv=...) untouched
 * while exposing isolated v2 routes via ?mode=request, ?mode=event, ?mode=my-plaques, or ?mode=admin.
 * Defaults to the User Plaque Portal (MyPlaques) when no query arguments are provided.
 */
export default function V2Router() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');

  if (!mode && Array.from(params.keys()).length === 0) {
    return <MyPlaques />;
  }
  if (mode === 'request') {
    return <RequestPortal mode="request" />;
  }
  if (mode === 'event') {
    return <RequestPortal mode="event" />;
  }
  if (mode === 'my-plaques' || mode === 'account') {
    return <MyPlaques />;
  }
  if (mode === 'admin') {
    return <AdminConsole />;
  }
  return <App />;
}
