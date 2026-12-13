# Firebase setup

1. Keep the existing Firebase project on Spark. Register or select its web app and copy the public web settings into an ignored `.env.local` using `.env.example` as the template.
2. Enable Email/Password in Firebase Authentication. Provision `nadula@studyforge.example` and `hesara@studyforge.example` with the assigned passwords. The app maps the two usernames to these Firebase sign-in addresses.
3. Set `VITE_FIREBASE_NADULA_UID` and `VITE_FIREBASE_HESARA_UID` to the two account UIDs. Restart Vite after editing the env file.
4. Run `npm run test:rules`. The checked-in rules deny access until the deploy script substitutes the two configured UIDs in a temporary copy. Keep account passwords and service-account credentials outside Vite variables and the repository.
5. Deploy using the [deployment instructions](DEPLOYMENT.md). Verify both password sign-ins after deployment.
