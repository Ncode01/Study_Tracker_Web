import 'record_models.dart';

/// Asia/Colombo (+05:30) date/time helpers mirroring `src/calculations.ts`.
class ColomboTime {
  static const Duration offset = Duration(hours: 5, minutes: 30);

  static DateTime nowColombo([DateTime? instant]) {
    final utc = (instant ?? DateTime.now()).toUtc();
    return utc.add(offset);
  }

  static String dayKey([DateTime? instant]) {
    final local = nowColombo(instant);
    return '${local.year.toString().padLeft(4, '0')}-'
        '${local.month.toString().padLeft(2, '0')}-'
        '${local.day.toString().padLeft(2, '0')}';
  }

  static String shiftDay(String day, int deltaDays) {
    final dt = DateTime.parse('${day}T00:00:00Z').add(Duration(days: deltaDays));
    return '${dt.year.toString().padLeft(4, '0')}-'
        '${dt.month.toString().padLeft(2, '0')}-'
        '${dt.day.toString().padLeft(2, '0')}';
  }

  static int dayDistance(String from, String to) {
    final a = DateTime.parse('${from}T00:00:00Z');
    final b = DateTime.parse('${to}T00:00:00Z');
    return b.difference(a).inDays;
  }

  /// ISO weekday: 1 = Monday .. 7 = Sunday
  static int weekdayOf(String day) =>
      DateTime.parse('${day}T00:00:00Z').weekday;

  static String weekStart(String day) => shiftDay(day, -(weekdayOf(day) - 1));

  static final Map<String, int> _dayStartMsCache = {};

  static DateTime startOfDayUtc(String day) =>
      DateTime.parse('${day}T00:00:00+05:30').toUtc();

  /// Cached UTC epoch milliseconds for Colombo midnight at the start of [day].
  static int startOfDayMs(String day) {
    final hit = _dayStartMsCache[day];
    if (hit != null) return hit;
    final ms = startOfDayUtc(day).millisecondsSinceEpoch;
    if (_dayStartMsCache.length > 400) _dayStartMsCache.clear();
    _dayStartMsCache[day] = ms;
    return ms;
  }

  static int minutesNow([DateTime? instant]) {
    final local = nowColombo(instant);
    return local.hour * 60 + local.minute;
  }

  static String formatMinutesOfDay(int minutes) {
    final h = (minutes ~/ 60) % 24;
    final m = minutes % 60;
    return '${h.toString().padLeft(2, '0')}:${m.toString().padLeft(2, '0')}';
  }

  static String formatDuration(int seconds) {
    final mins = seconds ~/ 60;
    if (mins >= 60) {
      final h = mins ~/ 60;
      final m = mins % 60;
      return '${h}h ${m.toString().padLeft(2, '0')}m';
    }
    if (mins > 0) return '${mins}m';
    if (seconds > 0) return '${seconds}s';
    return '0m';
  }

  static String formatHMS(int seconds) {
    final clamped = seconds < 0 ? 0 : seconds;
    final h = clamped ~/ 3600;
    final m = (clamped % 3600) ~/ 60;
    final s = clamped % 60;
    return '${h.toString().padLeft(2, '0')}:'
        '${m.toString().padLeft(2, '0')}:'
        '${s.toString().padLeft(2, '0')}';
  }

  static String formatMS(int seconds) {
    final clamped = seconds < 0 ? 0 : seconds;
    final m = clamped ~/ 60;
    final s = clamped % 60;
    return '${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}';
  }

  static const _weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  static const _months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  static const _monthsLong = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  static String formatShortDate(String day) {
    final dt = DateTime.parse('${day}T00:00:00Z');
    return '${_weekdays[dt.weekday - 1]}, ${dt.day} ${_months[dt.month - 1]}';
  }

  static String formatDayMonth(String day) {
    final dt = DateTime.parse('${day}T00:00:00Z');
    return '${dt.day} ${_months[dt.month - 1]}';
  }

  static String formatMonthYear(String day) {
    final dt = DateTime.parse('${day}T00:00:00Z');
    return '${_monthsLong[dt.month - 1]} ${dt.year}';
  }

  static String weekdayShort(String day) {
    final dt = DateTime.parse('${day}T00:00:00Z');
    return _weekdays[dt.weekday - 1];
  }
}

