import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import '../models/al_logic.dart';
import '../models/curriculum_analytics.dart';
import '../models/journey_catalog.dart';
import '../models/record_models.dart';
import '../models/timer_models.dart';
import 'class_notification_service.dart';
import 'firebase_config.dart';
import 'live_timer_sync.dart';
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
  static const _prefFinishDraft = 'studyforge-finish-draft';
  static const _prefLocalSignedIn = 'studyforge-local-workspace';
  static const _prefDeviceId = 'studyforge-device-id';

  SharedPreferences? _prefs;
  RecordRepository? _repo;
  StreamSubscription<RepositorySnapshot>? _sub;
  FirestoreLiveTimerSync? _liveTimerSync;
  StreamSubscription<LiveTimerSnapshot?>? _liveTimerSub;
  Timer? _tickTimer;
  bool _disposed = false;
  bool _isForeground = true;
  int _lastRemoteTimerVersion = 0;
  String deviceId = 'android-ephemeral';
  String liveTimerSyncState = 'off'; // 'off' | 'synced' | 'syncing' | 'offline' | 'error'
  String? remoteTimerUpdatedBy;
  String? remoteTimerUpdatedByLabel;
  String? remoteTimerStatus;
  LiveFinishMeta? remoteFinishMeta;
  String? _lastNotifSignature;

  bool get isRemoteFinishedByOther =>
      activeTimer != null &&
      finishDraft == null &&
      remoteTimerStatus == 'finished' &&
      remoteFinishMeta != null &&
      remoteFinishMeta!.sessionId == activeTimer!.id &&
      remoteFinishMeta!.controller != deviceId;

  String get liveTimerBadgeLabel {
    if (mode != WorkspaceMode.cloud || liveTimerSyncState == 'off') {
      return 'Local timer safe';
    }
    if (liveTimerSyncState == 'syncing') return 'Syncing timer';
    if (liveTimerSyncState == 'offline') return 'Offline · local safe';
    if (liveTimerSyncState == 'error') return 'Sync retry · local safe';
    if (activeTimer != null &&
        remoteTimerUpdatedBy != null &&
        remoteTimerUpdatedBy != deviceId &&
        remoteTimerUpdatedByLabel != null) {
      return 'Live from $remoteTimerUpdatedByLabel';
    }
    return 'Synced · live';
  }

  @override
  void notifyListeners() {
    if (_disposed) return;
    super.notifyListeners();
  }

  WorkspaceMode mode = WorkspaceMode.signedOut;
  String username = 'nadula';
  String? uid;
  bool loading = true;
  String? authError;
  bool fromCache = false;
  bool pendingWrites = false;
  int invalidCount = 0;
  String? loadError;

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
    final storedDeviceId = _prefs?.getString(_prefDeviceId);
    if (storedDeviceId != null && storedDeviceId.length >= 4) {
      deviceId = storedDeviceId;
    } else {
      deviceId = 'android-${_uuid.v4().replaceAll('-', '').substring(0, 16)}';
      await _prefs?.setString(_prefDeviceId, deviceId);
    }
    activeTimer = ActiveTimerState.tryDecode(_prefs?.getString(_prefTimer));
    finishDraft = FinishDraft.tryDecode(_prefs?.getString(_prefFinishDraft));
    if (finishDraft != null && activeTimer == null) {
      finishDraft = null;
      await _prefs?.remove(_prefFinishDraft);
    }
    if (activeTimer?.isRunning == true && finishDraft == null) _startTicker();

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
        loadError = snap.loadError;
        _rebuildIndexes();
        notifyListeners();
      },
      onError: (_) {
        fromCache = true;
        notifyListeners();
      },
    );

    if (targetMode == WorkspaceMode.cloud && uid != null) {
      final liveSync = FirestoreLiveTimerSync(uid!);
      _liveTimerSync = liveSync;
      liveTimerSyncState = 'syncing';
      _liveTimerSub = liveSync.watch().listen(
        (remote) {
          if (remote == null) {
            liveTimerSyncState = 'synced';
            notifyListeners();
            return;
          }
          if (remote.hasPendingWrites) {
            liveTimerSyncState = 'syncing';
            notifyListeners();
            return;
          }
          liveTimerSyncState = remote.fromCache ? 'offline' : 'synced';
          if (remote.version <= _lastRemoteTimerVersion) {
            notifyListeners();
            return;
          }
          _lastRemoteTimerVersion = remote.version;
          remoteTimerUpdatedBy = remote.updatedBy;
          remoteTimerUpdatedByLabel = remote.updatedByLabel;
          remoteTimerStatus = remote.status;
          remoteFinishMeta = remote.finishMeta;

          // Echo suppression for writes originated by this device
          if (remote.updatedBy == deviceId) {
            notifyListeners();
            return;
          }

          if (remote.status == 'idle') {
            if (!remote.fromCache) {
              activeTimer = null;
              finishDraft = null;
              _stopTicker();
              unawaited(_persistTimer());
            }
            notifyListeners();
            return;
          }

          final activeMap = remote.active;
          if (activeMap == null) return;
          final remoteSessionId = activeMap['id']?.toString() ?? '';
          // Belt-and-suspenders: ignore stale active state already saved as a session
          if (sessions.any((s) => s.id == remoteSessionId)) {
            return;
          }

          final decoded = decodeLiveActive(
            activeMap,
            serverClockOffsetMs: remote.serverClockOffsetMs,
          );
          activeTimer = decoded;
          if (remote.status == 'finished' && remote.finishMeta != null) {
            _stopTicker();
            if (remote.finishMeta!.controller == deviceId) {
              finishDraft = FinishDraft(
                sessionId: decoded.id,
                startedIso: DateTime.fromMillisecondsSinceEpoch(
                  decoded.startedMs,
                  isUtc: true,
                ).toIso8601String(),
                endedIso: remote.finishMeta!.ended,
                seconds: remote.finishMeta!.seconds,
                pausedSeconds: remote.finishMeta!.paused,
                intervals: decoded.intervals,
              );
            } else {
              finishDraft = null;
            }
          } else {
            finishDraft = null;
            if (decoded.isRunning && _isForeground) {
              _startTicker();
            } else {
              _stopTicker();
            }
          }
          unawaited(_persistTimer());
          notifyListeners();
        },
        onError: (_) {
          liveTimerSyncState = 'error';
          notifyListeners();
        },
      );
    } else {
      liveTimerSyncState = 'off';
    }
  }

  Future<void> _detachRepository() async {
    await _liveTimerSub?.cancel();
    _liveTimerSub = null;
    _liveTimerSync = null;
    remoteTimerUpdatedBy = null;
    remoteTimerUpdatedByLabel = null;
    remoteTimerStatus = null;
    remoteFinishMeta = null;
    _lastRemoteTimerVersion = 0;
    liveTimerSyncState = 'off';
    await _sub?.cancel();
    _sub = null;
    await _repo?.dispose();
    _repo = null;
  }

  List<StudyRecord> plannableSubjects(
    String date, {
    String? includeSubjectId,
  }) =>
      StudySchema.plannableSubjects(
        subjects,
        date,
        includeSubjectId: includeSubjectId,
      );

  void _rebuildIndexes() {
    final al = AlCalculations.alOnly(records);
    final ws = AlCalculations.workspaceOnly(records);
    subjects = AlCalculations.ofKind(al, 'subject');
    if (subjects.isEmpty) {
      subjects = StudySchema.defaultSubjects();
    }
    topics = AlCalculations.ofKind(al, 'topic');
    sessions = AlCalculations.ofKind(ws, 'session');
    lessons = AlCalculations.ofKind(al, 'lesson');
    exams = AlCalculations.ofKind(al, 'exam');
    tasks = AlCalculations.ofKind(ws, 'task');
    blocks = AlCalculations.ofKind(ws, 'block');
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
    final routine = preferences.personalRoutine ?? PersonalRoutine.defaults;
    final notifSig = [
      routine.schoolWeekdays.join(','),
      for (final cm in commitments)
        if (!cm.archived &&
            (cm.data['activity'] == 'tuition' ||
                cm.data['activity'] == 'required-recording'))
          '${cm.id}:${cm.title}:${cm.data['activity']}:${cm.rules}',
    ].join('|');
    if (notifSig != _lastNotifSignature) {
      _lastNotifSignature = notifSig;
      unawaited(ClassNotificationService.instance.syncCommitments(
        commitments,
        routine: routine,
      ));
    }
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
    activeTimer = null;
    finishDraft = null;
    await _persistTimer();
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

    final nextLearning = (outcome == 'Confident' ||
            (outcome == 'Learned' && topic.learning == 'Confident'))
        ? 'Confident'
        : 'Practicing';
    final nowIso = _nowIso();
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
      'created': nowIso,
    });
    final updatedTopic = topic.copyWith({
      'schedule': after.toMap(),
      'revisionSeq': nextSeq,
      'learning': nextLearning,
      'status': nextLearning == 'Confident' ? 'Completed' : nextLearning,
      if (outcome != 'Learned') 'revised': date,
    });
    final writes = <StudyRecord>[review, updatedTopic];
    if (nextLearning != topic.learning) {
      writes.add(StudyRecord({
        'id': _newId(),
        'kind': 'learningEvidence',
        'track': 'al-2028',
        'topicIdentity': topic.id,
        if (topic.curriculumKey != null) 'curriculumKey': topic.curriculumKey,
        'subject': topic.subject,
        'previous': topic.learning,
        'resulting': nextLearning,
        'source': sessionId != null
            ? 'focus'
            : (outcome == 'Learned' ? 'enrollment' : 'studies'),
        'sessionId': ?sessionId,
        'created': nowIso,
      }));
    }
    await _repo?.putBatch(writes);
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
    final rawDates = lesson.data['caughtUpDates'];
    final nextDates = rawDates is Map
        ? rawDates.map((k, v) => MapEntry(k.toString(), v.toString()))
        : <String, String>{};
    if (done) {
      next.add(topicId);
      nextDates[topicId] = today;
    } else {
      next.remove(topicId);
      nextDates.remove(topicId);
    }
    if (kDebugMode) {
      debugPrint(
        '[CatchUpTrace] markTopicCaughtUp lesson=${lesson.id} source=${lesson.source} '
        'date=${lesson.date} topic=$topicId done=$done nextCaughtUp=${next.toList()} '
        'caughtUpDate=${nextDates[topicId]} isLeaf=${topicIndex.leafIds.contains(topicId)}',
      );
    }
    await _repo?.put(lesson.copyWith({
      'caughtUpTopicIds': next.toList(),
      'caughtUpDates': nextDates.isEmpty ? null : nextDates,
    }));
  }

  /// Add a schema-valid planner block (mirrors Web `models.block`).
  Future<StudyRecord> addBlock({
    required String date,
    required int startMinute,
    required int durationMinutes,
    required String title,
    String category = 'study',
    String? subjectId,
    String? notes,
  }) async {
    final safeStart = startMinute.clamp(0, 1439);
    final safeMins = durationMinutes.clamp(1, 1440);
    final rec = StudyRecord({
      'id': _newId(),
      'kind': 'block',
      'track': 'al-2028',
      'date': date,
      'time': ColomboTime.formatMinutesOfDay(safeStart),
      'minutes': safeMins,
      'title': title.trim(),
      'category': category,
      if (category == 'study' && subjectId != null) 'subject': subjectId,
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

  Future<void> updateTask(
    StudyRecord task, {
    required String title,
    String? subjectId,
    Object? topicId = _keepTaskField,
    required String date,
    Object? startMinute = _keepTaskField,
    Object? slotMinutes = _keepTaskField,
    String? purpose,
    String? priority,
    bool? locked,
  }) async {
    final updates = <String, dynamic>{
      'title': title.trim(),
      'date': date,
      'subject': ?subjectId,
      'purpose': ?purpose,
      'priority': ?priority,
      'locked': ?locked,
    };
    final removes = <String>{};
    if (StudySchema.isTemporarySubjectId(subjectId)) {
      removes.add('purpose');
      removes.add('topic');
      updates.remove('purpose');
    }
    if (topicId != _keepTaskField) {
      if (topicId == null) {
        removes.add('topic');
      } else {
        updates['topic'] = topicId;
      }
    }
    if (startMinute != _keepTaskField) {
      if (startMinute == null) {
        removes.add('startMinute');
        removes.add('slotMinutes');
        updates['locked'] = false;
      } else {
        updates['startMinute'] = startMinute;
      }
    }
    if (slotMinutes != _keepTaskField && slotMinutes != null) {
      updates['slotMinutes'] = slotMinutes;
    }
    if (task.date != null && task.date != date) {
      updates['carriedFrom'] = task.date;
    }
    await _repo?.put(task.copyWith(updates, remove: removes));
  }

  static const _keepTaskField = Object();

  Future<void> toggleBlockCompleted(StudyRecord block) async {
    if (block.completed != null) {
      await _repo?.put(block.copyWith({}, remove: {'completed'}));
    } else {
      await _repo?.put(block.copyWith({'completed': _nowIso()}));
    }
  }

  Future<int> rollForwardUnfinishedTasks(String fromDate, String toDate) async {
    final unfinished = tasks
        .where((t) => (t.date ?? today) == fromDate && t.completed == null)
        .toList();
    if (unfinished.isEmpty) return 0;
    final writes = unfinished
        .map((t) => t.copyWith({
              'date': toDate,
              'carriedFrom': fromDate,
              'locked': false,
            }))
        .toList();
    await _repo?.putBatch(writes);
    return writes.length;
  }

  StudyRecord? occurrenceFor(String seriesId, String originalDate) {
    final id = '$seriesId-$originalDate';
    for (final o in occurrences) {
      if (o.id == id) return o;
    }
    return null;
  }

  Future<void> setOccurrenceStatus({
    required String seriesId,
    required String originalDate,
    bool? cancelled,
    String? outcome,
    String? outcomeOn,
  }) async {
    final id = '$seriesId-$originalDate';
    final existing = occurrenceFor(seriesId, originalDate);
    if (existing != null) {
      final updates = <String, dynamic>{};
      final removes = <String>{};
      if (cancelled != null) {
        if (cancelled) {
          updates['cancelled'] = true;
        } else {
          removes.add('cancelled');
        }
      }
      if (outcome != null) {
        if (outcome.isEmpty) {
          removes.add('outcome');
          removes.add('outcomeOn');
        } else {
          updates['outcome'] = outcome;
          updates['outcomeOn'] = outcomeOn ?? originalDate;
        }
      }
      await _repo?.put(existing.copyWith(updates, remove: removes));
    } else {
      final rec = StudyRecord({
        'id': id,
        'kind': 'occurrence',
        'track': 'al-2028',
        'series': seriesId,
        'originalDate': originalDate,
        if (cancelled == true) 'cancelled': true,
        if (outcome != null && outcome.isNotEmpty) ...{
          'outcome': outcome,
          'outcomeOn': outcomeOn ?? originalDate,
        },
        'created': _nowIso(),
      });
      await _repo?.put(rec);
    }
  }

  Future<void> updateMilestone(
    StudyRecord milestone, {
    required String title,
    required String date,
    String? notes,
  }) async {
    final updates = <String, dynamic>{
      'title': title.trim(),
      'date': date,
    };
    final removes = <String>{};
    if (notes == null || notes.trim().isEmpty) {
      removes.add('notes');
    } else {
      updates['notes'] = notes.trim();
    }
    await _repo?.put(milestone.copyWith(updates, remove: removes));
  }

  static const List<String> fixedScheduleIds = [
    'fixed-schedule-physics-mon',
    'fixed-schedule-chem-rec-wed',
    'fixed-schedule-maths-rev-fri',
    'fixed-schedule-physics-main-sun',
    'fixed-schedule-maths-sun',
  ];

  bool get fixedScheduleLoaded {
    final ids = commitments.map((c) => c.id).toSet();
    return fixedScheduleIds.every(ids.contains);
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
    final rawDates = lesson.data['caughtUpDates'];
    final nextDates = rawDates is Map
        ? Map<String, String>.fromEntries(
            rawDates.entries
                .where((e) => nextTopics.contains(e.key.toString()))
                .map((e) => MapEntry(e.key.toString(), e.value.toString())),
          )
        : null;
    final effAttendance = attendance ?? lesson.attendance;
    await _repo?.put(lesson.copyWith({
      'source': source ?? lesson.source,
      'date': date ?? lesson.date,
      'attendance': effAttendance,
      'topicIds': nextTopics,
      'caughtUpTopicIds': nextCaughtUp,
      if (rawDates is Map)
        'caughtUpDates': (nextDates == null || nextDates.isEmpty) ? null : nextDates,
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
    if (kDebugMode) {
      debugPrint(
        '[CatchUpTrace] quickMarkCoverage subj=$subjectId source=$source '
        'attendance=$attendance date=$today topicIds=$topicIds '
        'nonLeaf=${topicIds.where((id) => !topicIndex.leafIds.contains(id)).toList()}',
      );
    }
    await _repo?.put(rec);
  }

  /// Reverts accidental quick-tap coverage for [topicId].
  /// ONLY modifies `quickCoverage: true` records so real multi-topic or
  /// missed-class logs can never be wiped silently by a single tap.
  /// Returns `true` if a quick-coverage entry was reverted, `false` if only
  /// formal lesson logs exist.
  Future<bool> undoQuickCoverage({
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
    final quick =
        matching.where((l) => l.data['quickCoverage'] == true).toList();
    if (quick.isEmpty) return false;
    for (final l in quick) {
      final remaining = l.topicIds.where((id) => id != topicId).toList();
      if (remaining.isEmpty) {
        await deleteRecord(l.id);
      } else {
        await updateLesson(l, topicIds: remaining);
      }
    }
    return true;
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
    final updated = topic.copyWith(
      {'revisionSeq': topic.revisionSeq + 1},
      remove: {'schedule'},
    );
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
    final rawIntervals = latest.data['intervalsUsed'];
    final usedIntervals = rawIntervals is List &&
            StudySchema.isValidIntervals(rawIntervals)
        ? rawIntervals.map((e) => (e as num).toInt()).toList()
        : preferences.intervals;
    final calc = AlCalculations.nextTopicSchedule(
      currentStage: beforeStage,
      outcome: newOutcome,
      reviewedOn: latest.date ?? today,
      intervals: usedIntervals,
    );
    final approvedDue = latest.data['approvedDue']?.toString();
    final nextSeq = topic.revisionSeq + 1;
    final newAfter = TopicSchedule(
      stage: calc.stage,
      enrolled: latest.afterSchedule?.enrolled ?? (latest.date ?? today),
      due: (approvedDue != null && StudySchema.isValidDate(approvedDue))
          ? approvedDue
          : calc.due,
      lastReviewed: latest.date ?? today,
      lastEventId: latest.id,
      cycle: latest.afterSchedule?.cycle ?? latest.sequence,
    );
    final updatedReview = latest.copyWith({
      'outcome': newOutcome,
      'after': newAfter.toMap(),
      'intervalDays': calc.intervalDays,
      'sequence': nextSeq,
      'correctionId': _newId(),
    });
    final updatedTopic = topic.copyWith({
      'schedule': newAfter.toMap(),
      'revisionSeq': nextSeq,
    });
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

  /// Adds the user's fixed weekly class schedule idempotently using stable IDs
  /// so tapping again never creates duplicates. Returns how many were added.
  Future<int> loadFixedWeeklySchedule() async {
    final existingIds = commitments.map((c) => c.id).toSet();
    final now = _nowIso();
    final fromDate = ColomboTime.weekStart(today);

    final entries = <Map<String, dynamic>>[
      {
        'id': 'fixed-schedule-physics-mon',
        'title': 'Physics Class (Non-parallel)',
        'activity': 'tuition',
        'subject': 'al-2028-subject-2',
        'weekday': 1, // Monday
        'startMinute': 19 * 60, // 7:00 PM
        'durationMinutes': 180, // 3h -> 10:00 PM
        'hint': 'Not parallel to school syllabus',
      },
      {
        'id': 'fixed-schedule-chem-rec-wed',
        'title': 'Chemistry Recording',
        'activity': 'required-recording',
        'subject': 'al-2028-subject-3',
        'weekday': 3, // Wednesday
        'startMinute': 15 * 60, // 3:00 PM
        'durationMinutes': 180, // 3h -> 6:00 PM
        'hint': 'Recording of Monday 7–10 PM live class',
      },
      {
        'id': 'fixed-schedule-maths-rev-fri',
        'title': 'Maths Revision Class',
        'activity': 'tuition',
        'subjectGroup': 'combined-maths',
        'weekday': 5, // Friday
        'startMinute': 15 * 60, // 3:00 PM
        'durationMinutes': 180, // 3h -> 6:00 PM
      },
      {
        'id': 'fixed-schedule-physics-main-sun',
        'title': 'Physics Main Class',
        'activity': 'tuition',
        'subject': 'al-2028-subject-2',
        'weekday': 7, // Sunday
        'startMinute': 8 * 60, // 8:00 AM
        'durationMinutes': 240, // 4h -> 12:00 PM
        'hint': 'Parallel to school syllabus',
      },
      {
        'id': 'fixed-schedule-maths-sun',
        'title': 'Maths Class',
        'activity': 'tuition',
        'subjectGroup': 'combined-maths',
        'weekday': 7, // Sunday
        'startMinute': 13 * 60, // 1:00 PM
        'durationMinutes': 270, // 4.5h -> 5:30 PM
      },
    ];

    final writes = <StudyRecord>[];
    for (final e in entries) {
      final id = e['id'] as String;
      if (existingIds.contains(id)) continue;
      final rule = <String, dynamic>{
        'from': fromDate,
        'weekday': e['weekday'],
        'startMinute': e['startMinute'],
        'durationMinutes': e['durationMinutes'],
        'fixed': true,
        if (e['hint'] != null) 'hint': e['hint'],
      };
      writes.add(StudyRecord({
        'id': id,
        'kind': 'commitment',
        'track': 'al-2028',
        'title': e['title'],
        'activity': e['activity'],
        if (e['subjectGroup'] != null)
          'subjectGroup': e['subjectGroup']
        else
          'subject': e['subject'],
        'rules': [rule],
        'createdFromApp': true,
        'created': now,
      }));
    }
    if (writes.isNotEmpty) {
      await _repo?.putBatch(writes);
    }
    return writes.length;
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
    if (records.any((r) => r.id == 'learning-baseline')) return;
    final readyKeys = topics
        .where((t) =>
            !t.archived &&
            t.curriculumKey != null &&
            (t.learning == 'Practicing' || t.learning == 'Confident'))
        .map((t) => t.curriculumKey!)
        .toSet()
        .toList()
      ..sort();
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

  /// Returns the latest non-superseded, non-archived catch-up target
  /// (exact parity with `targetsIn()` in `src/notebook-analytics.ts`).
  StudyRecord? get activeCatchUpTarget {
    final superseded = academicTargets
        .map((t) => t.data['previous']?.toString())
        .whereType<String>()
        .toSet();
    final active = academicTargets
        .where((t) => !t.archived && !superseded.contains(t.id))
        .toList();
    if (active.isEmpty) return null;
    active.sort((a, b) => b.created.compareTo(a.created));
    return active.first;
  }

  /// Appends a new immutable `academicTarget` version strictly matching
  /// `firestore.rules` (create-only, int coverage/buffer, positive hours,
  /// non-empty `scope`, numeric `baselinePeriods`).
  Future<void> saveCatchUpTarget({
    required String title,
    required String deadline,
    required double coveragePercent,
    required double learningHoursPerPeriod,
    required double revisionHoursPerPeriod,
    required double bufferPercent,
    required int revisionRounds,
    String subjectScope = 'all',
  }) async {
    final existing = activeCatchUpTarget;
    final ownerTarget = existing?.data['target']?.toString() ?? _newId();
    // Firestore rules enforce append-only (create-only) on academicTarget!
    // Reusing existing.id causes Firestore to REJECT updates silently/revert.
    final newId = _newId();

    final leaves = topicIndex.leaves.where((t) {
      if (t.archived) return false;
      if (subjectScope == 'all') return true;
      if (subjectScope == 'combined-maths') {
        return t.subject == 'al-2028-subject-0' ||
            t.subject == 'al-2028-subject-1';
      }
      return t.subject == subjectScope;
    }).toList();

    final allocated = CurriculumPeriods.allocateAll(leaves, topicIndex, catalog);
    final scopeList = <Map<String, dynamic>>[];
    final seenKeys = <String>{};
    double baselinePeriods = 0.0;
    for (final t in leaves.take(2000)) {
      final key = t.curriculumKey ?? 'topic/${t.id}';
      if (!seenKeys.add(key)) continue;
      final p = (allocated[t.id] ?? 1.0).clamp(0.001, 610.0);
      scopeList.add({
        'key': key,
        'subject': t.subject ?? 'al-2028-subject-2',
        'periods': p,
      });
      if (t.learning == 'Practicing' || t.learning == 'Confident') {
        baselinePeriods += p;
      }
    }
    if (scopeList.isEmpty) {
      scopeList.add({
        'key': 'nie-al-2028/pending',
        'subject': subjectScope == 'all' || subjectScope == 'combined-maths'
            ? 'al-2028-subject-2'
            : subjectScope,
        'periods': 1.0,
      });
    }

    final startDate = existing?.data['start']?.toString() ?? today;
    var safeDeadline = RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(deadline.trim())
        ? deadline.trim()
        : ColomboTime.shiftDay(startDate, 30);
    if (safeDeadline.compareTo(startDate) < 0) {
      safeDeadline = startDate;
    }

    final trimmedTitle = title.trim().isEmpty ? 'Catch-up target' : title.trim();
    final rec = StudyRecord({
      'id': newId,
      'kind': 'academicTarget',
      'track': 'al-2028',
      'created': _nowIso(),
      'target': ownerTarget,
      if (existing != null) 'previous': existing.id,
      'title': trimmedTitle.substring(0, math.min(200, trimmedTitle.length)),
      'start': startDate,
      'deadline': safeDeadline,
      'subjectScope': subjectScope,
      'curriculumScope': existing?.data['curriculumScope']?.toString() ?? 't1t2',
      'curriculumVersion':
          existing?.data['curriculumVersion']?.toString() ?? 'nie-al-2028',
      'weightVersion': CurriculumPeriods.weightVersion,
      'scope': scopeList,
      'coverage': coveragePercent.round().clamp(1, 100),
      'rounds': revisionRounds.clamp(0, 3),
      'baselinePeriods': baselinePeriods,
      'learningHours': learningHoursPerPeriod.clamp(0.05, 24.0),
      'revisionHours': revisionHoursPerPeriod.clamp(0.05, 24.0),
      'buffer': bufferPercent.round().clamp(0, 100),
      'observationDays': ((existing?.data['observationDays'] as num?)?.toInt() ?? 28)
          .clamp(7, 90),
      'overrides': true,
      'archived': false,
    });
    await _repo?.put(rec);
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
  // FOCUS TIMER ENGINE (Persisted locally + event-driven cloud timestamp sync)
  // =========================================================================

  /// Pause the 1-second UI ticker when backgrounded to minimize battery use;
  /// on resume, elapsed time is recalculated instantaneously from `runningSinceMs`.
  void setForeground(bool foreground) {
    _isForeground = foreground;
    if (!foreground) {
      _stopTicker();
      return;
    }
    if (activeTimer?.isRunning == true && finishDraft == null) {
      _startTicker();
    }
    notifyListeners();
  }

  void _pushLiveTimer({
    String? status,
    ActiveTimerState? active,
    bool overrideActive = false,
    LiveFinishMeta? finishMeta,
    bool overrideFinishMeta = false,
    bool Function(LiveTimerSnapshot? current)? skipIf,
  }) {
    final sync = _liveTimerSync;
    if (sync == null || mode != WorkspaceMode.cloud) return;
    final nextActive = overrideActive ? active : activeTimer;
    final nextStatus = status ??
        (nextActive == null
            ? 'idle'
            : finishDraft != null
                ? 'finished'
                : nextActive.isRunning
                    ? 'running'
                    : 'paused');
    final nextFinishMeta = overrideFinishMeta
        ? finishMeta
        : (nextStatus == 'finished' && nextActive != null && finishDraft != null)
            ? LiveFinishMeta(
                sessionId: nextActive.id,
                ended: finishDraft!.endedIso,
                seconds: finishDraft!.seconds,
                paused: finishDraft!.pausedSeconds,
                controller: deviceId,
              )
            : null;
    liveTimerSyncState = 'syncing';
    notifyListeners();
    unawaited(
      sync
          .pushTransition(
            deviceId: deviceId,
            status: nextStatus,
            active: nextActive,
            finishMeta: nextFinishMeta,
            skipIf: skipIf,
          )
          .then((version) {
        if (version != null) {
          if (version > _lastRemoteTimerVersion) {
            _lastRemoteTimerVersion = version;
          }
          remoteTimerUpdatedBy = deviceId;
          remoteTimerUpdatedByLabel = 'Android';
          remoteTimerStatus = nextStatus;
          remoteFinishMeta = nextFinishMeta;
        }
        liveTimerSyncState = 'synced';
        notifyListeners();
      }).catchError((_) {
        liveTimerSyncState = 'offline';
        notifyListeners();
      }),
    );
  }

  Future<void> takeOverRemoteFinish() async {
    final t = activeTimer;
    final meta = remoteFinishMeta;
    if (t == null || meta == null || t.id != meta.sessionId) return;
    finishDraft = FinishDraft(
      sessionId: meta.sessionId,
      startedIso:
          DateTime.fromMillisecondsSinceEpoch(t.startedMs, isUtc: true)
              .toIso8601String(),
      endedIso: meta.ended,
      seconds: meta.seconds,
      pausedSeconds: meta.paused,
      intervals: t.intervals,
    );
    await _persistTimer();
    _pushLiveTimer(
      status: 'finished',
      active: t,
      overrideActive: true,
      finishMeta: LiveFinishMeta(
        sessionId: meta.sessionId,
        ended: meta.ended,
        seconds: meta.seconds,
        paused: meta.paused,
        controller: deviceId,
      ),
      overrideFinishMeta: true,
    );
    notifyListeners();
  }

  void _startTicker() {
    _tickTimer?.cancel();
    if (!_isForeground) return;
    _tickTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      final t = activeTimer;
      if (t != null && t.isRunning && t.isComplete()) {
        final paused = t.pause();
        activeTimer = paused;
        _stopTicker();
        unawaited(_persistTimer());
        _pushLiveTimer(
          status: 'paused',
          active: paused,
          overrideActive: true,
          finishMeta: null,
          overrideFinishMeta: true,
          skipIf: (cur) =>
              cur?.active?['id']?.toString() == paused.id &&
              cur?.status == 'paused',
        );
      }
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
    if (finishDraft == null) {
      await _prefs?.remove(_prefFinishDraft);
    } else {
      await _prefs?.setString(_prefFinishDraft, finishDraft!.encode());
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
    _pushLiveTimer(status: 'running', finishMeta: null, overrideFinishMeta: true);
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
    _pushLiveTimer(finishMeta: null, overrideFinishMeta: true);
    notifyListeners();
  }

  Future<void> switchTimerMode(FocusMode nextMode) async {
    final t = activeTimer;
    if (t == null) return;
    activeTimer = t.switchMode(nextMode);
    await _persistTimer();
    _pushLiveTimer();
    notifyListeners();
  }

  Future<void> updateActiveTimerContext({
    String? subjectId,
    Object? topicId = _keepCtx,
    Object? topicTitle = _keepCtx,
    String? purpose,
  }) async {
    final t = activeTimer;
    if (t == null) return;
    final nextSubject = subjectId ?? t.subject;
    final nextTopic = topicId == _keepCtx ? t.topic : topicId as String?;
    final contextChanged = nextSubject != t.subject || nextTopic != t.topic;
    activeTimer = ActiveTimerState(
      id: t.id,
      subject: nextSubject,
      topic: nextTopic,
      topicTitle:
          topicTitle == _keepCtx ? t.topicTitle : topicTitle as String?,
      // Clear stale task link if user switched subject or topic mid-session.
      task: contextChanged ? null : t.task,
      purpose: purpose ?? t.purpose,
      work: t.work,
      mode: t.mode,
      focusMinutes: t.focusMinutes,
      restMinutes: t.restMinutes,
      startedMs: t.startedMs,
      accumulatedMs: t.accumulatedMs,
      pausedMs: t.pausedMs,
      phase: t.phase,
      roundStartMs: t.roundStartMs,
      runningSinceMs: t.runningSinceMs,
      pausedSinceMs: t.pausedSinceMs,
      intervals: t.intervals,
    );
    await _persistTimer();
    _pushLiveTimer();
    notifyListeners();
  }

  static const _keepCtx = Object();

  Future<void> extendTimer(int minutes) async {
    final t = activeTimer;
    if (t == null) return;
    final next = t.extendMinutes(minutes);
    activeTimer = next.isRunning ? next : next.resume();
    await _persistTimer();
    _startTicker();
    _pushLiveTimer(status: 'running', finishMeta: null, overrideFinishMeta: true);
    notifyListeners();
  }

  Future<void> startTimerPhase(String phase) async {
    final t = activeTimer;
    if (t == null) return;
    finishDraft = null;
    activeTimer = t.switchPhase(phase);
    await _persistTimer();
    _startTicker();
    _pushLiveTimer(status: 'running', finishMeta: null, overrideFinishMeta: true);
    notifyListeners();
  }

  Future<void> resumeFromFinishDraft() async {
    final t = activeTimer;
    if (t == null) return;
    finishDraft = null;
    activeTimer = t.isRunning ? t : t.resume();
    await _persistTimer();
    _startTicker();
    _pushLiveTimer(status: 'running', finishMeta: null, overrideFinishMeta: true);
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
      intervals: paused.intervals,
    );
    await _persistTimer();
    _pushLiveTimer(status: 'finished');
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

    final isTempSubject = StudySchema.isTemporarySubjectId(t.subject);
    final effectivePurpose = isTempSubject
        ? null
        : (reviewOutcome != null && reviewOutcome != 'Learned')
            ? 'Revising'
            : t.purpose;
    final topic =
        !isTempSubject && t.topic != null ? topicIndex.byId[t.topic!] : null;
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
      if (!isTempSubject && t.topic != null) 'topic': t.topic,
      if (t.task != null) 'task': t.task,
      'started': draft.startedIso,
      'ended': draft.endedIso,
      'seconds': draft.seconds,
      'paused': draft.pausedSeconds,
      'mode': focusModeLabel(t.mode),
      if (effectivePurpose != null && effectivePurpose.isNotEmpty)
        'purpose': effectivePurpose,
      'classification': 'independent-study',
      if (draft.intervals.isNotEmpty)
        'intervals': draft.intervals.map((i) => i.toIsoJson()).toList(),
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
      final reviewLearning = (reviewOutcome == 'Confident' ||
              (reviewOutcome == 'Learned' && workingTopic.learning == 'Confident'))
          ? 'Confident'
          : 'Practicing';
      workingTopic = workingTopic.copyWith({
        'schedule': after.toMap(),
        'revisionSeq': nextSeq,
        'learning': learningUpdate ?? reviewLearning,
        'status': (learningUpdate ?? reviewLearning) == 'Confident'
            ? 'Completed'
            : (learningUpdate ?? reviewLearning),
        if (reviewOutcome != 'Learned') 'revised': date,
      });
      if (learningUpdate == null && reviewLearning != topic.learning) {
        writes.add(StudyRecord({
          'id': _newId(),
          'kind': 'learningEvidence',
          'track': 'al-2028',
          'topicIdentity': workingTopic.id,
          if (workingTopic.curriculumKey != null)
            'curriculumKey': workingTopic.curriculumKey,
          'subject': workingTopic.subject,
          'previous': topic.learning,
          'resulting': reviewLearning,
          'source': 'focus',
          'sessionId': draft.sessionId,
          'created': draft.endedIso,
        }));
      }
    }

    if (workingTopic != null &&
        learningUpdate != null &&
        learningUpdate != (topic?.learning ?? workingTopic.learning) &&
        StudySchema.learningStates.contains(learningUpdate)) {
      final prev = topic?.learning ?? workingTopic.learning;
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

    if (markCaughtUp && !isTempSubject && t.topic != null) {
      final caughtDate = ColomboTime.dayKey(DateTime.parse(draft.endedIso));
      for (final lesson in lessons) {
        if (lesson.attendance == 'missed' &&
            lesson.topicIds.contains(t.topic!) &&
            !lesson.caughtUpTopicIds.contains(t.topic!)) {
          final rawDates = lesson.data['caughtUpDates'];
          final nextDates = rawDates is Map
              ? rawDates.map((k, v) => MapEntry(k.toString(), v.toString()))
              : <String, String>{};
          nextDates[t.topic!] = caughtDate;
          writes.add(lesson.copyWith({
            'caughtUpTopicIds': [...lesson.caughtUpTopicIds, t.topic!],
            'caughtUpDates': nextDates,
          }));
        }
      }
    }
    await _repo?.putBatch(writes);
    activeTimer = null;
    finishDraft = null;
    _stopTicker();
    await _persistTimer();
    _pushLiveTimer(
      status: 'idle',
      active: null,
      overrideActive: true,
      finishMeta: null,
      overrideFinishMeta: true,
    );
    notifyListeners();
  }

  Future<void> discardActiveTimer() async {
    activeTimer = null;
    finishDraft = null;
    _stopTicker();
    await _persistTimer();
    _pushLiveTimer(
      status: 'idle',
      active: null,
      overrideActive: true,
      finishMeta: null,
      overrideFinishMeta: true,
    );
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
    if (utf8.encode(rawJson).length > 30000000) {
      throw const FormatException('Backup exceeds the 30 MB limit.');
    }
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
    _disposed = true;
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
