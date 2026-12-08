import React from 'react';
import { DISCLAIMER } from '../../../legal';
import { LegalDocumentView } from '../components/LegalDocumentView';

export function DisclaimerScreen() {
  return <LegalDocumentView document={DISCLAIMER} />;
}
