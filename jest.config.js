module.exports = {
  preset: '@react-native/jest-preset',
  // Sets TZ before workers fork — see jest.globalSetup.js for why that is the
  // only place it can be done reliably.
  globalSetup: '<rootDir>/jest.globalSetup.js',
  // These packages ship untranspiled ESM; let Babel transform them.
  transformIgnorePatterns: [
    'node_modules/(?!(' +
      '(jest-)?react-native|@react-native(-community)?|' +
      '@react-navigation|react-native-screens|react-native-safe-area-context' +
      ')/)',
  ],
};
