import React from 'react';
import App from '../App';
import RequestPortal from './RequestPortal';
import AdminConsole from './AdminConsole';

/**
 * Safe router that keeps existing TV display (?tv=...) untouched
 * while exposing isolated v2 routes via ?mode=request or ?mode=admin.
 */
export default function V2Router() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');

  if (mode === 'request') {
    return <RequestPortal />;
  }
  if (mode === 'admin') {
    return <AdminConsole />;
  }
  return <App />;
}
