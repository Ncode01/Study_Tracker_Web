import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest_all.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

import '../models/record_models.dart';

/// Payload delivered when the user taps a class or school attendance
/// confirmation notification.
class ClassCheckInPayload {
  const ClassCheckInPayload({
    required this.commitmentId,
    required this.subjectId,
    required this.title,
    this.durationMinutes = 120,
    this.isSchool = false,
    this.isRecording = false,
    this.date,
  });

  final String commitmentId;
  final String subjectId;
  final String title;
  final int durationMinutes;
  final bool isSchool;
  final bool isRecording;
  final String? date;

  String encode() => jsonEncode({
        'commitmentId': commitmentId,
        'subjectId': subjectId,
        'title': title,
        'durationMinutes': durationMinutes,
        'isSchool': isSchool,
        'isRecording': isRecording,
        if (date != null) 'date': date,
      });

  static ClassCheckInPayload? tryDecode(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    try {
      final map = jsonDecode(raw);
      if (map is! Map) return null;
      final cid = map['commitmentId']?.toString();
      final sid = map['subjectId']?.toString();
      final title = map['title']?.toString();
      if (cid == null || sid == null || title == null) return null;
      return ClassCheckInPayload(
        commitmentId: cid,
        subjectId: sid,
        title: title,
        durationMinutes: (map['durationMinutes'] as num?)?.toInt() ?? 120,
        isSchool: map['isSchool'] == true,
        isRecording: map['isRecording'] == true,
        date: map['date']?.toString(),
      );
    } catch (_) {
      return null;
    }
  }
}

/// Schedules weekly pre-class and pre-school attendance confirmation
/// notifications strictly in Sri Lanka time (`Asia/Colombo`, UTC+05:30).
///
/// - Class (`activity == 'tuition'`): fires 30 minutes **before** class starts.
/// - School (`schoolWeekdays`): fires 30 minutes **before** 6:30 AM (at 6:00 AM).
class ClassNotificationService {
  ClassNotificationService._();
  static final ClassNotificationService instance = ClassNotificationService._();

  static const _channelId = 'class_check_in';
  static const _channelName = 'Attendance Reminders';
  static const _channelDesc =
      'Reminds you 30 minutes before school (6:30 AM) or tuition class starts to confirm attendance.';

  /// Default school start time (6:30 AM Sri Lanka time).
  static const int defaultSchoolStartMinute = 6 * 60 + 30;

  /// How many minutes before school or class start to send the notification.
  static const int reminderLeadMinutes = 30;

  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();
  final _tapController = StreamController<ClassCheckInPayload>.broadcast();

  Stream<ClassCheckInPayload> get onCheckInTap => _tapController.stream;
  ClassCheckInPayload? pendingLaunchPayload;

  bool _initialized = false;
  tz.Location? _colombo;

  Future<void> init() async {
    if (_initialized || kIsWeb) return;
    try {
      tz_data.initializeTimeZones();
      _colombo = tz.getLocation('Asia/Colombo');
      tz.setLocalLocation(_colombo!);

      const androidInit =
          AndroidInitializationSettings('@mipmap/ic_launcher');
      const settings = InitializationSettings(android: androidInit);
      await _plugin.initialize(
        settings: settings,
        onDidReceiveNotificationResponse: (resp) {
          final parsed = ClassCheckInPayload.tryDecode(resp.payload);
          if (parsed != null) _tapController.add(parsed);
        },
      );

      final launch = await _plugin.getNotificationAppLaunchDetails();
      if (launch?.didNotificationLaunchApp == true) {
        pendingLaunchPayload = ClassCheckInPayload.tryDecode(
          launch?.notificationResponse?.payload,
        );
      }

      _initialized = true;
    } catch (e) {
      debugPrint('ClassNotificationService init skipped: $e');
    }
  }

  Future<bool> requestPermission() async {
    if (!_initialized || kIsWeb) return false;
    try {
      final android = _plugin.resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin>();
      final granted = await android?.requestNotificationsPermission();
      return granted ?? true;
    } catch (_) {
      return false;
    }
  }

