import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import '../models/al_logic.dart';
import '../models/journey_catalog.dart';
import '../models/record_models.dart';
import '../models/timer_models.dart';
import 'class_notification_service.dart';
import 'firebase_config.dart';
import 'record_repository.dart';

enum WorkspaceMode { signedOut, cloud, local }

/// Central application state & mutation controller matching web `src/store.ts`
/// and `src/workspace.tsx`. Zero fabricated study records.
class WorkspaceController extends ChangeNotifier {
  WorkspaceController({
    required this.firebaseReady,
    this.initialLocalRepository,
  });

  final bool firebaseReady;
  final RecordRepository? initialLocalRepository;

  static const _uuid = Uuid();
  static const _prefTheme = 'studyforge-theme';
  static const _prefUsername = 'studyforge-last-username';
  static const _prefTimer = 'studyforge-active-timer';
  static const _prefLocalSignedIn = 'studyforge-local-workspace';

  SharedPreferences? _prefs;
  RecordRepository? _repo;
  StreamSubscription<RepositorySnapshot>? _sub;
  Timer? _tickTimer;

  WorkspaceMode mode = WorkspaceMode.signedOut;
  String username = 'nadula';
  String? uid;
  bool loading = true;
  String? authError;
  bool fromCache = false;
  bool pendingWrites = false;
  int invalidCount = 0;

  ThemeMode themeMode = ThemeMode.light;
  List<StudyRecord> records = const [];
  JourneyCatalog? catalog;
  ActiveTimerState? activeTimer;
  FinishDraft? finishDraft;

  // Derived indexes rebuilt cleanly when records change
  List<StudyRecord> subjects = const [];
  List<StudyRecord> topics = const [];
  List<StudyRecord> sessions = const [];
  List<StudyRecord> lessons = const [];
  List<StudyRecord> exams = const [];
  List<StudyRecord> tasks = const [];
  List<StudyRecord> blocks = const [];
  List<StudyRecord> events = const [];
  List<StudyRecord> assessments = const [];
  List<StudyRecord> notes = const [];
  List<StudyRecord> mistakes = const [];
  List<StudyRecord> retests = const [];
  List<StudyRecord> milestones = const [];
  List<StudyRecord> plannerDays = const [];
  List<StudyRecord> topicReviews = const [];
  List<StudyRecord> commitments = const [];
  List<StudyRecord> occurrences = const [];
  List<StudyRecord> learningEvidence = const [];
  List<StudyRecord> learningBaselines = const [];
  List<StudyRecord> academicTargets = const [];
  StudyRecord preferences = StudySchema.defaultPreferences();
  TopicIndex topicIndex = TopicIndex(const []);
  LessonIndex lessonIndex = LessonIndex(const []);

  String get today => ColomboTime.dayKey();

  String get syncLabel {
    if (mode == WorkspaceMode.local) return 'Local only';
    if (pendingWrites) return 'Syncing';
    if (fromCache) return 'Offline cache';
    return 'Synced';
  }

  Future<void> init() async {
    _prefs = await SharedPreferences.getInstance();
    final storedTheme = _prefs?.getString(_prefTheme);
    if (storedTheme == 'dark') {
      themeMode = ThemeMode.dark;
    } else if (storedTheme == 'system') {
      themeMode = ThemeMode.system;
    } else {
      themeMode = ThemeMode.light;
    }

    username = _prefs?.getString(_prefUsername) ?? 'nadula';
    activeTimer = ActiveTimerState.tryDecode(_prefs?.getString(_prefTimer));
    if (activeTimer?.isRunning == true) _startTicker();

    // Defer bundled NIE A/L 2028 syllabus catalog load until after first frame
    // so startup stays smooth (real reference data, parsed off main isolate).
    WidgetsBinding.instance.addPostFrameCallback((_) {
      unawaited(_loadCatalog());
    });

    if (initialLocalRepository != null) {
      await _attachRepository(initialLocalRepository!, WorkspaceMode.local, username);
    } else if (firebaseReady) {
      final user = FirebaseAuth.instance.currentUser;
      if (user != null && StudyForgeFirebaseConfig.isAllowedOwnerUid(user.uid)) {
        uid = user.uid;
        username = user.email?.split('@').first ?? username;
        await _attachRepository(
          FirestoreRecordRepository(user.uid),
          WorkspaceMode.cloud,
          username,
        );
      }
    } else if (_prefs?.getBool(_prefLocalSignedIn) == true) {
      await _attachRepository(
        LocalRecordRepository(workspaceKey: username),
        WorkspaceMode.local,
        username,
      );
    }

    loading = false;
    notifyListeners();
  }

  Future<void> _loadCatalog() async {
    try {
      catalog = await JourneyCatalog.loadFromAssets();
      notifyListeners();
    } catch (_) {
      // Optional asset load fallback
    }
  }

  Future<void> _attachRepository(
    RecordRepository repo,
    WorkspaceMode targetMode,
    String targetUser,
  ) async {
    await _detachRepository();
    _repo = repo;
    mode = targetMode;
    username = targetUser;
    await _prefs?.setString(_prefUsername, targetUser);
    _sub = repo.watch().listen(
      (snap) {
        records = snap.records;
        fromCache = snap.fromCache;
        pendingWrites = snap.pendingWrites;
        invalidCount = snap.invalidCount;
        _rebuildIndexes();
        notifyListeners();
      },
      onError: (_) {
        fromCache = true;
        notifyListeners();
      },
    );
  }

  Future<void> _detachRepository() async {
    await _sub?.cancel();
    _sub = null;
    await _repo?.dispose();
    _repo = null;
  }