/// Tree index for syllabus topics mirroring `TopicIndex` in `src/al.ts`.
class TopicIndex {
  TopicIndex(List<StudyRecord> topics) {
    for (final t in topics) {
      byId[t.id] = t;
    }
    final sorted = List<StudyRecord>.from(topics)
      ..sort((a, b) {
        final o = a.order.compareTo(b.order);
        if (o != 0) return o;
        final t = (a.title ?? '').compareTo(b.title ?? '');
        if (t != 0) return t;
        return a.id.compareTo(b.id);
      });
    for (final topic in sorted) {
      if (topic.parent != null) {
        final parent = byId[topic.parent];
        if (parent == null || parent.subject != topic.subject) continue;
      }
      final key = topic.parent ?? topic.subject ?? '';
      children.putIfAbsent(key, () => []).add(topic);
    }
    final subjects = topics.map((t) => t.subject ?? '').toSet().toList()..sort();
    for (final subject in subjects) {
      leaves.addAll(under(subject));
    }
    leafIds = leaves.map((t) => t.id).toSet();
  }

  final Map<String, StudyRecord> byId = {};
  final Map<String, List<StudyRecord>> children = {};
  final List<StudyRecord> leaves = [];
  late final Set<String> leafIds;
  final Map<String, List<StudyRecord>> _cache = {};

  List<StudyRecord> under(String id, [int depth = 0]) {
    if (depth > 12) return const [];
    final hit = _cache[id];
    if (hit != null) return hit;
    final topic = byId[id];
    if (topic != null && topic.archived) return const [];
    final kids = children[id];
    final result = kids != null
        ? kids.expand((c) => under(c.id, depth + 1)).toList()
        : topic != null
            ? [topic]
            : <StudyRecord>[];
    _cache[id] = result;
    return result;
  }

  List<StudyRecord> breadcrumb(String id) {
    final path = <StudyRecord>[];
    var current = byId[id];
    while (current != null && path.length < 12) {
      path.insert(0, current);
      current = current.parent != null ? byId[current.parent!] : null;
    }
    return path;
  }
}

/// Lesson coverage status matching `coverageForTopic` in `src/al.ts`.
class SourceCoverage {
  const SourceCoverage({
    required this.status,
    required this.missed,
    required this.observations,
  });

  final String status; // 'covered', 'not-recorded', 'unknown', 'not-applicable'
  final List<StudyRecord> missed;
  final List<StudyRecord> observations;
}

class TopicCoverage {
  const TopicCoverage({required this.school, required this.tuition});
  final SourceCoverage school;
  final SourceCoverage tuition;
}

class LessonIndex {
  LessonIndex(List<StudyRecord> lessons) {
    final sorted = List<StudyRecord>.from(lessons)
      ..sort((a, b) {
        final d = (b.date ?? '').compareTo(a.date ?? '');
        if (d != 0) return d;
        final c = b.created.compareTo(a.created);
        if (c != 0) return c;
        return a.id.compareTo(b.id);
      });
    for (final lesson in sorted) {
      final subj = lesson.subject;
      if (subj != null) {
        bySubject.putIfAbsent(subj, () => []).add(lesson);
      }
      for (final tid in lesson.topicIds) {
        byTopic.putIfAbsent(tid, () => []).add(lesson);
      }
    }
  }

  final Map<String, List<StudyRecord>> bySubject = {};
  final Map<String, List<StudyRecord>> byTopic = {};

  TopicCoverage coverageFor(StudyRecord topic, StudyRecord prefs) {
    SourceCoverage check(String source) {
      final subjectLessons = bySubject[topic.subject] ?? const [];
      final hasLatest = subjectLessons.any((l) => l.source == source);
      final obs = (byTopic[topic.id] ?? const [])
          .where((l) => l.source == source && l.subject == topic.subject)
          .toList();
      final missed = obs
          .where((l) =>
              l.attendance == 'missed' &&
              l.recoveryDismissedOn == null &&
              !l.caughtUpTopicIds.contains(topic.id))
          .toList();
      final hasAttended = obs.any((l) => l.attendance == 'attended');
      final disabled =
          source == 'tuition' && prefs.tuitionEnabled[topic.subject] == false;
      final status = disabled
          ? 'not-applicable'
          : hasAttended
              ? 'covered'
              : missed.isNotEmpty
                  ? 'missed'
                  : hasLatest
                      ? 'not-recorded'
                      : 'unknown';
      return SourceCoverage(status: status, missed: missed, observations: obs);
    }

    return TopicCoverage(school: check('school'), tuition: check('tuition'));
  }
}

