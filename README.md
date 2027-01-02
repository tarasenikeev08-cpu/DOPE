# DOPE

A local-first focus and dopamine-detox app for iOS. React Native 0.88 + TypeScript.
Everything stays on the device: no account, no server, no analytics.

## Run it

```sh
npm ci
cd ios && pod install && cd ..
npm start
```

Then open `ios/DOPE.xcworkspace` in Xcode and run the **DOPE** scheme.

Three native features are optional and must be added to the Xcode project by
hand. The app runs without them.

| Feature | Steps |
|---|---|
| Rating haptics | `ios/DOPE/RATING_HAPTICS_SETUP.md` |
| Dictation | `ios/DOPE/DICTATION_SETUP.md` |
| Home-screen widget | `ios/DOPEWidget/README.md` |

## Check it

```sh
npm test                 # Jest, against real SQLite
npm run typecheck
npm run lint
npm run test:timezones   # the data layer in eight time zones
```

## Not built yet

App blocking (needs Apple's Screen Time entitlement), payments, and final audio.
The legal texts are drafts.