  void _rebuildIndexes() {
    final al = AlCalculations.alOnly(records);
    subjects = AlCalculations.ofKind(al, 'subject');
    if (subjects.isEmpty) {
      subjects = StudySchema.defaultSubjects();
    }
    topics = AlCalculations.ofKind(al, 'topic');
    sessions = AlCalculations.ofKind(al, 'session');
    lessons = AlCalculations.ofKind(al, 'lesson');
    exams = AlCalculations.ofKind(al, 'exam');
    tasks = AlCalculations.ofKind(al, 'task');
    blocks = AlCalculations.ofKind(al, 'block');
    events = AlCalculations.ofKind(al, 'event');
    assessments = AlCalculations.ofKind(al, 'assessment');
    notes = AlCalculations.ofKind(al, 'note');
    mistakes = AlCalculations.ofKind(al, 'mistake');
    retests = AlCalculations.ofKind(al, 'retest');
    milestones = AlCalculations.ofKind(al, 'milestone');
    plannerDays = AlCalculations.ofKind(al, 'plannerDay');
    topicReviews = AlCalculations.ofKind(al, 'topicReview');
    commitments = AlCalculations.ofKind(al, 'commitment');
    occurrences = AlCalculations.ofKind(al, 'occurrence');
    learningEvidence = AlCalculations.ofKind(al, 'learningEvidence');
    learningBaselines = AlCalculations.ofKind(al, 'learningBaseline');
    academicTargets = AlCalculations.ofKind(al, 'academicTarget');
    preferences = AlCalculations.preferencesFrom(al);
    topicIndex = TopicIndex(topics);
    lessonIndex = LessonIndex(lessons);
    unawaited(ClassNotificationService.instance.syncCommitments(commitments));
  }

  Future<bool> signInCloud(String rawUsername, String password) async {
    authError = null;
    final cleanUser = rawUsername.trim().toLowerCase();
    final email = StudyForgeFirebaseConfig.emailForUsername(cleanUser);
    if (email == null) {
      authError = 'Enter a provisioned workspace username (nadula or hesara).';
      notifyListeners();
      return false;
    }
    if (password.isEmpty) {
      authError = 'Enter your workspace password.';
      notifyListeners();
      return false;
    }
    if (!firebaseReady) {
      authError =
          'Firebase is not configured for this build. Use Open local notebook below.';
      notifyListeners();
      return false;
    }

    loading = true;
    notifyListeners();
    try {
      final cred = await FirebaseAuth.instance.signInWithEmailAndPassword(
        email: email,
        password: password,
      );
      final user = cred.user;
      if (user == null || !StudyForgeFirebaseConfig.isAllowedOwnerUid(user.uid)) {
        await FirebaseAuth.instance.signOut();
        authError = 'This account is not an authorized StudyForge owner.';
        loading = false;
        notifyListeners();
        return false;
      }
      uid = user.uid;
      await _prefs?.setBool(_prefLocalSignedIn, false);
      await _attachRepository(
        FirestoreRecordRepository(user.uid),
        WorkspaceMode.cloud,
        cleanUser,
      );
      loading = false;
      notifyListeners();
      return true;
    } on FirebaseAuthException catch (e) {
      authError = e.code == 'invalid-credential' || e.code == 'wrong-password'
          ? 'Incorrect username or password. Check your workspace credentials.'
          : (e.message ?? 'Could not sign in right now.');
      loading = false;
      notifyListeners();
      return false;
    } catch (e) {
      authError = 'Sign in failed: $e';
      loading = false;
      notifyListeners();
      return false;
    }
  }

  Future<void> openLocalWorkspace(String rawUsername) async {
    final cleanUser = rawUsername.trim().isEmpty
        ? 'nadula'
        : rawUsername.trim().toLowerCase();
    authError = null;
    loading = true;
    notifyListeners();
    await _prefs?.setBool(_prefLocalSignedIn, true);
    await _attachRepository(
      LocalRecordRepository(workspaceKey: cleanUser),
      WorkspaceMode.local,
      cleanUser,
    );
    loading = false;
    notifyListeners();
  }

  Future<void> signOut() async {
    _stopTicker();
    await _detachRepository();
    if (firebaseReady && mode == WorkspaceMode.cloud) {
      await FirebaseAuth.instance.signOut();
    }
    await _prefs?.setBool(_prefLocalSignedIn, false);
    mode = WorkspaceMode.signedOut;
    uid = null;
    records = const [];
    _rebuildIndexes();
    notifyListeners();
  }

  Future<void> setThemeMode(ThemeMode next) async {
    themeMode = next;
    final key = switch (next) {
      ThemeMode.dark => 'dark',
      ThemeMode.system => 'system',
      ThemeMode.light => 'light',
    };
    await _prefs?.setString(_prefTheme, key);
    notifyListeners();
  }

  // =========================================================================
  // DOMAIN MUTATIONS (Matching web semantics & firestore.rules)
  // =========================================================================

  String _nowIso() => DateTime.now().toUtc().toIso8601String();
  String _newId() => _uuid.v4();

  Future<StudyRecord> addTopic({
    required String subjectId,
    required String title,
    String? parentId,
    String? curriculumKey,
    String learning = 'Not started',
    String difficulty = 'Medium',
  }) async {
    final siblings = topics.where((t) => t.subject == subjectId && t.parent == parentId).length;
    final status = learning == 'Confident' ? 'Completed' : learning;
    final rec = StudyRecord({
      'id': _newId(),
      'kind': 'topic',
      'track': 'al-2028',
      'subject': subjectId,
      'parent': ?parentId,
      'curriculumKey': ?curriculumKey,
      'title': title.trim(),
      'status': status,
      'mastery': 'Untested',
      'difficulty': difficulty,
      'learning': learning,
      'order': siblings,
      'created': _nowIso(),
    });
    await _repo?.put(rec);
    return rec;
  }

  /// Changes a topic's 4-state learning badge. NEVER auto-enrolls spaced review
  /// (strictly mirrors web contract).
  Future<void> setTopicLearning(StudyRecord topic, String learning) async {
    if (!StudySchema.learningStates.contains(learning)) return;
    final previousLearning = topic.learning;
    if (previousLearning == learning) return;

    final updated = topic.copyWith({
      'learning': learning,
      'status': learning == 'Confident' ? 'Completed' : learning,
    });
    final evidence = StudyRecord({
      'id': _newId(),
      'kind': 'learningEvidence',
      'track': 'al-2028',
      'topicIdentity': topic.id,
      if (topic.curriculumKey != null) 'curriculumKey': topic.curriculumKey,
      'subject': topic.subject,
      'previous': previousLearning,
      'resulting': learning,
      'source': 'studies',
      'created': _nowIso(),
    });
    await _repo?.putBatch([updated, evidence]);
  }

