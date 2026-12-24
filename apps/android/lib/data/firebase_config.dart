import 'package:firebase_core/firebase_core.dart';

/// Reads Firebase configuration strictly from `--dart-define` values so no
/// secrets or project credentials are ever committed to source control.
class StudyForgeFirebaseConfig {
  static const String apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const String authDomain = String.fromEnvironment('FIREBASE_AUTH_DOMAIN');
  static const String projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const String appId = String.fromEnvironment('FIREBASE_APP_ID');
  static const String messagingSenderId =
      String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
  static const String nadulaUid = String.fromEnvironment('FIREBASE_NADULA_UID');
  static const String hesaraUid = String.fromEnvironment('FIREBASE_HESARA_UID');

  static bool get isConfigured =>
      apiKey.isNotEmpty &&
      authDomain.isNotEmpty &&
      projectId.isNotEmpty &&
      appId.isNotEmpty;

  static FirebaseOptions get options => const FirebaseOptions(
        apiKey: apiKey,
        authDomain: authDomain,
        projectId: projectId,
        appId: appId,
        messagingSenderId: messagingSenderId,
        storageBucket: '$projectId.firebasestorage.app',
      );

  static const Map<String, String> accountEmails = {
    'nadula': 'nadula@studyforge.example',
    'hesara': 'hesara@studyforge.example',
  };

  static bool isKnownUsername(String username) =>
      accountEmails.containsKey(username.trim().toLowerCase());

  static String? emailForUsername(String username) =>
      accountEmails[username.trim().toLowerCase()];

  static bool isAllowedOwnerUid(String uid) {
    final configured = <String>[
      if (nadulaUid.isNotEmpty) nadulaUid,
      if (hesaraUid.isNotEmpty) hesaraUid,
    ];
    if (configured.isEmpty) return true; // Enforced server-side by firestore.rules
    return configured.contains(uid);
  }
}
