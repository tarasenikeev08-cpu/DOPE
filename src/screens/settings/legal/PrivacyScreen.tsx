import React from 'react';
import { PRIVACY_POLICY } from '../../../legal';
import { LegalDocumentView } from '../components/LegalDocumentView';

export function PrivacyScreen() {
  return <LegalDocumentView document={PRIVACY_POLICY} />;
}