  Future<void> setBulkTopicLearning(Iterable<StudyRecord> targets, String learning) async {
    final writes = <StudyRecord>[];
    final now = _nowIso();
    for (final topic in targets) {
      final prev = topic.learning;
      if (prev == learning) continue;
      writes.add(topic.copyWith({
        'learning': learning,
        'status': learning == 'Confident' ? 'Completed' : learning,
      }));
      writes.add(StudyRecord({
        'id': _newId(),
        'kind': 'learningEvidence',
        'track': 'al-2028',
        'topicIdentity': topic.id,
        if (topic.curriculumKey != null) 'curriculumKey': topic.curriculumKey,
        'subject': topic.subject,
        'previous': prev,
        'resulting': learning,
        'source': 'studies',
        'created': now,
      }));
    }
    if (writes.isNotEmpty) await _repo?.putBatch(writes);
  }

  Future<void> updateTopicNote(StudyRecord topic, String note) async {
    final updated = topic.copyWith({'studyNote': note});
    await _repo?.put(updated);
  }

  /// Enroll topic into spaced repetition (`Learned`) or log review outcome.
  Future<void> recordTopicReview({
    required StudyRecord topic,
    required String outcome, // Learned | Forgot | Struggled | Confident
    String? reviewedOn,
    String? approvedDue,
    String? sessionId,
    int? minutes,
    String? note,
  }) async {
    final date = reviewedOn ?? today;
    final intervals = preferences.intervals;
    final before = topic.schedule;
    final eventId = _newId();
    final nextSeq = topic.revisionSeq + 1;

    late final TopicSchedule after;
    late final int intervalDays;
    if (outcome == 'Learned') {
      intervalDays = intervals[0];
      after = TopicSchedule(
        stage: 0,
        enrolled: date,
        due: approvedDue ?? ColomboTime.shiftDay(date, intervalDays),
        lastEventId: eventId,
        cycle: nextSeq,
      );
    } else {
      final calc = AlCalculations.nextTopicSchedule(
        currentStage: before?.stage ?? 0,
        outcome: outcome,
        reviewedOn: date,
        intervals: intervals,
      );
      intervalDays = calc.intervalDays;
      after = TopicSchedule(
        stage: calc.stage,
        enrolled: before?.enrolled ?? date,
        due: approvedDue ?? calc.due,
        lastReviewed: date,
        lastEventId: eventId,
        cycle: before?.cycle ?? nextSeq,
      );
    }

    final review = StudyRecord({
      'id': eventId,
      'kind': 'topicReview',
      'track': 'al-2028',
      'subject': topic.subject,
      'topic': topic.id,
      'date': date,
      'outcome': outcome,
      'sequence': nextSeq,
      if (before != null) 'before': before.toMap(),
      'after': after.toMap(),
      'intervalDays': intervalDays,
      'intervalsUsed': intervals,
      'approvedDue': ?approvedDue,
      'sessionId': ?sessionId,
      'minutes': ?minutes,
      if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
      'created': _nowIso(),
    });
    final updatedTopic = topic.copyWith({
      'schedule': after.toMap(),
      'revisionSeq': nextSeq,
      if (outcome != 'Learned') 'revised': date,
    });
    await _repo?.putBatch([review, updatedTopic]);
  }

  /// Log a school or tuition lesson record.
  Future<void> addLesson({
    required String subjectId,
    required String source, // school | tuition
    required String date,
    required String attendance, // attended | missed | unknown
    required List<String> topicIds,
    String? notes,
  }) async {
    final rec = StudyRecord({
      'id': _newId(),
      'kind': 'lesson',
      'track': 'al-2028',
      'subject': subjectId,
      'source': source,
      'date': date,
      'attendance': attendance,
      'topicIds': topicIds.toSet().toList(),
      'caughtUpTopicIds': const <String>[],
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      'created': _nowIso(),
    });
    await _repo?.put(rec);
  }

  Future<void> markTopicCaughtUp(StudyRecord lesson, String topicId, bool done) async {
    final next = lesson.caughtUpTopicIds.toSet();
    if (done) {
      next.add(topicId);
    } else {
      next.remove(topicId);
    }
    await _repo?.put(lesson.copyWith({'caughtUpTopicIds': next.toList()}));
  }

  /// Add a planner study task.
  Future<StudyRecord> addBlock({
    required String date,
    required int startMinute,
    required int durationMinutes,
    required String title,
    String category = 'study',
    String? subjectId,
    String? notes,
  }) async {
    final rec = StudyRecord({
      'id': _newId(),
      'kind': 'block',
      'track': 'al-2028',
      'date': date,
      'startMinute': startMinute,
      'durationMinutes': durationMinutes,
      'title': title.trim(),
      'category': category,
      'subject': ?subjectId,
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      'created': _nowIso(),
    });
    await _repo?.put(rec);
    return rec;
  }

  Future<StudyRecord> addTask({
    required String title,
    String? subjectId,
    String? topicId,
    String? date,
    int? startMinute,
    int? slotMinutes,
    String? purpose,
    String priority = 'Normal',
  }) async {
    final rec = StudyRecord({
      'id': _newId(),
      'kind': 'task',
      'track': 'al-2028',
      'title': title.trim(),
      'subject': ?subjectId,
      'topic': ?topicId,
      'date': date ?? today,
      if (startMinute != null && slotMinutes != null) ...{
        'startMinute': startMinute,
        'slotMinutes': slotMinutes,
      },
      'purpose': ?purpose,
      'priority': priority,
      'created': _nowIso(),
    });
    await _repo?.put(rec);
    return rec;
  }

  Future<void> toggleTaskCompleted(StudyRecord task) async {
    if (task.completed != null) {
      await _repo?.put(task.copyWith({}, remove: {'completed'}));
    } else {
      await _repo?.put(task.copyWith({'completed': _nowIso()}));
    }
  }

  Future<void> shiftTask(StudyRecord task, int deltaMinutes) async {
    final current = task.startMinute ?? 960;
    final dur = task.slotMinutes ?? 45;
    final next = (current + deltaMinutes).clamp(0, 1440 - dur);
    await _repo?.put(task.copyWith({
      'date': task.date ?? today,
      'startMinute': next,
      'slotMinutes': dur,
    }));
  }

