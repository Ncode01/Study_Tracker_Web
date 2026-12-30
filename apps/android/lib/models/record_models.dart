import 'dart:convert';

/// Canonical constants mirroring `src/domain.ts` and `shared/schema/contract.json`.
class StudySchema {
  static const int backupVersion = 3;
  static const String timezone = 'Asia/Colombo';
  static const Duration colomboOffset = Duration(hours: 5, minutes: 30);

  static const List<String> tracks = ['al-2028', 'ai-olympiads'];
  static const List<int> defaultIntervals = [1, 3, 7, 14, 30, 60, 90];
  static const int maxReviewIntervalDays = 365;

  static const List<String> defaultSubjectTitles = [
    'Pure Mathematics',
    'Applied Mathematics',
    'Physics',
    'Chemistry',
  ];

  static const List<String> learningStates = [
    'Not started',
    'Learning',
    'Practicing',
    'Confident',
  ];

  static const List<String> reviewOutcomes = [
    'Forgot',
    'Struggled',
    'Confident',
  ];

  static const List<String> purposes = [
    'Learning',
    'Practicing',
    'Revising',
  ];

  static const List<String> papers = [
    'Class weekly paper',
    'School term test',
    'Class term test',
  ];

  static const List<String> terms = ['Term 1', 'Term 2', 'Term 3'];

  static const List<String> dayTypes = [
    'school',
    'absent',
    'holiday',
    'free',
    'rest',
    'custom',
  ];

  static const List<String> studyClassifications = [
    'independent-study',
    'formal-class',
    'supervised-paper',
    'logistics',
  ];

  static const List<String> categories = [
    'study',
    'school',
    'tuition',
    'commute',
    'meal',
    'rest',
    'personal',
    'sleep',
  ];

  static const List<String> attendanceStates = [
    'attended',
    'missed',
    'unknown',
  ];

  static const List<String> scopeStatuses = [
    'unknown',
    'tentative',
    'confirmed',
  ];

  static const List<String> topicReviewOutcomes = [
    'Learned',
    'Forgot',
    'Struggled',
    'Confident',
  ];

  static const Set<String> allKinds = {
    'subject',
    'topic',
    'session',
    'task',
    'block',
    'event',
    'assessment',
    'problem',
    'attempt',
    'mistake',
    'retest',
    'note',
    'deck',
    'card',
    'review',
    'goal',
    'lesson',
    'exam',
    'topicReview',
    'plannerDay',
    'milestone',
    'preferences',
    'commitment',
    'occurrence',
    'learningEvidence',
    'learningBaseline',
    'academicTarget',
  };

  static final RegExp _idRegex = RegExp(r'^[a-zA-Z0-9_-]{1,100}$');
  static final RegExp _dateRegex = RegExp(r'^[0-9]{4}-[0-9]{2}-[0-9]{2}$');
  static final RegExp _timeRegex = RegExp(r'^([01][0-9]|2[0-3]):[0-5][0-9]$');

  static bool isValidId(Object? value) =>
      value is String && _idRegex.hasMatch(value);

  static bool isValidDate(Object? value) =>
      value is String && _dateRegex.hasMatch(value);

  static bool isValidTime(Object? value) =>
      value is String && _timeRegex.hasMatch(value);

  static bool isValidIntervals(Object? value) {
    if (value is! List || value.length != 7) return false;
    final ints = <int>[];
    for (final v in value) {
      if (v is! int || v < 1 || v > maxReviewIntervalDays) return false;
      ints.add(v);
    }
    if (ints[0] != 1) return false;
    for (var i = 1; i < ints.length; i++) {
      if (ints[i] <= ints[i - 1]) return false;
    }
    return true;
  }

  static const String aiOlympiadSubjectId = 'al-2028-temp-ai-olympiad';
  static const String aiOlympiadUntil = '2027-01-24';
  static const Set<String> temporarySubjectIds = {aiOlympiadSubjectId};
  static const Set<String> tempWorkKinds = {'subject', 'task', 'block', 'session'};

  static bool isTemporarySubjectId(String? id) =>
      id != null && temporarySubjectIds.contains(id);

  static bool isSubjectActiveOn(StudyRecord subject, String date) {
    final until = subject.until;
    return until == null || date.compareTo(until) <= 0;
  }