  /// Replaces all scheduled attendance reminders with the current list of
  /// active `commitment` records (`activity == 'tuition'`) and school weekdays
  /// from [routine].
  Future<void> syncCommitments(
    List<StudyRecord> commitments, {
    PersonalRoutine? routine,
  }) async {
    if (!_initialized || _colombo == null || kIsWeb) return;
    try {
      await _plugin.cancelAll();
      final colombo = _colombo!;
      final now = tz.TZDateTime.now(colombo);

      // 1. School attendance reminders (30 min before 6:30 AM => 6:00 AM)
      final effectiveRoutine = routine ?? PersonalRoutine.defaults;
      final schoolNotifyMinute =
          (defaultSchoolStartMinute - reminderLeadMinutes).clamp(0, 23 * 60 + 59);
      final schoolHour = schoolNotifyMinute ~/ 60;
      final schoolMin = schoolNotifyMinute % 60;

      var schoolNotifId = 2000;
      for (final weekday in effectiveRoutine.schoolWeekdays) {
        if (weekday < 1 || weekday > 7) continue;
        final scheduled = _nextInstanceOfWeekdayTime(
          colombo: colombo,
          now: now,
          weekday: weekday,
          hour: schoolHour,
          minute: schoolMin,
        );
        const payload = ClassCheckInPayload(
          commitmentId: 'routine-school',
          subjectId: 'school',
          title: 'School',
          durationMinutes: 510,
          isSchool: true,
        );
        await _plugin.zonedSchedule(
          id: schoolNotifId++,
          title: 'School starts at 6:30 AM',
          body: 'Are you attending school today? Tap to confirm.',
          scheduledDate: scheduled,
          notificationDetails: const NotificationDetails(
            android: AndroidNotificationDetails(
              _channelId,
              _channelName,
              channelDescription: _channelDesc,
              importance: Importance.high,
              priority: Priority.high,
            ),
          ),
          androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
          matchDateTimeComponents: DateTimeComponents.dayOfWeekAndTime,
          payload: payload.encode(),
        );
      }

      // 2. Tuition / class attendance reminders (30 min before class starts)
      var notifId = 1000;
      for (final c in commitments) {
        if (c.archived) continue;
        final activity = c.data['activity']?.toString();
        if (activity != 'tuition' && activity != 'required-recording') continue;

        final rules = c.data['rules'];
        if (rules is! List || rules.isEmpty) continue;
        final subjectId = c.subject ??
            (c.data['subjectGroup'] == 'combined-maths'
                ? 'al-2028-subject-0'
                : 'al-2028-subject-2');
        final title = c.title ?? 'Class';

        for (final rawRule in rules) {
          if (rawRule is! Map) continue;
          final weekday = (rawRule['weekday'] as num?)?.toInt();
          final startMinute = (rawRule['startMinute'] as num?)?.toInt();
          final duration = (rawRule['durationMinutes'] as num?)?.toInt() ?? 120;
          if (weekday == null ||
              weekday < 1 ||
              weekday > 7 ||
              startMinute == null) {
            continue;
          }

          // Fire 30 minutes before the class starts (Asia/Colombo)
          final remindTotalMinutes =
              (startMinute - reminderLeadMinutes).clamp(0, 23 * 60 + 59);
          final remindHour = remindTotalMinutes ~/ 60;
          final remindMin = remindTotalMinutes % 60;

          final scheduled = _nextInstanceOfWeekdayTime(
            colombo: colombo,
            now: now,
            weekday: weekday,
            hour: remindHour,
            minute: remindMin,
          );

          final payload = ClassCheckInPayload(
            commitmentId: c.id,
            subjectId: subjectId,
            title: title,
            durationMinutes: duration,
          );

          await _plugin.zonedSchedule(
            id: notifId++,
            title: '$title in $reminderLeadMinutes min',
            body: 'Will you attend this class? Tap to confirm attendance.',
            scheduledDate: scheduled,
            notificationDetails: const NotificationDetails(
              android: AndroidNotificationDetails(
                _channelId,
                _channelName,
                channelDescription: _channelDesc,
                importance: Importance.high,
                priority: Priority.high,
              ),
            ),
            androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
            matchDateTimeComponents: DateTimeComponents.dayOfWeekAndTime,
            payload: payload.encode(),
          );
        }
      }
    } catch (e) {
      debugPrint('ClassNotificationService sync failed: $e');
    }
  }

  /// Sends an immediate test notification so the user can verify the
  /// attendance confirmation flow without waiting for the next class/school day.
  Future<void> showTestCheckIn({
    required String subjectId,
    required String title,
    int durationMinutes = 120,
    bool isSchool = false,
  }) async {
    if (!_initialized || kIsWeb) return;
    await requestPermission();
    final payload = ClassCheckInPayload(
      commitmentId: isSchool ? 'test-school' : 'test-checkin',
      subjectId: subjectId,
      title: title,
      durationMinutes: durationMinutes,
      isSchool: isSchool,
    );
    await _plugin.show(
      id: isSchool ? 998 : 999,
      title: isSchool
          ? 'School starts at 6:30 AM'
          : '$title in $reminderLeadMinutes min',
      body: isSchool
          ? 'Are you attending school today? Tap to confirm.'
          : 'Will you attend this class? Tap to confirm attendance.',
      notificationDetails: const NotificationDetails(
        android: AndroidNotificationDetails(
          _channelId,
          _channelName,
          channelDescription: _channelDesc,
          importance: Importance.high,
          priority: Priority.high,
        ),
      ),
      payload: payload.encode(),
    );
  }

  tz.TZDateTime _nextInstanceOfWeekdayTime({
    required tz.Location colombo,
    required tz.TZDateTime now,
    required int weekday,
    required int hour,
    required int minute,
  }) {
    var scheduled = tz.TZDateTime(
      colombo,
      now.year,
      now.month,
      now.day,
      hour,
      minute,
    );
    var daysAhead = (weekday - now.weekday) % 7;
    if (daysAhead < 0) daysAhead += 7;
    scheduled = scheduled.add(Duration(days: daysAhead));
    if (!scheduled.isAfter(now)) {
      scheduled = scheduled.add(const Duration(days: 7));
    }
    return scheduled;
  }

  void dispose() {
    _tapController.close();
  }
}
