import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createStore } from '@reduxjs/toolkit';
import { preprocessSvgPlaques } from './plaques';
import PlaqueCarousel from './Carousel';
import SVGPlaqueView from './SVGPlaqueView';

jest.mock('./SVGPlaqueCard', () => ({
  plaqueMeasurements: {},
  CARD_MARGIN: 0,
  PlaqueSelector: ({ item }) => <span>{item.beneficiary}</span>
}));
jest.mock('react-router-dom', () => ({ useNavigate: () => jest.fn() }));

const plaque = (id, overrides = {}) => ({
  id, beneficiary: `Plaque ${id}`, sponsor: '', type: 'mmb',
  requestDate: '01/01/2026', expiryDate: 'Permanent',
  eventName: '', searchTerms: [], locations: [], showOnTv: false,
  ...overrides
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 9, 1));
});
afterEach(() => jest.useRealTimers());

test('includes all events and locations in mixed newest-first rows while excluding expired or undated plaques', () => {
  const pages = preprocessSvgPlaques(2, 5, 'photobooth', [], [
    plaque(1),
    plaque(2, { type: 'rebirth', eventName: 'ELR 2026', requestDate: '02/01/2026' }),
    plaque(3, { eventName: 'Another assembly', requestDate: '03/01/2026' }),
    plaque(4, { expiryDate: '01/01/2000' }),
    plaque(5, { requestDate: '' }),
    plaque(6, { expiryDate: '' })
  ]);
  expect(pages.map(p => p.ids)).toEqual([[3, 2], [1]]);
  expect(pages.every(p => p.rows === 1)).toBe(true);
  expect(pages[0].plaques.map(p => p.type)).toEqual(['mmb', 'rebirth']);
  expect(pages[1].plaques).toHaveLength(1);
});

test('has no 50-page limit and retains the final partial page without eager font calculation', () => {
  const pages = preprocessSvgPlaques(4, 4, 'photobooth', [],
    Array.from({ length: 205 }, (_, i) => plaque(i)));
  expect(pages).toHaveLength(52);
  expect(pages.flatMap(p => p.ids)).toHaveLength(205);
  expect(pages[51].ids).toEqual([204]);
  expect(pages[0].plaques[0].dateString).toBeUndefined();
});

function makeStore(location = 'photobooth', currentPage = 0) {
  const pages = preprocessSvgPlaques(2, 2, 'photobooth', [],
    Array.from({ length: 105 }, (_, i) => plaque(i)));
  const state = {
    location, currentPage, allPlaques: pages, totalPages: pages.length,
    singleRowHeight: 100, rowHeight: 50, singleRowImagesPerRow: 2,
    picsPerCol: 2, colWidth: 40, carouselAutoplay: true,
    highlightPlaque: null, showSearchBar: false
  };
  return createStore((s = state, action) => action.type === 'setCurrentPage'
    ? { ...s, currentPage: action.payload } : s);
}

test('mounts just the visible row; only arrows change pages, wrapping at both ends', () => {
  const store = makeStore();
  const spy = jest.spyOn(store, 'dispatch');
  render(<Provider store={store}><PlaqueCarousel /></Provider>);
  expect(screen.getAllByText(/^Plaque /)).toHaveLength(2);
  expect(screen.queryByText('Plaque 2')).toBeNull();
  fireEvent.click(screen.getByText('Plaque 0'));
  expect(spy).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(120000));
  fireEvent.keyDown(screen.getByText('Plaque 0'), { key: 'ArrowRight' });
  expect(store.getState().currentPage).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(store.getState().currentPage).toBe(1);
  expect(screen.queryByText('Plaque 0')).toBeNull();
  expect(screen.getByText('Plaque 2')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
  fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
  expect(store.getState().currentPage).toBe(52);
  expect(screen.getAllByText(/^Plaque /)).toHaveLength(1);
  expect(screen.getByText('Plaque 104')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(store.getState().currentPage).toBe(0);
});

test('clamps stale page indexes after data shrinks and keeps regular TV plaque clicks', () => {
  const store = makeStore('photobooth', 100);
  const { unmount } = render(<Provider store={store}><PlaqueCarousel /></Provider>);
  expect(screen.getByText('Plaque 104')).toBeTruthy();
  unmount();
  const tvStore = makeStore('WMT');
  const spy = jest.spyOn(tvStore, 'dispatch');
  render(<Provider store={tvStore}><SVGPlaqueView page={0} /></Provider>);
  fireEvent.click(screen.getByText('Plaque 0'));
  expect(spy).toHaveBeenCalledWith(expect.objectContaining({ type: 'clickHighlight' }));
});