/// Spaced repetition calculation mirroring `nextTopicSchedule` in `src/al.ts`.
class NextScheduleResult {
  const NextScheduleResult({
    required this.stage,
    required this.due,
    required this.intervalDays,
  });

  final int stage;
  final String due;
  final int intervalDays;
}

class AlCalculations {
  static List<StudyRecord> alOnly(List<StudyRecord> records) {
    final subjectIds = StudySchema.alSubjectIds;
    return records.where((r) {
      if (r.track != 'al-2028') return false;
      if (r.kind == 'subject') return subjectIds.contains(r.id);
      return r.subject == null || subjectIds.contains(r.subject);
    }).toList();
  }

  /// Active workspace records including temporary-subject time/plan work only
  /// (never syllabus, lessons, exams, reviews, or catch-up targets).
  static List<StudyRecord> workspaceOnly(List<StudyRecord> records) {
    final subjectIds = StudySchema.alSubjectIds;
    return records.where((r) {
      if (r.track != 'al-2028') return false;
      if (StudySchema.isTempSubjectWorkItem(r)) return true;
      if (r.kind == 'subject') return subjectIds.contains(r.id);
      return r.subject == null || subjectIds.contains(r.subject);
    }).toList();
  }

  static List<StudyRecord> ofKind(List<StudyRecord> records, String kind) =>
      records.where((r) => r.kind == kind).toList();

  static StudyRecord preferencesFrom(List<StudyRecord> records) {
    for (final r in records) {
      if (r.kind == 'preferences' && r.id == 'al-preferences') return r;
    }
    return StudySchema.defaultPreferences();
  }

  static NextScheduleResult nextTopicSchedule({
    required int currentStage,
    required String outcome, // Forgot | Struggled | Confident
    required String reviewedOn,
    List<int> intervals = StudySchema.defaultIntervals,
  }) {
    final int nextStage;
    switch (outcome) {
      case 'Forgot':
        nextStage = 0;
      case 'Struggled':
        nextStage = (currentStage - 1).clamp(0, intervals.length - 1);
      default:
        nextStage = (currentStage + 1).clamp(0, intervals.length - 1);
    }
    final days = intervals[nextStage];
    return NextScheduleResult(
      stage: nextStage,
      due: ColomboTime.shiftDay(reviewedOn, days),
      intervalDays: days,
    );
  }

  /// Exact seconds of [s] overlapping `[windowStartMs, windowEndMs]`.
  /// Uses exact `s.data['intervals']` when available, otherwise proportional
  /// active-time density across `[started, ended]`.
  static double sessionSecondsInWindow(
    StudyRecord s,
    int windowStartMs,
    int windowEndMs,
  ) {
    if (windowEndMs <= windowStartMs) return 0;
    final started = DateTime.tryParse(s.started ?? '')?.millisecondsSinceEpoch;
    final ended = DateTime.tryParse(s.ended ?? '')?.millisecondsSinceEpoch;
    if (started == null || ended == null || ended <= started) return 0;
    final rawIntervals = s.data['intervals'];
    if (rawIntervals is List && rawIntervals.isNotEmpty) {
      var total = 0.0;
      for (final iv in rawIntervals) {
        if (iv is! Map) continue;
        final a = DateTime.tryParse(iv['start']?.toString() ?? '')
            ?.millisecondsSinceEpoch;
        final b = DateTime.tryParse(iv['end']?.toString() ?? '')
            ?.millisecondsSinceEpoch;
        if (a == null || b == null || b <= a) continue;
        final overlap =
            (b < windowEndMs ? b : windowEndMs) - (a > windowStartMs ? a : windowStartMs);
        if (overlap > 0) total += overlap / 1000.0;
      }
      return total;
    }
    final spanLen = ended - started;
    final density = ((s.seconds * 1000.0) / spanLen).clamp(0.0, 1.0);
    final overlap =
        (ended < windowEndMs ? ended : windowEndMs) -
        (started > windowStartMs ? started : windowStartMs);
    return overlap > 0 ? (overlap * density) / 1000.0 : 0;
  }