  /// Add or update an assessment (pending marks, graded, or paper corrections).
  Future<void> saveAssessment({
    String? id,
    required String subjectId,
    required String title,
    required String date,
    String paper = 'Class weekly paper',
    String? term,
    String? source,
    int? year,
    double? score,
    double? maximum,
    int? minutes,
    int? correct,
    int? incorrect,
    int? unanswered,
    String? notes,
    Map<String, dynamic>? correction,
    List<String> topicIds = const [],
  }) async {
    final existing =
        id != null ? assessments.where((a) => a.id == id).firstOrNull : null;
    final rec = StudyRecord({
      'id': id ?? _newId(),
      'kind': 'assessment',
      'track': 'al-2028',
      'subject': subjectId,
      'title': title.trim(),
      'date': date,
      'paper': paper,
      if (paper != 'Class weekly paper' && term != null) 'term': term,
      if (source != null && source.trim().isNotEmpty) 'source': source.trim(),
      'year': ?year,
      if (score != null && maximum != null) ...{
        'score': score,
        'maximum': maximum,
      },
      'minutes': ?minutes,
      'correct': ?correct,
      'incorrect': ?incorrect,
      'unanswered': ?unanswered,
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      'correction': ?correction,
      if (topicIds.isNotEmpty) 'topicIds': topicIds,
      'created': existing?.created ?? _nowIso(),
    });
    await _repo?.put(rec);
  }

  Future<void> saveAssessmentMarks(
    StudyRecord assessment,
    double score,
    double maximum,
  ) async {
    await _repo?.put(assessment.copyWith({
      'score': score,
      'maximum': maximum,
    }));
  }

  Future<void> saveAssessmentCorrection(
    StudyRecord assessment, {
    int? minutes,
    bool markComplete = false,
  }) async {
    final next = <String, dynamic>{
      ...(assessment.correction ?? {}),
      'minutes': ?minutes,
      if (markComplete) 'completedOn': today,
    };
    await _repo?.put(assessment.copyWith({'correction': next}));
  }

  /// Save or edit an exam while preserving existing `created`, `time`,
  /// `durationMinutes`, `series`, `notes` when omitted.
  Future<void> saveExam({
    String? id,
    required String subjectId,
    required String title,
    String? date,
    String? time,
    int? durationMinutes,
    String scopeStatus = 'unknown',
    String? dateStatus,
    String? series,
    String? notes,
    List<String> topicIds = const [],
    bool archived = false,
  }) async {
    final existing = id != null
        ? exams.where((e) => e.id == id).firstOrNull
        : null;
    final cleanTopics = scopeStatus == 'unknown'
        ? const <String>[]
        : topicIds.toSet().take(500).toList();
    final effectiveScope = cleanTopics.isEmpty ? 'unknown' : scopeStatus;
    final effDate = date ?? existing?.date;
    final effTime = time ?? existing?.time;
    final effDur = durationMinutes ?? existing?.durationMinutes;
    final effSeries = series ?? existing?.data['series']?.toString();
    final effNotes = notes ?? existing?.notes;
    final effDateStatus = dateStatus ?? existing?.dateStatus;

    final rec = StudyRecord({
      'id': id ?? _newId(),
      'kind': 'exam',
      'track': 'al-2028',
      'subject': subjectId,
      'title': title.trim(),
      if (effDate != null && effDate.isNotEmpty) 'date': effDate,
      if (effTime != null && effTime.isNotEmpty) 'time': effTime,
      if (effTime != null && effTime.isNotEmpty && effDur != null)
        'durationMinutes': effDur,
      'scopeStatus': effectiveScope,
      if (effDate != null && effDate.isNotEmpty && effDateStatus != null)
        'dateStatus': effDateStatus,
      if (effSeries != null && effSeries.trim().isNotEmpty)
        'series': effSeries.trim(),
      if (effNotes != null && effNotes.trim().isNotEmpty)
        'notes': effNotes.trim(),
      'topicIds': cleanTopics,
      if (archived) 'archived': true,
      'created': existing?.created ?? _nowIso(),
    });
    await _repo?.put(rec);
  }

  Future<void> toggleExamTopic(StudyRecord exam, String topicId) async {
    final next = exam.topicIds.toSet();
    if (!next.remove(topicId)) {
      if (next.length >= 500) {
        throw StateError('An exam can include up to 500 topics.');
      }
      next.add(topicId);
    }
    await saveExam(
      id: exam.id,
      subjectId: exam.subject!,
      title: exam.title ?? 'Exam',
      date: exam.date,
      time: exam.time,
      durationMinutes: exam.durationMinutes,
      dateStatus: exam.dateStatus,
      scopeStatus: next.isEmpty
          ? 'unknown'
          : (exam.scopeStatus == 'unknown' ? 'tentative' : exam.scopeStatus),
      series: exam.data['series']?.toString(),
      notes: exam.notes,
      topicIds: next.toList(),
      archived: exam.archived,
    );
  }

  Future<void> archiveExam(StudyRecord exam, bool archived) async {
    await _repo?.put(
      archived
          ? exam.copyWith({'archived': true})
          : exam.copyWith({}, remove: {'archived'}),
    );
  }

  /// Update an existing lesson while preserving `created` & `caughtUpTopicIds`
  /// subset valid for the updated `topicIds`.
  Future<void> updateLesson(
    StudyRecord lesson, {
    String? source,
    String? date,
    String? attendance,
    List<String>? topicIds,
    String? notes,
  }) async {
    final nextTopics = (topicIds ?? lesson.topicIds).toSet().toList();
    if (nextTopics.length > 300) {
      throw StateError('A lesson can include up to 300 topics.');
    }
    final nextCaughtUp = lesson.caughtUpTopicIds
        .where((id) => nextTopics.contains(id))
        .toList();
    final effAttendance = attendance ?? lesson.attendance;
    await _repo?.put(lesson.copyWith({
      'source': source ?? lesson.source,
      'date': date ?? lesson.date,
      'attendance': effAttendance,
      'topicIds': nextTopics,
      'caughtUpTopicIds': nextCaughtUp,
      if (notes != null) 'notes': notes.trim().isEmpty ? null : notes.trim(),
    }));
  }

