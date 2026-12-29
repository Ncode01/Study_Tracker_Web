# Trululu StudyForge — Android App

Flutter Android companion app for StudyForge (`trululu_studyforge`), sharing the canonical v3 Firestore schema (`shared/schema/contract.json`) and NIE A/L 2017 curriculum data (`assets/curriculum/journey-*.txt`) with the web app.

## Setup & Verification

Run from `apps/android/`:

```powershell
flutter pub get
flutter analyze
flutter test
```

### Run on Device (Cloud Sync Mode)

Create an ignored `apps/android/dart_defines.local.json` with your Firebase values (`FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_NADULA_UID`, `FIREBASE_HESARA_UID`). Never commit this file.

```powershell
flutter devices
flutter run -d <pixel-device-id> --dart-define-from-file=dart_defines.local.json
```

### Local Offline Mode

Omitting `--dart-define-from-file` starts the app in **Local only** mode backed by an atomic JSON file store (`LocalRecordRepository`), initialized with the 4 canonical A/L 2028 subjects and zero fabricated study records. JSON v3 backups round-trip with the web app.

## More Documentation

- [Android architecture & module map](../../docs/reference/mobile-app.md)
- [Android agent conventions](AGENTS.md)
- [Shared schema & data model](../../docs/reference/data-model.md)
- [Full docs index](../../docs/README.md)