  /// Assigns each overlapping timed instant inside `[windowStartMs, windowEndMs]`
  /// to at most one session (matching Web `creditedSessions` in `src/study-time.ts`):
  /// exact `intervals[]` beats proportional density, then higher density, then
  /// stable descending ID tie-break.
  static Map<String, double> creditedSecondsInWindow(
    List<StudyRecord> sessions,
    int windowStartMs,
    int windowEndMs, {
    String classification = 'independent-study',
  }) {
    if (windowEndMs <= windowStartMs) return const {};
    final spans = <({
      int start,
      int end,
      double density,
      bool hasIntervals,
      StudyRecord session,
    })>[];

    for (final s in sessions) {
      if (s.classification != classification) continue;
      if (s.classification == 'logistics') continue;
      final started = DateTime.tryParse(s.started ?? '')?.millisecondsSinceEpoch;
      final ended = DateTime.tryParse(s.ended ?? '')?.millisecondsSinceEpoch;
      if (started == null || ended == null || ended <= started) continue;

      final rawIntervals = s.data['intervals'];
      final rawSpans = <(int, int)>[];
      var hasIntervals = false;
      if (rawIntervals is List && rawIntervals.isNotEmpty) {
        hasIntervals = true;
        for (final iv in rawIntervals) {
          if (iv is! Map) continue;
          final a = DateTime.tryParse(iv['start']?.toString() ?? '')
              ?.millisecondsSinceEpoch;
          final b = DateTime.tryParse(iv['end']?.toString() ?? '')
              ?.millisecondsSinceEpoch;
          if (a != null && b != null && b > a) rawSpans.add((a, b));
        }
      } else {
        rawSpans.add((started, ended));
      }

      var totalLen = 0;
      for (final sp in rawSpans) {
        totalLen += sp.$2 - sp.$1;
      }
      final density =
          totalLen > 0 ? ((s.seconds * 1000.0) / totalLen).clamp(0.0, 1.0) : 0.0;

      for (final sp in rawSpans) {
        final a = sp.$1 > windowStartMs ? sp.$1 : windowStartMs;
        final b = sp.$2 < windowEndMs ? sp.$2 : windowEndMs;
        if (b > a) {
          spans.add((
            start: a,
            end: b,
            density: density,
            hasIntervals: hasIntervals,
            session: s,
          ));
        }
      }
    }

    if (spans.isEmpty) return const {};
    spans.sort((a, b) {
      final c = a.start.compareTo(b.start);
      return c != 0 ? c : a.end.compareTo(b.end);
    });

    final boundarySet = <int>{};
    for (final sp in spans) {
      boundarySet.add(sp.start);
      boundarySet.add(sp.end);
    }
    final boundaries = boundarySet.toList()..sort();

    final credits = <String, double>{};
    final active = <({
      int start,
      int end,
      double density,
      bool hasIntervals,
      StudyRecord session,
    })>[];
    var next = 0;
    for (var i = 0; i + 1 < boundaries.length; i++) {
      final from = boundaries[i];
      final to = boundaries[i + 1];
      active.removeWhere((sp) => sp.end <= from);
      while (next < spans.length && spans[next].start == from) {
        active.add(spans[next++]);
      }
      if (active.isEmpty) continue;
      var best = active[0];
      for (var j = 1; j < active.length; j++) {
        final cand = active[j];
        final ivCmp = (cand.hasIntervals ? 1 : 0) - (best.hasIntervals ? 1 : 0);
        final densCmp = ivCmp != 0 ? ivCmp : cand.density.compareTo(best.density);
        final cmp = densCmp != 0
            ? densCmp
            : best.session.id.compareTo(cand.session.id);
        if (cmp > 0) best = cand;
      }
      final secs = (to - from) * best.density / 1000.0;
      if (secs > 0) {
        credits[best.session.id] = (credits[best.session.id] ?? 0) + secs;
      }
    }
    return credits;
  }

  /// Exact Colombo-day study seconds for a given classification (overlap-deduplicated).
  static int secondsForDay(
    List<StudyRecord> sessions,
    String day, {
    String classification = 'independent-study',
  }) {
    final startMs = ColomboTime.startOfDayMs(day);
    final endMs = startMs + 86400000;
    final credits = creditedSecondsInWindow(
      sessions,
      startMs,
      endMs,
      classification: classification,
    );
    var total = 0.0;
    for (final secs in credits.values) {
      total += secs;
    }
    return total.floor();
  }

  /// Exact Colombo-day study seconds grouped by subject (overlap-deduplicated,
  /// using the same credited pool as [secondsForDay]).
  static Map<String, int> subjectSecondsForDay(
    List<StudyRecord> sessions,
    String day, {
    String classification = 'independent-study',
  }) {
    final startMs = ColomboTime.startOfDayMs(day);
    final endMs = startMs + 86400000;
    final credits = creditedSecondsInWindow(
      sessions,
      startMs,
      endMs,
      classification: classification,
    );
    final byId = {for (final s in sessions) s.id: s};
    final map = <String, double>{};
    credits.forEach((id, secs) {
      final key = byId[id]?.subject ?? 'other';
      map[key] = (map[key] ?? 0) + secs;
    });
    return map.map((k, v) => MapEntry(k, v.floor()));
  }

