import React from "react";
import { act, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { createStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";

import reducer from "./reducer";
import { JMT_MMB_TV } from "./JMT-TV";

jest.mock("./Carousel", () => {
  return function MockPlaqueCarousel() {
    return (
      <div data-testid="plaque-carousel">
        PLAQUES ARE VISIBLE
      </div>
    );
  };
});

jest.mock("./SearchBox", () => {
  return function MockSearchBar() {
    return null;
  };
});

jest.mock("./HighlightPlaque", () => {
  return function MockHighlightPlaque() {
    return null;
  };
});

jest.mock("axios", () => ({ get: jest.fn() }));

describe("JMT late-night visibility", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    axios.get.mockResolvedValue({
      status: 200,
      data: [{
        id: 1, type: "mmb", beneficiary: "A", sponsor: "B",
        requestDate: "09/01/2026", expiryDate: "Permanent",
        locations: ["JMT"], showOnTv: true, searchTerms: [],
        eventName: "ELR 2026",
      }],
    });

    // September 23, 2026 at 1:00 AM local time.
    // JavaScript months are zero-based, so 8 means September.
    jest.setSystemTime(new Date(2026, 8, 23, 1, 0, 0));
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test("shows plaques without dimming or black screen at 1:00 AM", async () => {
    const store = createStore(reducer);

    render(
      <Provider store={store}>
        <MemoryRouter>
          <JMT_MMB_TV />
        </MemoryRouter>
      </Provider>
    );

    // Allow component effects and the one-second initialization delay to run.
    await act(async () => {
      jest.advanceTimersByTime(1100);
      await Promise.resolve();
      await Promise.resolve();
    });

    const state = store.getState();
    expect(state.totalPages).toBeGreaterThan(0);

    // Verify the Redux display state is fully visible.
    expect(state.showBlackScreen).toBe(false);
    expect(state.dimDisplay).toBe(false);

    // Verify the plaque carousel is actually rendered.
    expect(screen.getByTestId("plaque-carousel")).toBeInTheDocument();
    expect(screen.getByText("PLAQUES ARE VISIBLE")).toBeInTheDocument();

    // Plaque edits must appear even when the JSON file has the same number of rows.
    act(() => {
      store.dispatch({
        type: "remoteLoadAllPlaques",
        payload: [{ ...state.plaquesOnFile[0], beneficiary: "Updated" }],
      });
    });
    expect(store.getState().plaquesOnFile[0].beneficiary).toBe("Updated");

    // Advancing the carousel after seven days must not reload the JMT route.
    const lastRefreshDate = state.lastRefreshDate;
    jest.setSystemTime(new Date(2026, 9, 2, 1, 0, 0));
    act(() => {
      store.dispatch({ type: "setCurrentPage", payload: 1 });
    });
    expect(store.getState().lastRefreshDate).toBe(lastRefreshDate);
    expect(screen.getByTestId("plaque-carousel")).toBeInTheDocument();
  });
});