  static List<StudyRecord> temporarySubjects() => [
        StudyRecord({
          'id': aiOlympiadSubjectId,
          'kind': 'subject',
          'track': 'al-2028',
          'title': 'AI Olympiad',
          'created': '2026-12-29T00:00:00.000Z',
          'temporary': true,
          'until': aiOlympiadUntil,
        }),
      ];

  /// Active temporary subject work item (never syllabus/catch-up/reviews).
  static bool isTempSubjectWorkItem(StudyRecord r) {
    if (r.track != 'al-2028' || !tempWorkKinds.contains(r.kind)) return false;
    return r.kind == 'subject'
        ? isTemporarySubjectId(r.id)
        : isTemporarySubjectId(r.subject);
  }

  static List<StudyRecord> defaultSubjects() => List.generate(
        defaultSubjectTitles.length,
        (i) => StudyRecord({
          'id': 'al-2028-subject-$i',
          'kind': 'subject',
          'track': 'al-2028',
          'title': defaultSubjectTitles[i],
          'created': '2000-01-01T00:00:00.000Z',
        }),
      );

  static Set<String> get alSubjectIds =>
      defaultSubjects().map((s) => s.id).toSet();

  /// Subjects available for planning/focus on [date] (A/L subjects + active temporary subjects).
  static List<StudyRecord> plannableSubjects(
    List<StudyRecord> alSubjects,
    String date, {
    String? includeSubjectId,
  }) {
    final existingIds = alSubjects.map((s) => s.id).toSet();
    final extras = temporarySubjects().where(
      (s) =>
          !existingIds.contains(s.id) &&
          (isSubjectActiveOn(s, date) || s.id == includeSubjectId),
    );
    return [...alSubjects, ...extras];
  }

  static StudyRecord defaultPreferences() => StudyRecord({
        'id': 'al-preferences',
        'kind': 'preferences',
        'track': 'al-2028',
        'created': '2000-01-01T00:00:00.000Z',
        'dailyTargetMinutes': 0,
        'reviewBudgetMinutes': 60,
        'reviewEstimateMinutes': 10,
        'intervals': List<int>.from(defaultIntervals),
        'tuitionEnabled': <String, dynamic>{},
      });
}

/// Spaced repetition schedule matching `scheduleSchema` in `src/domain.ts`.
class TopicSchedule {
  const TopicSchedule({
    required this.stage,
    required this.due,
    required this.enrolled,
    required this.lastEventId,
    this.cycle,
    this.lastReviewed,
  });

  final int stage;
  final String due;
  final String enrolled;
  final String lastEventId;
  final int? cycle;
  final String? lastReviewed;

  factory TopicSchedule.fromMap(Map<String, dynamic> map) => TopicSchedule(
        stage: (map['stage'] as num).toInt(),
        due: map['due'] as String,
        enrolled: map['enrolled'] as String,
        lastEventId: map['lastEventId'] as String,
        cycle: (map['cycle'] as num?)?.toInt(),
        lastReviewed: map['lastReviewed'] as String?,
      );

  Map<String, dynamic> toMap() => {
        'stage': stage,
        'due': due,
        'enrolled': enrolled,
        'lastEventId': lastEventId,
        if (cycle != null) 'cycle': cycle,
        if (lastReviewed != null) 'lastReviewed': lastReviewed,
      };
}

/// Personal daily study window matching `personalRoutineSchema` in `src/domain.ts`.
class PersonalRoutine {
  const PersonalRoutine({
    required this.schoolWeekdays,
    required this.wakeMinute,
    required this.leaveMinute,
    required this.returnMinute,
    required this.schoolStudyStartMinute,
    required this.schoolStudyEndMinute,
    required this.bedtimeMinute,
    this.nonSchoolStudyStartMinute,
    this.nonSchoolStudyEndMinute,
  });

  final List<int> schoolWeekdays;
  final int wakeMinute;
  final int leaveMinute;
  final int returnMinute;
  final int schoolStudyStartMinute;
  final int schoolStudyEndMinute;
  final int bedtimeMinute;
  final int? nonSchoolStudyStartMinute;
  final int? nonSchoolStudyEndMinute;

  static const defaults = PersonalRoutine(
    schoolWeekdays: [1, 2, 3, 4, 5],
    wakeMinute: 300, // 05:00
    leaveMinute: 360, // 06:00
    returnMinute: 900, // 15:00
    schoolStudyStartMinute: 960, // 16:00
    schoolStudyEndMinute: 1320, // 22:00
    bedtimeMinute: 1320, // 22:00
  );

