/**
 * Decides where the app opens, then mounts the root navigator.
 *
 * `initialRouteName` has to be settled BEFORE the navigator mounts — React
 * Navigation reads it once, so flipping it later moves nobody. So the stored
 * onboarding flag is read first and the navigator is not rendered until the
 * answer is known. A returning user therefore never sees a frame of
 * onboarding, not even briefly.
 */
import React, { useEffect, useState } from 'react';
import { useDataLayer } from '../data/DataProvider';
import { RootNavigator } from '../navigation/RootNavigator';
import { BootScreen } from './BootScreen';

type Destination = 'loading' | 'Onboarding' | 'Main';

export function RootRoutes() {
  const data = useDataLayer();
  const [destination, setDestination] = useState<Destination>('loading');

  useEffect(() => {
    let cancelled = false;
    data.settings
      .isOnboardingCompleted()
      .then(completed => {
        if (!cancelled) {
          setDestination(completed ? 'Main' : 'Onboarding');
        }
      })
      .catch(() => {
        // If the flag cannot be read, showing onboarding is the safer of the
        // two wrong answers: it is recoverable, whereas skipping setup leaves
        // a new user on an empty Home with nothing configured.
        if (!cancelled) {
          setDestination('Onboarding');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [data]);

  if (destination === 'loading') {
    return <BootScreen />;
  }

  return <RootNavigator initialRouteName={destination} />;
}
