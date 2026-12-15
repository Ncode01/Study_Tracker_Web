# Firebase setup

1. Keep the existing Firebase project on Spark. Register or select its web app and copy its public web settings into ignored `.env.local` using `.env.example` as the template.
2. Enable Email/Password in Firebase Authentication. The two existing StudyForge accounts must be provisioned by the project owner; public signup remains disabled. Do not put account passwords or service credentials in Vite variables or the repository.
3. Set `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_NADULA_UID`, and `VITE_FIREBASE_HESARA_UID`. Restart Vite after editing the file.
4. Run `npm run test:rules`. The tests render the checked-in placeholder template with two disposable fixture UIDs. Raw placeholder rules are fail-closed and must never be deployed.
5. Follow [deployment instructions](DEPLOYMENT.md) to deploy Hosting or Firestore rules as separate explicit targets. Live production rule contents have not been verified by this local implementation.
