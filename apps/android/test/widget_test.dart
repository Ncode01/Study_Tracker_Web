import 'dart:io';
import 'dart:ui';

import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:trululu_studyforge/data/record_repository.dart';
import 'package:trululu_studyforge/data/workspace_controller.dart';
import 'package:trululu_studyforge/main.dart';

void main() {
  testWidgets('renders SignIn then navigates all 4 primary tabs cleanly',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    SharedPreferences.setMockInitialValues({});
    final tmpDir = Directory.systemTemp.createTempSync('trululu_test_');
    addTearDown(() => tmpDir.deleteSync(recursive: true));

    final repo = LocalRecordRepository(
      workspaceKey: 'test',
      overrideFile: File('${tmpDir.path}/records.json'),
    );
    final signInController = WorkspaceController(firebaseReady: false);
    await signInController.init();

    await tester.pumpWidget(TrululuApp(controller: signInController));
    await tester.pumpAndSettle();

    // Sign In screen
    expect(find.text('Trululu ♡'), findsOneWidget);
    expect(find.text('Sign in'), findsOneWidget);

    // Mount authenticated local notebook (zero fabricated records)
    final controller = WorkspaceController(
      firebaseReady: false,
      initialLocalRepository: repo,
    );
    await controller.init();
    await tester.pumpWidget(TrululuApp(controller: controller));
    await tester.pumpAndSettle();

    expect(controller.mode, WorkspaceMode.local);

    // Verify Today tab renders and 5-tab nav is present
    expect(find.text('Today'), findsWidgets);
    expect(find.text('Studied today'), findsOneWidget);
    expect(find.text('Focus'), findsOneWidget);

    // Switch to Studies and verify all 4 tabs render cleanly
    await tester.tap(find.text('Studies').last);
    await tester.pumpAndSettle();
    expect(find.text('Overview'), findsOneWidget);
    expect(find.text('Syllabus'), findsOneWidget);
    expect(find.text('Classes'), findsOneWidget);
    expect(find.text('Recovery'), findsOneWidget);

    await tester.tap(find.text('Syllabus'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Classes'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Recovery'));
    await tester.pumpAndSettle();

    // Switch to Planner
    await tester.tap(find.text('Planner').last);
    await tester.pumpAndSettle();
    expect(find.text('Day'), findsOneWidget);
    expect(find.text('Week'), findsOneWidget);

    // Switch to Notebook
    await tester.tap(find.text('Notebook').last);
    await tester.pumpAndSettle();
    expect(find.text('My Notebook'), findsOneWidget);
    expect(find.text('Journal'), findsOneWidget);
  });
}