  /// Quick single/multi-topic coverage mark matching web `quickChange`.
  Future<void> quickMarkCoverage({
    required String subjectId,
    required String source, // school | tuition
    required List<String> topicIds,
    required String attendance, // attended | missed
  }) async {
    if (topicIds.isEmpty) return;
    if (topicIds.length > 300) {
      throw StateError('A lesson can include up to 300 topics.');
    }
    final rec = StudyRecord({
      'id': _newId(),
      'kind': 'lesson',
      'track': 'al-2028',
      'subject': subjectId,
      'source': source,
      'date': today,
      'attendance': attendance,
      'topicIds': topicIds.toSet().toList(),
      'caughtUpTopicIds': const <String>[],
      'quickCoverage': true,
      'created': _nowIso(),
    });
    await _repo?.put(rec);
  }

  /// Reverts accidental school or class coverage for [topicId] by removing it
  /// from matching lessons (deleting any quick-coverage lesson that becomes empty).
  Future<void> undoQuickCoverage({
    required String subjectId,
    required String source,
    required String topicId,
  }) async {
    final matching = lessons
        .where((l) =>
            l.subject == subjectId &&
            l.source == source &&
            l.topicIds.contains(topicId))
        .toList();
    for (final l in matching) {
      final remaining = l.topicIds.where((id) => id != topicId).toList();
      if (remaining.isEmpty && l.data['quickCoverage'] == true) {
        await deleteRecord(l.id);
      } else {
        await updateLesson(l, topicIds: remaining);
      }
    }
  }

  /// Imports top-level units & lessons from the bundled real NIE A/L 2028
  /// curriculum catalog for a subject, skipping duplicates already present.
  Future<int> importStarterOutlineFromCatalog(String subjectId) async {
    final cat = catalog;
    if (cat == null) return 0;
    final units = cat.unitsForSubject(subjectId);
    if (units.isEmpty) return 0;
    final existingKeys = topics
        .where((t) => t.subject == subjectId)
        .map((t) => t.curriculumKey ?? (t.title ?? '').toLowerCase())
        .toSet();
    final writes = <StudyRecord>[];
    final now = _nowIso();
    var unitOrder = topics
        .where((t) => t.subject == subjectId && t.parent == null)
        .length;
    for (final unit in units) {
      final unitKey = unit.id;
      final existingUnit = topics
          .where((t) =>
              t.subject == subjectId &&
              t.parent == null &&
              (t.curriculumKey == unitKey ||
                  (t.title ?? '').toLowerCase() == unit.title.toLowerCase()))
          .firstOrNull;
      final unitId = existingUnit?.id ?? _newId();
      if (existingUnit == null) {
        writes.add(StudyRecord({
          'id': unitId,
          'kind': 'topic',
          'track': 'al-2028',
          'subject': subjectId,
          'title': unit.reference != null
              ? 'Unit ${unit.reference} – ${unit.title}'
              : unit.title,
          'curriculumKey': unitKey,
          'status': 'Not started',
          'mastery': 'Untested',
          'difficulty': 'Medium',
          'learning': 'Not started',
          'order': unitOrder++,
          'created': now,
        }));
      }
      final lessonsInUnit = cat.lessonsForUnit(unit.id);
      var lessonOrder = 0;
      for (final lesson in lessonsInUnit) {
        if (existingKeys.contains(lesson.id) ||
            existingKeys.contains(lesson.title.toLowerCase())) {
          lessonOrder++;
          continue;
        }
        writes.add(StudyRecord({
          'id': _newId(),
          'kind': 'topic',
          'track': 'al-2028',
          'subject': subjectId,
          'parent': unitId,
          'title': lesson.reference != null
              ? '${lesson.reference} ${lesson.title}'
              : lesson.title,
          'curriculumKey': lesson.id,
          'status': 'Not started',
          'mastery': 'Untested',
          'difficulty': 'Medium',
          'learning': 'Not started',
          'order': lessonOrder++,
          'created': now,
        }));
      }
    }
    if (writes.isNotEmpty) {
      const chunk = 400;
      for (var i = 0; i < writes.length; i += chunk) {
        final end = (i + chunk < writes.length) ? i + chunk : writes.length;
        await _repo?.putBatch(writes.sublist(i, end));
      }
    }
    return writes.length;
  }

  Future<void> saveNote({
    String? id,
    required String subjectId,
    String? topicId,
    required String title,
    required String content,
    bool pinned = false,
    String? reference,
  }) async {
    final existing =
        id != null ? notes.where((n) => n.id == id).firstOrNull : null;
    final rec = StudyRecord({
      'id': id ?? _newId(),
      'kind': 'note',
      'track': 'al-2028',
      'subject': subjectId,
      'topic': ?topicId,
      'title': title.trim(),
      'content': content,
      'pinned': pinned,
      if (reference != null && reference.trim().isNotEmpty)
        'reference': reference.trim(),
      'created': existing?.created ?? _nowIso(),
    });
    await _repo?.put(rec);
  }

  Future<void> saveMistake({
    String? id,
    required String subjectId,
    String? topicId,
    required String title,
    required String category,
    String? question,
    String? source,
    String? assessmentId,
    String? description,
    String? cause,
    String? approach,
    String? date,
  }) async {
    final existing =
        id != null ? mistakes.where((m) => m.id == id).firstOrNull : null;
    final rec = StudyRecord({
      'id': id ?? _newId(),
      'kind': 'mistake',
      'track': 'al-2028',
      'subject': subjectId,
      'topic': ?topicId,
      'title': title.trim(),
      'category': category,
      if (question != null && question.trim().isNotEmpty)
        'question': question.trim(),
      if (source != null && source.trim().isNotEmpty) 'source': source.trim(),
      'assessment': ?assessmentId,
      if (description != null && description.trim().isNotEmpty)
        'description': description.trim(),
      if (cause != null && cause.trim().isNotEmpty) 'cause': cause.trim(),
      if (approach != null && approach.trim().isNotEmpty)
        'approach': approach.trim(),
      if (date != null && date.isNotEmpty) 'date': date,
      'created': existing?.created ?? _nowIso(),
    });
    await _repo?.put(rec);
  }

  Future<void> addRetest({
    required String mistakeId,
    required String subjectId,
    String? topicId,
    required String outcome, // Needs practice | Solved independently
    String? date,
    String? notes,
  }) async {
    final rec = StudyRecord({
      'id': _newId(),
      'kind': 'retest',
      'track': 'al-2028',
      'subject': subjectId,
      'topic': ?topicId,
      'mistake': mistakeId,
      'date': date ?? today,
      'outcome': outcome,
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      'created': _nowIso(),
    });
    await _repo?.put(rec);
  }

