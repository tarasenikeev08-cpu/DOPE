/**
 * DataProvider — makes the step-2 persistence layer available to the UI.
 *
 * Deliberately contains no styling or copy: `src/data` must not depend on the
 * UI layer, so the loading and error visuals are injected by the caller.
 *
 * Production passes nothing and the provider opens the real database
 * (op-sqlite) via `initializeData()`. Tests pass a `dataLayer` built on the
 * node:sqlite driver, which keeps the singleton — and native code — out of the
 * test run entirely.
 */
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { initializeData, type DataLayer } from './index';

type ProviderState =
  | { status: 'loading' }
  | { status: 'ready'; data: DataLayer }
  | { status: 'error'; error: Error };

const DataContext = createContext<DataLayer | null>(null);

export type DataProviderProps = {
  children: ReactNode;
  /** Test seam: a ready layer to use instead of opening the real database. */
  dataLayer?: DataLayer;
  renderLoading?: () => ReactElement | null;
  renderError?: (error: Error) => ReactElement | null;
};

export function DataProvider({
  children,
  dataLayer,
  renderLoading,
  renderError,
}: DataProviderProps) {
  const [state, setState] = useState<ProviderState>(() =>
    dataLayer ? { status: 'ready', data: dataLayer } : { status: 'loading' },
  );

  useEffect(() => {
    if (dataLayer) {
      setState({ status: 'ready', data: dataLayer });
      return;
    }
    let cancelled = false;
    initializeData()
      .then(data => {
        if (!cancelled) {
          setState({ status: 'ready', data });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({ status: 'error', error: error as Error });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [dataLayer]);

  // Every hook above runs unconditionally; these returns come after.
  if (state.status === 'loading') {
    return renderLoading?.() ?? null;
  }
  if (state.status === 'error') {
    return renderError?.(state.error) ?? null;
  }
  return (
    <DataContext.Provider value={state.data}>{children}</DataContext.Provider>
  );
}

/** The live data layer. Throws if used outside a DataProvider. */
export function useDataLayer(): DataLayer {
  const data = useContext(DataContext);
  if (!data) {
    throw new Error('useDataLayer must be used inside <DataProvider>');
  }
  return data;
}
