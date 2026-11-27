import React from 'react';
import App from '../App';
import RequestPortal from './RequestPortal';
import AdminConsole from './AdminConsole';

/**
 * Safe router that keeps existing TV display (?tv=...) untouched
 * while exposing isolated v2 routes via ?mode=request, ?mode=event, or ?mode=admin.
 */
export default function V2Router() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');

  if (mode === 'request') {
    return <RequestPortal mode="request" />;
  }
  if (mode === 'event') {
    return <RequestPortal mode="event" />;
  }
  if (mode === 'admin') {
    return <AdminConsole />;
  }
  return <App />;
}
