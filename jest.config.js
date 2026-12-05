module.exports = {
  preset: '@react-native/jest-preset',
  // These packages ship untranspiled ESM; let Babel transform them.
  transformIgnorePatterns: [
    'node_modules/(?!(' +
      '(jest-)?react-native|@react-native(-community)?|' +
      '@react-navigation|react-native-screens|react-native-safe-area-context' +
      ')/)',
  ],
};
