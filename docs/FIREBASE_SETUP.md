# Firebase setup

1. In Firebase Console, create a project and confirm the billing plan is Spark. Register a web app and copy the public web configuration into `.env.local` using the names in `.env.example`.
2. In Authentication → Sign-in method, enable Google and set a support email. Under Authentication → Settings → Authorized domains, add `localhost` for local testing and the exact intended Hosting domain if it is absent.
3. In Authentication → Users, identify the intended Google user's UID. If the account has no UID yet, run the app with the public web settings, sign in once, and find that Google account in the Users list. The app blocks record access until the UID is configured.
4. Set `VITE_FIREBASE_OWNER_UID` to that exact UID. Restart Vite whenever you change the env file.
5. Create a Cloud Firestore database in production mode. Choose an available region suitable for Sri Lanka, such as Mumbai when available for the project. Check this choice before creating the database because the location is permanent.
6. Run `npm run test:rules`. The checked-in rules deny all access. The deployment script substitutes the owner UID in a temporary copy and publishes those rules along with indexes. Keep service-account credentials out of the checkout and out of all Vite variables.

Authorized-domain configuration for Google OAuth is separate from Firestore access. Google Authentication can authenticate another account, but the owner UID comparison denies it record access.