  factory PersonalRoutine.fromMap(Map<String, dynamic> map) => PersonalRoutine(
        schoolWeekdays: ((map['schoolWeekdays'] as List?) ?? [1, 2, 3, 4, 5])
            .map((e) => (e as num).toInt())
            .toList(),
        wakeMinute: (map['wakeMinute'] as num).toInt(),
        leaveMinute: (map['leaveMinute'] as num).toInt(),
        returnMinute: (map['returnMinute'] as num).toInt(),
        schoolStudyStartMinute: (map['schoolStudyStartMinute'] as num).toInt(),
        schoolStudyEndMinute: (map['schoolStudyEndMinute'] as num).toInt(),
        bedtimeMinute: (map['bedtimeMinute'] as num).toInt(),
        nonSchoolStudyStartMinute:
            (map['nonSchoolStudyStartMinute'] as num?)?.toInt(),
        nonSchoolStudyEndMinute:
            (map['nonSchoolStudyEndMinute'] as num?)?.toInt(),
      );

  Map<String, dynamic> toMap() => {
        'schoolWeekdays': schoolWeekdays,
        'wakeMinute': wakeMinute,
        'leaveMinute': leaveMinute,
        'returnMinute': returnMinute,
        'schoolStudyStartMinute': schoolStudyStartMinute,
        'schoolStudyEndMinute': schoolStudyEndMinute,
        'bedtimeMinute': bedtimeMinute,
        if (nonSchoolStudyStartMinute != null)
          'nonSchoolStudyStartMinute': nonSchoolStudyStartMinute,
        if (nonSchoolStudyEndMinute != null)
          'nonSchoolStudyEndMinute': nonSchoolStudyEndMinute,
      };
}

/// Lossless canonical wrapper around any of the 27 Firestore record kinds in
/// `users/{uid}/records/{recordId}`. Preserves every field across web/mobile
/// round-trips while exposing strongly-typed getters and strict validation.
class StudyRecord {
  StudyRecord(Map<String, dynamic> raw)
      : data = Map<String, dynamic>.unmodifiable(_deepCopyMap(raw));

  final Map<String, dynamic> data;

  String get id => data['id'] as String;
  String get kind => data['kind'] as String;
  String get track => data['track'] as String;
  String get created => data['created'] as String;

  String? get title => data['title'] as String?;
  String? get subject => data['subject'] as String?;
  String? get topic => data['topic'] as String?;
  String? get parent => data['parent'] as String?;
  String? get date => data['date'] as String?;
  String? get time => data['time'] as String?;
  String? get notes => data['notes'] as String?;
  String? get note => data['note'] as String?;
  String? get studyNote => data['studyNote'] as String?;
  String? get practiceReference => data['practiceReference'] as String?;
  String? get curriculumKey => data['curriculumKey'] as String?;
  String? get purpose => data['purpose'] as String?;
  String? get completed => data['completed'] as String?;
  bool get archived => data['archived'] == true;

  // Topic fields
  String get status => (data['status'] as String?) ?? 'Not started';
  String get mastery => (data['mastery'] as String?) ?? 'Untested';
  String get difficulty => (data['difficulty'] as String?) ?? 'Medium';
  int get order => (data['order'] as num?)?.toInt() ?? 0;
  String? get learningRaw => data['learning'] as String?;
  String get learning {
    if (learningRaw != null) return learningRaw!;
    if (status == 'Not started' || status == 'Learning') return status;
    return (status == 'Completed' && mastery == 'Strong')
        ? 'Confident'
        : 'Practicing';
  }

  int get revisionSeq => (data['revisionSeq'] as num?)?.toInt() ?? 0;
  int? get reviewMinutes => (data['reviewMinutes'] as num?)?.toInt();
  TopicSchedule? get schedule => data['schedule'] is Map
      ? TopicSchedule.fromMap(Map<String, dynamic>.from(data['schedule'] as Map))
      : null;
  int get revisionCycle => schedule?.cycle ?? revisionSeq;

  List<String> get topicIds => _stringList(data['topicIds']);
  List<String> get caughtUpTopicIds => _stringList(data['caughtUpTopicIds']);
  List<String> get prerequisiteIds => _stringList(data['prerequisiteIds']);