  Future<void> deleteRecord(String id) async {
    await _repo?.delete(id);
  }

  Future<void> dismissLessonRecovery(StudyRecord lesson, String reason) async {
    await _repo?.put(lesson.copyWith({
      'recoveryDismissedOn': today,
      if (reason.trim().isNotEmpty) 'recoveryDismissalReason': reason.trim(),
    }));
  }

  /// Undo spaced revision enrollment strictly before the first review outcome.
  Future<bool> undoTopicEnrollment(StudyRecord topic) async {
    final schedule = topic.schedule;
    if (schedule == null || schedule.lastReviewed != null) return false;
    final reviews = topicReviews.where((r) => r.topic == topic.id).toList();
    if (reviews.length != 1 || reviews.first.outcome != 'Learned') return false;
    final updated = topic.copyWith({}, remove: {'schedule', 'revisionSeq'});
    await _repo?.putBatch([updated], deleteIds: [reviews.first.id]);
    return true;
  }

  /// Correct the latest review outcome without creating a second review record.
  Future<void> correctLastReviewOutcome(
    StudyRecord topic,
    String newOutcome, // Forgot | Struggled | Confident
  ) async {
    final reviews = topicReviews.where((r) => r.topic == topic.id).toList()
      ..sort((a, b) => a.sequence.compareTo(b.sequence));
    if (reviews.isEmpty) return;
    final latest = reviews.last;
    if (latest.outcome == 'Learned') return;
    final beforeStage = latest.beforeSchedule?.stage ?? 0;
    final calc = AlCalculations.nextTopicSchedule(
      currentStage: beforeStage,
      outcome: newOutcome,
      reviewedOn: latest.date ?? today,
      intervals: preferences.intervals,
    );
    final newAfter = TopicSchedule(
      stage: calc.stage,
      enrolled: latest.afterSchedule?.enrolled ?? (latest.date ?? today),
      due: calc.due,
      lastReviewed: latest.date ?? today,
      lastEventId: latest.id,
      cycle: latest.afterSchedule?.cycle,
    );
    final updatedReview = latest.copyWith({
      'outcome': newOutcome,
      'after': newAfter.toMap(),
      'intervalDays': calc.intervalDays,
      'correctionId': _newId(),
    });
    final updatedTopic = topic.copyWith({'schedule': newAfter.toMap()});
    await _repo?.putBatch([updatedReview, updatedTopic]);
  }

  StudyRecord? plannerDayFor(String date) {
    final id = 'planner-day-$date';
    for (final d in plannerDays) {
      if (d.id == id) return d;
    }
    return null;
  }

  Future<void> savePlannerDay({
    required String date,
    required int startMinute,
    required int endMinute,
    required int focusBudgetMinutes,
    required int blockMinutes,
    required int breakMinutes,
    String? prioritySubject,
  }) async {
    final rec = StudyRecord({
      'id': 'planner-day-$date',
      'kind': 'plannerDay',
      'track': 'al-2028',
      'date': date,
      'startMinute': startMinute,
      'endMinute': endMinute,
      'focusBudgetMinutes': focusBudgetMinutes,
      'blockMinutes': blockMinutes,
      'breakMinutes': breakMinutes,
      'prioritySubject': ?prioritySubject,
      'created': _nowIso(),
    });
    await _repo?.put(rec);
  }

  Future<void> setDayOverride(String date, String? dayType) async {
    final nextOverrides = Map<String, String>.from(preferences.dayOverrides);
    if (dayType == null || dayType.isEmpty) {
      nextOverrides.remove(date);
    } else {
      nextOverrides[date] = dayType;
    }
    final updated = preferences.copyWith({
      'id': 'al-preferences',
      'kind': 'preferences',
      'track': 'al-2028',
      'dayOverrides': nextOverrides,
    });
    await _repo?.put(updated);
  }

  Future<void> setTuitionEnabled(String subjectId, bool enabled) async {
    final next = Map<String, bool>.from(preferences.tuitionEnabled);
    next[subjectId] = enabled;
    final updated = preferences.copyWith({
      'id': 'al-preferences',
      'kind': 'preferences',
      'track': 'al-2028',
      'tuitionEnabled': next,
    });
    await _repo?.put(updated);
  }

  Future<void> toggleTaskLock(StudyRecord task) async {
    if (task.startMinute == null) return;
    await _repo?.put(task.copyWith({'locked': !task.locked}));
  }

  Future<void> moveTaskDate(StudyRecord task, String newDate) async {
    await _repo?.put(task.copyWith({
      'date': newDate,
      'carriedFrom': task.date ?? today,
    }));
  }

  Future<void> toggleMilestoneCompleted(StudyRecord milestone) async {
    if (milestone.completed != null) {
      await _repo?.put(milestone.copyWith({}, remove: {'completed'}));
    } else {
      await _repo?.put(milestone.copyWith({'completed': _nowIso()}));
    }
  }

  Future<void> saveCommitment({
    required String title,
    required String activity,
    String? subjectId,
    String? subjectGroup,
    required String fromDate,
    String? untilDate,
    required int weekday,
    int? startMinute,
    int? durationMinutes,
    bool fixed = true,
    String? hint,
    bool createdFromApp = false,
  }) async {
    final rule = <String, dynamic>{
      'from': fromDate,
      if (untilDate != null && untilDate.isNotEmpty) 'until': untilDate,
      'weekday': weekday,
      'startMinute': ?startMinute,
      'durationMinutes': ?durationMinutes,
      'fixed': fixed,
      if (hint != null && hint.trim().isNotEmpty) 'hint': hint.trim(),
    };
    final rec = StudyRecord({
      'id': _newId(),
      'kind': 'commitment',
      'track': 'al-2028',
      'title': title.trim(),
      'activity': activity,
      if (subjectGroup == 'combined-maths')
        'subjectGroup': 'combined-maths'
      else
        'subject': ?subjectId,
      'rules': [rule],
      if (createdFromApp) 'createdFromApp': true,
      'created': _nowIso(),
    });
    await _repo?.put(rec);
  }

