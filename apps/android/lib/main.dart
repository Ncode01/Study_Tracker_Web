import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:material_ui/material_ui.dart';

import 'data/class_notification_service.dart';
import 'data/firebase_config.dart';
import 'data/workspace_controller.dart';
import 'screens/app_shell.dart';
import 'screens/sign_in_screen.dart';
import 'theme/trululu_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await ClassNotificationService.instance.init();

  var firebaseReady = false;
  if (StudyForgeFirebaseConfig.isConfigured) {
    try {
      await Firebase.initializeApp(options: StudyForgeFirebaseConfig.options);
      FirebaseFirestore.instance.settings = const Settings(
        persistenceEnabled: true,
      );
      firebaseReady = true;
    } catch (_) {
      firebaseReady = false;
    }
  }

  final controller = WorkspaceController(firebaseReady: firebaseReady);
  await controller.init();

  runApp(TrululuApp(controller: controller));
}

class TrululuApp extends StatelessWidget {
  const TrululuApp({super.key, required this.controller});
  final WorkspaceController controller;

  @override
  Widget build(BuildContext context) {
    return WorkspaceScope(
      controller: controller,
      child: ListenableBuilder(
        listenable: controller,
        builder: (context, _) {
          return MaterialApp(
            title: 'Trululu',
            debugShowCheckedModeBanner: false,
            theme: buildTrululuTheme(TrululuColors.light),
            darkTheme: buildTrululuTheme(TrululuColors.dark),
            themeMode: controller.themeMode,
            home: controller.loading
                ? const _SplashScreen()
                : controller.mode == WorkspaceMode.signedOut
                    ? const SignInScreen()
                    : const AppShell(),
          );
        },
      ),
    );
  }
}

class _SplashScreen extends StatelessWidget {
  const _SplashScreen();

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Scaffold(
      backgroundColor: c.surface,
      body: Center(
        child: Text('Trululu ♡', style: TrululuTypography.display(context)),
      ),
    );
  }
}