  // Session fields
  String? get started => data['started'] as String?;
  String? get ended => data['ended'] as String?;
  int get seconds => (data['seconds'] as num?)?.toInt() ?? 0;
  int get paused => (data['paused'] as num?)?.toInt() ?? 0;
  String get mode => (data['mode'] as String?) ?? 'Stopwatch';
  String get classification =>
      (data['classification'] as String?) ?? 'independent-study';
  String? get reviewId => data['reviewId'] as String?;
  Map<String, dynamic>? get work =>
      data['work'] is Map ? Map<String, dynamic>.from(data['work'] as Map) : null;

  // Task / Planner fields
  bool get isTemporary => data['temporary'] == true;
  String? get until => data['until'] as String?;
  int? get startMinute => (data['startMinute'] as num?)?.toInt();
  int? get slotMinutes => (data['slotMinutes'] as num?)?.toInt();
  int? get minutes => (data['minutes'] as num?)?.toInt();
  int? get durationMinutes => (data['durationMinutes'] as num?)?.toInt();
  bool get locked => data['locked'] == true;
  String get priority => (data['priority'] as String?) ?? 'Normal';
  String? get assessmentRef => data['assessment'] as String?;
  String? get retestOf => data['retestOf'] as String?;
  int? get taskRevisionCycle => (data['revisionCycle'] as num?)?.toInt();

  // Lesson fields
  String get source => (data['source'] as String?) ?? 'school';
  String get attendance => (data['attendance'] as String?) ?? 'unknown';
  String? get recoveryDismissedOn => data['recoveryDismissedOn'] as String?;
  String? get occurrenceRef => data['occurrence'] as String?;

  // Exam fields
  String get scopeStatus => (data['scopeStatus'] as String?) ?? 'unknown';
  String? get dateStatus => data['dateStatus'] as String?;

  // Assessment fields
  String? get paper => data['paper'] as String?;
  String? get term => data['term'] as String?;
  double? get score => (data['score'] as num?)?.toDouble();
  double? get maximum => (data['maximum'] as num?)?.toDouble();
  Map<String, dynamic>? get correction => data['correction'] is Map
      ? Map<String, dynamic>.from(data['correction'] as Map)
      : null;

  // Review fields
  String? get outcome => data['outcome'] as String?;
  int get sequence => (data['sequence'] as num?)?.toInt() ?? 0;
  int get intervalDays => (data['intervalDays'] as num?)?.toInt() ?? 1;
  String? get approvedDue => data['approvedDue'] as String?;
  String? get correctionId => data['correctionId'] as String?;
  TopicSchedule? get afterSchedule => data['after'] is Map
      ? TopicSchedule.fromMap(Map<String, dynamic>.from(data['after'] as Map))
      : null;
  TopicSchedule? get beforeSchedule => data['before'] is Map
      ? TopicSchedule.fromMap(Map<String, dynamic>.from(data['before'] as Map))
      : null;

  // Preferences fields
  int get dailyTargetMinutes => (data['dailyTargetMinutes'] as num?)?.toInt() ?? 0;
  int get reviewBudgetMinutes =>
      (data['reviewBudgetMinutes'] as num?)?.toInt() ?? 60;
  int get reviewEstimateMinutes =>
      (data['reviewEstimateMinutes'] as num?)?.toInt() ?? 10;
  List<int> get intervals => data['intervals'] is List
      ? (data['intervals'] as List).map((e) => (e as num).toInt()).toList()
      : List<int>.from(StudySchema.defaultIntervals);
  Map<String, bool> get tuitionEnabled => data['tuitionEnabled'] is Map
      ? (data['tuitionEnabled'] as Map)
          .map((k, v) => MapEntry(k.toString(), v == true))
      : <String, bool>{};
  PersonalRoutine? get personalRoutine => data['personalRoutine'] is Map
      ? PersonalRoutine.fromMap(
          Map<String, dynamic>.from(data['personalRoutine'] as Map))
      : null;
  Map<String, String> get dayOverrides => data['dayOverrides'] is Map
      ? (data['dayOverrides'] as Map)
          .map((k, v) => MapEntry(k.toString(), v.toString()))
      : <String, String>{};

  // Block fields
  String? get category => data['category'] as String?;
  String? get blockTask => data['task'] as String?;

