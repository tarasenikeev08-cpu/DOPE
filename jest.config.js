module.exports = {
  preset: '@react-native/jest-preset',
  // Sets TZ before workers fork — see jest.globalSetup.js for why that is the
  // only place it can be done reliably.
  globalSetup: '<rootDir>/jest.globalSetup.js',
  moduleNameMapper: {
    // Audio assets have no Jest transformer; see the mock for details.
    '\\.(wav|mp3|m4a|aac|caf|aiff)$':
      '<rootDir>/src/audio/__mocks__/audioAssetMock.js',
  },
  // These packages ship untranspiled ESM; let Babel transform them.
  transformIgnorePatterns: [
    'node_modules/(?!(' +
      '(jest-)?react-native|@react-native(-community)?|' +
      '@react-navigation|react-native-screens|react-native-safe-area-context' +
      ')/)',
  ],
};