  Future<void> recordLearningBaseline() async {
    final readyKeys = topics
        .where((t) =>
            !t.archived &&
            t.curriculumKey != null &&
            (t.learning == 'Practicing' || t.learning == 'Confident'))
        .map((t) => t.curriculumKey!)
        .toSet()
        .toList();
    final rec = StudyRecord({
      'id': 'learning-baseline',
      'kind': 'learningBaseline',
      'track': 'al-2028',
      'ready': readyKeys,
      'created': _nowIso(),
    });
    await _repo?.put(rec);
  }

  Future<void> updateTopicMeta(
    StudyRecord topic, {
    String? title,
    String? difficulty,
    int? minutes,
    int? reviewMinutes,
    String? practiceReference,
    String? reference,
    bool? archived,
  }) async {
    await _repo?.put(topic.copyWith({
      if (title != null && title.trim().isNotEmpty) 'title': title.trim(),
      'difficulty': ?difficulty,
      'minutes': ?minutes,
      'reviewMinutes': ?reviewMinutes,
      'practiceReference': ?practiceReference,
      'reference': ?reference,
      'archived': ?archived,
    }));
  }

  Future<void> addQuickSession({
    required String subjectId,
    required int minutes,
    String? topicId,
    String purpose = 'Practicing',
    String classification = 'independent-study',
  }) async {
    final now = DateTime.now().toUtc();
    final started = now.subtract(Duration(minutes: minutes));
    final rec = StudyRecord({
      'id': _newId(),
      'kind': 'session',
      'track': 'al-2028',
      'subject': subjectId,
      'topic': ?topicId,
      'started': started.toIso8601String(),
      'ended': now.toIso8601String(),
      'seconds': minutes * 60,
      'paused': 0,
      'mode': 'Manual',
      'purpose': purpose,
      'classification': classification,
      'intervals': [
        {'start': started.toIso8601String(), 'end': now.toIso8601String()},
      ],
      'created': now.toIso8601String(),
    });
    await _repo?.put(rec);
  }

  Future<void> updatePreferences({
    int? dailyTargetMinutes,
    int? reviewBudgetMinutes,
    int? reviewEstimateMinutes,
    List<int>? intervals,
    PersonalRoutine? personalRoutine,
  }) async {
    final updated = preferences.copyWith({
      'id': 'al-preferences',
      'kind': 'preferences',
      'track': 'al-2028',
      'dailyTargetMinutes': ?dailyTargetMinutes,
      'reviewBudgetMinutes': ?reviewBudgetMinutes,
      'reviewEstimateMinutes': ?reviewEstimateMinutes,
      if (intervals != null && StudySchema.isValidIntervals(intervals))
        'intervals': intervals,
      if (personalRoutine != null) 'personalRoutine': personalRoutine.toMap(),
    });
    await _repo?.put(updated);
  }

  Future<void> addMilestone({
    required String title,
    required String date,
    String? subjectId,
    String? notes,
  }) async {
    final rec = StudyRecord({
      'id': _newId(),
      'kind': 'milestone',
      'track': 'al-2028',
      'title': title.trim(),
      'date': date,
      'subject': ?subjectId,
      'topicIds': const <String>[],
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
      'created': _nowIso(),
    });
    await _repo?.put(rec);
  }

  // =========================================================================
  // FOCUS TIMER ENGINE (Persisted locally on device)
  // =========================================================================

