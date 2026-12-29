/** An open app picks up a block ending without anyone touching it. */
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { DataProvider } from '../../data/DataProvider';
import { createTestDataLayer } from '../../data/testing/createTestDataLayer';
import { FocusScoreSyncProvider } from '../FocusScoreSync';
import type { FocusScoreRefresher } from '../focusScoreRefresher';

it('recomputes today on each quarter hour, and stops when unmounted', async () => {
  const { data, dispose } = await createTestDataLayer();
  jest.useFakeTimers({ now: Date.parse('2026-06-15T07:50:00Z') });
  const request = jest.fn();
  const refresher = {
    request,
    subscribe: () => () => undefined,
    getState: () => ({ changeCount: 0, lastError: null }),
  } as unknown as FocusScoreRefresher;

  let tree!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <DataProvider dataLayer={data}>
        <FocusScoreSyncProvider refresher={refresher}>
          {null}
        </FocusScoreSyncProvider>
      </DataProvider>,
    );
  });
  request.mockClear();

  jest.advanceTimersByTime(9 * 60_000);
  expect(request).not.toHaveBeenCalled();
  jest.advanceTimersByTime(60_000);
  expect(request.mock.calls).toEqual([['input']]);
  jest.advanceTimersByTime(15 * 60_000);
  expect(request).toHaveBeenCalledTimes(2);

  await ReactTestRenderer.act(async () => tree.unmount());
  jest.advanceTimersByTime(60 * 60_000);
  expect(request).toHaveBeenCalledTimes(2);
  jest.useRealTimers();
  await dispose();
});