  // Commitment / occurrence fields
  String? get activity => data['activity'] as String?;
  String? get subjectGroup => data['subjectGroup'] as String?;
  List<Map<String, dynamic>> get rules => data['rules'] is List
      ? (data['rules'] as List)
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList()
      : const [];
  String? get seriesRef => data['series'] as String?;
  String? get originalDate => data['originalDate'] as String?;
  bool get cancelled => data['cancelled'] == true;
  String? get outcomeOn => data['outcomeOn'] as String?;
  int? get actualMinutes => (data['actualMinutes'] as num?)?.toInt();

  StudyRecord copyWith(Map<String, dynamic> patch, {Set<String> remove = const {}}) {
    final next = _deepCopyMap(data);
    for (final key in remove) {
      next.remove(key);
    }
    patch.forEach((key, value) {
      if (value == null) {
        next.remove(key);
      } else {
        next[key] = _deepCopyValue(value);
      }
    });
    return StudyRecord(next);
  }

  Map<String, dynamic> toJson() => _deepCopyMap(data);

  static StudyRecord? tryParse(Map<String, dynamic> raw, {String? expectedId}) {
    final id = raw['id'];
    final kind = raw['kind'];
    final track = raw['track'];
    final created = raw['created'];
    if (!StudySchema.isValidId(id)) return null;
    if (expectedId != null && id != expectedId) return null;
    if (kind is! String || !StudySchema.allKinds.contains(kind)) return null;
    if (track is! String || !StudySchema.tracks.contains(track)) return null;
    if (created is! String || DateTime.tryParse(created) == null) return null;

    // Kind-specific structural validation matching firestore.rules
    if (kind == 'topic') {
      if (!StudySchema.isValidId(raw['subject'])) return null;
      if (raw['title'] is! String || (raw['title'] as String).trim().isEmpty) {
        return null;
      }
      if (raw['learning'] != null &&
          !StudySchema.learningStates.contains(raw['learning'])) {
        return null;
      }
    }
    if (kind == 'session') {
      if (!StudySchema.isValidId(raw['subject'])) return null;
      if (raw['seconds'] is! int || (raw['seconds'] as int) <= 0) return null;
      if (raw['started'] is! String || raw['ended'] is! String) return null;
    }
    if (kind == 'block') {
      if (!StudySchema.isValidDate(raw['date'])) return null;
      if (raw['title'] is! String || (raw['title'] as String).trim().isEmpty) {
        return null;
      }
      final time = raw['time'];
      if (time is! String || !RegExp(r'^([01]\d|2[0-3]):[0-5]\d$').hasMatch(time)) {
        return null;
      }
      final mins = raw['minutes'];
      if (mins is! int || mins < 1 || mins > 1440) return null;
      final cat = raw['category'];
      if (cat != null && !StudySchema.categories.contains(cat)) return null;
      if (cat != null && cat != 'study') {
        if (raw['subject'] != null || raw['topic'] != null || raw['task'] != null) {
          return null;
        }
      }
    }
    if (kind == 'lesson') {
      if (!StudySchema.isValidId(raw['subject'])) return null;
      if (!StudySchema.isValidDate(raw['date'])) return null;
      if (raw['source'] != 'school' && raw['source'] != 'tuition') return null;
      final att = raw['attendance'];
      if (!StudySchema.attendanceStates.contains(att)) return null;
      final tIds = raw['topicIds'];
      final cIds = raw['caughtUpTopicIds'];
      if (tIds is List && cIds is List) {
        final tSet = tIds.map((e) => e.toString()).toSet();
        if (cIds.any((e) => !tSet.contains(e.toString()))) return null;
      }
    }
    if (kind == 'preferences') {
      if (id != 'al-preferences') return null;
      if (!StudySchema.isValidIntervals(raw['intervals'])) return null;
    }
    if (kind == 'exam') {
      if (!StudySchema.isValidId(raw['subject'])) return null;
      if (raw['title'] is! String || (raw['title'] as String).trim().isEmpty) {
        return null;
      }
      if (raw['scopeStatus'] != null &&
          !StudySchema.scopeStatuses.contains(raw['scopeStatus'])) {
        return null;
      }
      if (raw['date'] != null && !StudySchema.isValidDate(raw['date'])) {
        return null;
      }
    }
    if (kind == 'topicReview') {
      if (!StudySchema.isValidId(raw['subject']) ||
          !StudySchema.isValidId(raw['topic']) ||
          !StudySchema.isValidDate(raw['date'])) {
        return null;
      }
      if (!StudySchema.topicReviewOutcomes.contains(raw['outcome'])) return null;
      if (raw['sequence'] is! int || (raw['sequence'] as int) < 1) return null;
      if (raw['after'] is! Map) return null;
    }
    if (kind == 'plannerDay') {
      if (!StudySchema.isValidDate(raw['date']) ||
          id != 'planner-day-${raw['date']}') {
        return null;
      }
      final s = raw['startMinute'];
      final e = raw['endMinute'];
      if (s is! int || e is! int || s < 0 || e > 1440 || e <= s) return null;
    }
    if (kind == 'academicTarget') {
      final start = raw['start'];
      final deadline = raw['deadline'];
      if (!StudySchema.isValidDate(start) || !StudySchema.isValidDate(deadline)) {
        return null;
      }
      if ((start as String).compareTo(deadline as String) > 0) return null;
      final scope = raw['scope'];
      if (scope is! List || scope.isEmpty) return null;
    }
    if (kind == 'learningBaseline') {
      if (id != 'learning-baseline') return null;
      if (raw['ready'] is! List) return null;
    }
    if (kind == 'learningEvidence') {
      if (!StudySchema.isValidId(raw['topicIdentity']) ||
          !StudySchema.isValidId(raw['subject'])) {
        return null;
      }
      if (!StudySchema.learningStates.contains(raw['previous']) ||
          !StudySchema.learningStates.contains(raw['resulting'])) {
        return null;
      }
    }
    return StudyRecord(raw);
  }

