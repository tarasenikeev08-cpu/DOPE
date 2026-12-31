/**
 * Which section a component is in.
 *
 * `Screen` provides it. A component rendered outside any screen gets `neutral`
 * rather than Home, so a missing provider shows up as grey instead of quietly
 * borrowing the one hue that is meant to be the score's.
 */
import React, { createContext, useContext } from 'react';
import { sections, type SectionName, type SectionTokens } from './sections';

const SectionContext = createContext<SectionName>('neutral');

export function SectionProvider({
  section,
  children,
}: {
  section: SectionName;
  children: React.ReactNode;
}) {
  return (
    <SectionContext.Provider value={section}>
      {children}
    </SectionContext.Provider>
  );
}

export function useSection(): SectionTokens {
  return sections[useContext(SectionContext)];
}
