import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import 'data/class_notification_service.dart';
import 'data/firebase_config.dart';
import 'data/workspace_controller.dart';
import 'screens/app_shell.dart';
import 'screens/sign_in_screen.dart';
import 'theme/trululu_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  FlutterError.onError = (details) {
    FlutterError.presentError(details);
    debugPrint('FlutterError: ${details.exceptionAsString()}');
  };
  PlatformDispatcher.instance.onError = (error, stack) {
    debugPrint('Uncaught platform error: $error\n$stack');
    return true;
  };
  ErrorWidget.builder = (details) => Material(
        color: TrululuColors.light.surface,
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Something went wrong displaying this section.',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16),
                ),
                const SizedBox(height: 8),
                Text(
                  kDebugMode
                      ? details.exceptionAsString()
                      : 'Your saved study records remain intact.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 13),
                ),
              ],
            ),
          ),
        ),
      );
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

class TrululuApp extends StatefulWidget {
  const TrululuApp({super.key, required this.controller});
  final WorkspaceController controller;

  @override
  State<TrululuApp> createState() => _TrululuAppState();
}

class _TrululuAppState extends State<TrululuApp> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // Pause the 1s UI ticker in the background to minimize battery draw.
    widget.controller.setForeground(state == AppLifecycleState.resumed);
  }

  @override
  Widget build(BuildContext context) {
    final controller = widget.controller;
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
