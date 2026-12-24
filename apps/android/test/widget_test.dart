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

    // Switch to Studies and verify lean 2-tab layout (Syllabus + Classes)
    await tester.tap(find.text('Studies').last);
    await tester.pumpAndSettle();
    expect(find.text('Syllabus'), findsOneWidget);
    expect(find.text('Classes'), findsOneWidget);
    expect(find.text('Overview'), findsNothing);
    expect(find.text('Recovery'), findsNothing);

    await tester.tap(find.text('Classes'));
    await tester.pumpAndSettle();
    expect(find.text('Weekly classes (Sri Lanka)'), findsOneWidget);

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

  testWidgets('Exam details and New exam Cancel never crash or delete data',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    SharedPreferences.setMockInitialValues({});
    final tmpDir = Directory.systemTemp.createTempSync('trululu_exam_test_');
    addTearDown(() => tmpDir.deleteSync(recursive: true));

    final repo = LocalRecordRepository(
      workspaceKey: 'exam-test',
      overrideFile: File('${tmpDir.path}/records.json'),
    );
    final controller = WorkspaceController(
      firebaseReady: false,
      initialLocalRepository: repo,
    );
    await controller.init();

    // Seed a synthetic test exam inside the isolated temp test directory
    final topic = (await tester.runAsync(
      () => controller.addTopic(
        subjectId: 'al-2028-subject-2',
        title: '1.1 Units',
      ),
    ))!;
    await tester.runAsync(
      () => controller.saveExam(
        subjectId: 'al-2028-subject-2',
        title: 'Term Test',
        dateStatus: 'tentative',
        scopeStatus: 'tentative',
        topicIds: [topic.id],
      ),
    );

    await tester.pumpWidget(TrululuApp(controller: controller));
    await tester.pumpAndSettle();

    // Open Studies → Syllabus → compact exam bar sheet
    await tester.tap(find.text('Studies').last);
    await tester.pumpAndSettle();

    expect(find.text('Term Test · 1 topics'), findsOneWidget);
    expect(controller.exams.length, 1);
    expect(controller.exams.first.archived, isFalse);
    expect(controller.exams.first.topicIds, [topic.id]);

    // Open Exam sheet → Exam details → Cancel
    await tester.tap(find.text('Term Test · 1 topics'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Exam details'));
    await tester.pumpAndSettle();
    expect(find.text('Archive exam'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(controller.exams.length, 1);
    expect(controller.exams.first.archived, isFalse);
    expect(controller.exams.first.topicIds, [topic.id]);

    // Open Exam sheet → New exam → Cancel
    await tester.tap(find.text('Term Test · 1 topics'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('New exam'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(controller.exams.length, 1);

    // Open Exam sheet → Exam details → Archive exam → Keep exam
    await tester.tap(find.text('Term Test · 1 topics'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Exam details'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Archive exam'));
    await tester.tap(find.text('Archive exam'));
    await tester.pumpAndSettle();
    expect(find.text('Archive exam?'), findsOneWidget);
    await tester.tap(find.text('Keep exam'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(controller.exams.first.archived, isFalse);
    expect(controller.exams.first.topicIds, [topic.id]);
  });
}