  String canonicalJson() => jsonEncode(_deepCopyMap(data));

  static List<String> _stringList(Object? value) =>
      value is List ? value.map((e) => e.toString()).toList() : const [];

  static Map<String, dynamic> _deepCopyMap(Map<dynamic, dynamic> map) =>
      map.map((key, value) => MapEntry(key.toString(), _deepCopyValue(value)));

  static dynamic _deepCopyValue(dynamic value) {
    if (value is Map) return _deepCopyMap(value);
    if (value is List) return value.map(_deepCopyValue).toList();
    return value;
  }

  @override
  bool operator ==(Object other) =>
      other is StudyRecord && _deepEqual(data, other.data);

  @override
  int get hashCode => canonicalJson().hashCode;

  static bool _deepEqual(dynamic a, dynamic b) {
    if (identical(a, b)) return true;
    if (a is Map && b is Map) {
      if (a.length != b.length) return false;
      for (final key in a.keys) {
        if (!b.containsKey(key) || !_deepEqual(a[key], b[key])) return false;
      }
      return true;
    }
    if (a is List && b is List) {
      if (a.length != b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (!_deepEqual(a[i], b[i])) return false;
      }
      return true;
    }
    return a == b;
  }
}

/// Validates and parses a JSON v1/v2/v3 backup file matching `src/backup.ts`.
class BackupPayload {
  const BackupPayload({required this.version, required this.records});

  final int version;
  final List<StudyRecord> records;

  static BackupPayload parse(String jsonString) {
    final decoded = jsonDecode(jsonString);
    if (decoded is! Map<String, dynamic>) {
      throw const FormatException('Choose a StudyForge backup JSON object.');
    }
    final version = decoded['version'];
    if (version != 1 && version != 2 && version != 3) {
      throw const FormatException('This backup version is unsupported.');
    }
    final rawRecords = decoded['records'];
    if (rawRecords is! List) {
      throw const FormatException('Backup must contain a records array.');
    }
    final parsed = <StudyRecord>[];
    final seenIds = <String>{};
    for (var i = 0; i < rawRecords.length; i++) {
      final entry = rawRecords[i];
      if (entry is! Map) {
        throw FormatException('Invalid backup record ${i + 1}.');
      }
      final rec = StudyRecord.tryParse(Map<String, dynamic>.from(entry));
      if (rec == null) {
        throw FormatException('Invalid backup record ${i + 1}.');
      }
      if (!seenIds.add(rec.id)) {
        throw FormatException('Duplicate record ID ${rec.id} in backup.');
      }
      parsed.add(rec);
    }
    return BackupPayload(version: version as int, records: parsed);
  }

  String encode() => const JsonEncoder.withIndent('  ').convert({
        'version': version,
        'records': records.map((r) => r.toJson()).toList(),
      });
}