  void _startTicker() {
    _tickTimer?.cancel();
    _tickTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      notifyListeners();
    });
  }

  void _stopTicker() {
    _tickTimer?.cancel();
    _tickTimer = null;
  }

  Future<void> _persistTimer() async {
    if (activeTimer == null) {
      await _prefs?.remove(_prefTimer);
    } else {
      await _prefs?.setString(_prefTimer, activeTimer!.encode());
    }
  }

  Future<void> startFocus({
    required String subjectId,
    String? topicId,
    String? topicTitle,
    String? taskId,
    String purpose = 'Practicing',
    FocusMode focusMode = FocusMode.stopwatch,
    int focusMinutes = 60,
  }) async {
    final now = DateTime.now().millisecondsSinceEpoch;
    finishDraft = null;
    activeTimer = ActiveTimerState(
      id: _newId(),
      subject: subjectId,
      topic: topicId,
      topicTitle: topicTitle,
      task: taskId,
      purpose: purpose,
      mode: focusMode,
      focusMinutes: focusMinutes,
      startedMs: now,
      runningSinceMs: now,
    );
    await _persistTimer();
    _startTicker();
    notifyListeners();
  }

  Future<void> toggleTimerRun() async {
    final t = activeTimer;
    if (t == null) return;
    if (t.isRunning) {
      activeTimer = t.pause();
      _stopTicker();
    } else {
      activeTimer = t.resume();
      _startTicker();
    }
    await _persistTimer();
    notifyListeners();
  }

  Future<void> switchTimerMode(FocusMode nextMode) async {
    final t = activeTimer;
    if (t == null) return;
    activeTimer = t.switchMode(nextMode);
    await _persistTimer();
    notifyListeners();
  }

  Future<void> prepareFinishDraft() async {
    final t = activeTimer;
    if (t == null) return;
    final paused = t.isRunning ? t.pause() : t;
    activeTimer = paused;
    _stopTicker();
    final secs = (paused.elapsedMs() ~/ 1000).clamp(1, 86400);
    final pausedSecs = paused.totalPausedMs() ~/ 1000;
    finishDraft = FinishDraft(
      sessionId: paused.id,
      startedIso:
          DateTime.fromMillisecondsSinceEpoch(paused.startedMs, isUtc: true)
              .toIso8601String(),
      endedIso: DateTime.now().toUtc().toIso8601String(),
      seconds: secs,
      pausedSeconds: pausedSecs,
    );
    await _persistTimer();
    notifyListeners();
  }

  Future<void> saveFinishDraft({
    String notes = '',
    bool markCaughtUp = false,
    bool completePlan = false,
    String? reviewOutcome, // Forgot | Struggled | Confident | Learned
    String? approvedDue,
    String? learningUpdate,
    int? rating,
  }) async {
    final t = activeTimer;
    final draft = finishDraft;
    if (t == null || draft == null) return;

    final effectivePurpose =
        (reviewOutcome != null && reviewOutcome != 'Learned')
            ? 'Revising'
            : t.purpose;
    final topic = t.topic != null ? topicIndex.byId[t.topic!] : null;
    final shouldReview = topic != null &&
        reviewOutcome != null &&
        ((reviewOutcome == 'Learned' && topic.schedule == null) ||
            (reviewOutcome != 'Learned' && topic.schedule != null));
    final reviewEventId = shouldReview ? _newId() : null;

    final rec = StudyRecord({
      'id': draft.sessionId,
      'kind': 'session',
      'track': 'al-2028',
      'subject': t.subject,
      if (t.topic != null) 'topic': t.topic,
      if (t.task != null) 'task': t.task,
      'started': draft.startedIso,
      'ended': draft.endedIso,
      'seconds': draft.seconds,
      'paused': draft.pausedSeconds,
      'mode': focusModeLabel(t.mode),
      'purpose': effectivePurpose,
      'classification': 'independent-study',
      'reviewId': ?reviewEventId,
      'rating': ?rating,
      if (notes.trim().isNotEmpty) 'notes': notes.trim(),
      'created': draft.endedIso,
    });

    final writes = <StudyRecord>[rec];
    var workingTopic = topic;

    if (shouldReview && workingTopic != null && reviewEventId != null) {
      final date = ColomboTime.dayKey(DateTime.parse(draft.endedIso));
      final intervals = preferences.intervals;
      final before = workingTopic.schedule;
      final nextSeq = workingTopic.revisionSeq + 1;
      late final TopicSchedule after;
      late final int intervalDays;
      if (reviewOutcome == 'Learned') {
        intervalDays = intervals[0];
        after = TopicSchedule(
          stage: 0,
          enrolled: date,
          due: approvedDue ?? ColomboTime.shiftDay(date, intervalDays),
          lastEventId: reviewEventId,
          cycle: nextSeq,
        );
      } else {
        final calc = AlCalculations.nextTopicSchedule(
          currentStage: before?.stage ?? 0,
          outcome: reviewOutcome,
          reviewedOn: date,
          intervals: intervals,
        );
        intervalDays = calc.intervalDays;
        after = TopicSchedule(
          stage: calc.stage,
          enrolled: before?.enrolled ?? date,
          due: approvedDue ?? calc.due,
          lastReviewed: date,
          lastEventId: reviewEventId,
          cycle: before?.cycle ?? nextSeq,
        );
      }
      writes.add(StudyRecord({
        'id': reviewEventId,
        'kind': 'topicReview',
        'track': 'al-2028',
        'subject': workingTopic.subject,
        'topic': workingTopic.id,
        'date': date,
        'outcome': reviewOutcome,
        'sequence': nextSeq,
        if (before != null) 'before': before.toMap(),
        'after': after.toMap(),
        'intervalDays': intervalDays,
        'intervalsUsed': intervals,
        'approvedDue': ?approvedDue,
        'sessionId': draft.sessionId,
        'created': draft.endedIso,
      }));
      workingTopic = workingTopic.copyWith({
        'schedule': after.toMap(),
        'revisionSeq': nextSeq,
        if (reviewOutcome != 'Learned') 'revised': date,
      });
    }

    if (workingTopic != null &&
        learningUpdate != null &&
        learningUpdate != workingTopic.learning &&
        StudySchema.learningStates.contains(learningUpdate)) {
      final prev = workingTopic.learning;
      workingTopic = workingTopic.copyWith({
        'learning': learningUpdate,
        'status': learningUpdate == 'Confident' ? 'Completed' : learningUpdate,
      });
      writes.add(StudyRecord({
        'id': _newId(),
        'kind': 'learningEvidence',
        'track': 'al-2028',
        'topicIdentity': workingTopic.id,
        if (workingTopic.curriculumKey != null)
          'curriculumKey': workingTopic.curriculumKey,
        'subject': workingTopic.subject,
        'previous': prev,
        'resulting': learningUpdate,
        'source': 'focus',
        'sessionId': draft.sessionId,
        'created': draft.endedIso,
      }));
    }

    if (workingTopic != null && workingTopic != topic) {
      writes.add(workingTopic);
    }

    if (completePlan && t.task != null) {
      for (final task in tasks) {
        if (task.id == t.task && task.completed == null) {
          writes.add(task.copyWith({'completed': draft.endedIso}));
        }
      }
    }

    if (markCaughtUp && t.topic != null) {
      for (final lesson in lessons) {
        if (lesson.attendance == 'missed' &&
            lesson.topicIds.contains(t.topic!) &&
            !lesson.caughtUpTopicIds.contains(t.topic!)) {
          writes.add(lesson.copyWith({
            'caughtUpTopicIds': [...lesson.caughtUpTopicIds, t.topic!],
          }));
        }
      }
    }
    await _repo?.putBatch(writes);
    activeTimer = null;
    finishDraft = null;
    _stopTicker();
    await _persistTimer();
    notifyListeners();
  }

  Future<void> discardActiveTimer() async {
    activeTimer = null;
    finishDraft = null;
    _stopTicker();
    await _persistTimer();
    notifyListeners();
  }

  // =========================================================================
  // JSON v3 BACKUP EXPORT / IMPORT (Exact parity with web src/backup.ts)
  // =========================================================================

  String exportBackupJson() => BackupPayload(
        version: StudySchema.backupVersion,
        records: records,
      ).encode();

  Future<int> importBackupJson(String rawJson, {bool replace = false}) async {
    final payload = BackupPayload.parse(rawJson);
    if (replace) {
      await _repo?.replaceAll(payload.records);
      return payload.records.length;
    }
    final existingIds = records.map((r) => r.id).toSet();
    final fresh = payload.records.where((r) => !existingIds.contains(r.id)).toList();
    if (fresh.isNotEmpty) await _repo?.putBatch(fresh);
    return fresh.length;
  }

  @override
  void dispose() {
    _stopTicker();
    unawaited(_detachRepository());
    super.dispose();
  }
}

/// InheritedNotifier wrapper to access [WorkspaceController] cleanly anywhere.
class WorkspaceScope extends InheritedNotifier<WorkspaceController> {
  const WorkspaceScope({
    super.key,
    required WorkspaceController controller,
    required super.child,
  }) : super(notifier: controller);

  static WorkspaceController of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<WorkspaceScope>();
    assert(scope != null, 'WorkspaceScope not found in widget tree');
    return scope!.notifier!;
  }
}