  static int weekIndependentSeconds(List<StudyRecord> sessions, String today) {
    final monday = ColomboTime.weekStart(today);
    var total = 0;
    for (var i = 0; i < 7; i++) {
      total += secondsForDay(sessions, ColomboTime.shiftDay(monday, i));
    }
    return total;
  }

  static int reviewEstimate(StudyRecord topic, StudyRecord prefs) =>
      topic.reviewMinutes ?? prefs.reviewEstimateMinutes;

  static List<PrioritizedReview> prioritizeDueReviews(
    List<StudyRecord> topics,
    List<StudyRecord> exams,
    String today,
  ) {
    final dueTopics = topics
        .where((t) => !t.archived && t.schedule != null && t.schedule!.due.compareTo(today) <= 0)
        .toList();

    final rows = dueTopics.map((topic) {
      StudyRecord? bestExam;
      var bestTier = 2;
      var bestDays = 9999;

      for (final exam in exams) {
        if (exam.archived || exam.date == null || exam.subject != topic.subject) {
          continue;
        }
        if (!exam.topicIds.contains(topic.id)) continue;
        if (exam.scopeStatus != 'confirmed' && exam.scopeStatus != 'tentative') {
          continue;
        }
        if (exam.dateStatus != 'confirmed' && exam.dateStatus != 'tentative') {
          continue;
        }
        final days = ColomboTime.dayDistance(today, exam.date!);
        if (days < 0 || days > 21) continue;
        final tier =
            (exam.dateStatus == 'confirmed' && exam.scopeStatus == 'confirmed')
                ? 0
                : 1;
        if (tier < bestTier || (tier == bestTier && days < bestDays)) {
          bestTier = tier;
          bestDays = days;
          bestExam = exam;
        }
      }

      String? reason;
      if (bestExam != null) {
        final daysText = bestDays == 0
            ? 'today'
            : bestDays == 1
                ? 'tomorrow'
                : 'in $bestDays days';
        reason = bestTier == 0
            ? 'Confirmed exam · $daysText'
            : 'Tentative exam · $daysText';
      }

      return PrioritizedReview(
        topic: topic,
        exam: bestExam,
        tier: bestTier == 0
            ? 'confirmed'
            : bestTier == 1
                ? 'tentative'
                : 'ordinary',
        daysToExam: bestExam != null ? bestDays : null,
        reason: reason,
      );
    }).toList();

    rows.sort((a, b) {
      int tierRank(PrioritizedReview r) =>
          r.tier == 'confirmed' ? 0 : r.tier == 'tentative' ? 1 : 2;
      final t = tierRank(a).compareTo(tierRank(b));
      if (t != 0) return t;
      final d = (a.daysToExam ?? 9999).compareTo(b.daysToExam ?? 9999);
      if (d != 0) return d;
      return a.topic.schedule!.due.compareTo(b.topic.schedule!.due);
    });
    return rows;
  }

  static String routineDayType(String date, StudyRecord prefs) {
    final override = prefs.dayOverrides[date];
    if (override != null) return override;
    final routine = prefs.personalRoutine ?? PersonalRoutine.defaults;
    return routine.schoolWeekdays.contains(ColomboTime.weekdayOf(date))
        ? 'school'
        : 'free';
  }

  static ({int start, int end}) studyWindowForDay(String date, StudyRecord prefs) {
    final routine = prefs.personalRoutine ?? PersonalRoutine.defaults;
    final dayType = routineDayType(date, prefs);
    if (dayType == 'school') {
      return (
        start: routine.schoolStudyStartMinute,
        end: routine.schoolStudyEndMinute,
      );
    }
    return (
      start: routine.nonSchoolStudyStartMinute ?? routine.wakeMinute + 120,
      end: routine.nonSchoolStudyEndMinute ?? routine.bedtimeMinute,
    );
  }
}

class PrioritizedReview {
  const PrioritizedReview({
    required this.topic,
    this.exam,
    required this.tier,
    this.daysToExam,
    this.reason,
  });

  final StudyRecord topic;
  final StudyRecord? exam;
  final String tier; // 'confirmed' | 'tentative' | 'ordinary'
  final int? daysToExam;
  final String? reason;
}
