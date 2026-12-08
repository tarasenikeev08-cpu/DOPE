export * from './types';
export { PRIVACY_POLICY } from './privacyPolicy';
export { TERMS } from './terms';
export { DISCLAIMER } from './disclaimer';

import { PRIVACY_POLICY } from './privacyPolicy';
import { TERMS } from './terms';
import { DISCLAIMER } from './disclaimer';
import type { LegalDocument } from './types';

export const LEGAL_DOCUMENTS: readonly LegalDocument[] = [
  PRIVACY_POLICY,
  TERMS,
  DISCLAIMER,
];
