import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest_all.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

import '../models/record_models.dart';

/// Payload delivered when the user taps a post-class check-in notification.
class ClassCheckInPayload {
  const ClassCheckInPayload({
    required this.commitmentId,
    required this.subjectId,
    required this.title,
    this.durationMinutes = 120,
  });

  final String commitmentId;
  final String subjectId;
  final String title;
  final int durationMinutes;

  String encode() => jsonEncode({
        'commitmentId': commitmentId,
        'subjectId': subjectId,
        'title': title,
        'durationMinutes': durationMinutes,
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
      );
    } catch (_) {
      return null;
    }
  }
}

/// Schedules weekly post-class check-in notifications strictly in Sri Lanka
/// time (`Asia/Colombo`, UTC+05:30).
///
/// Only tuition/class commitments (`activity == 'tuition'`) are scheduled.
/// School absences never trigger recovery notifications.
class ClassNotificationService {
  ClassNotificationService._();
  static final ClassNotificationService instance = ClassNotificationService._();

  static const _channelId = 'class_check_in';
  static const _channelName = 'Class Check-Ins';
  static const _channelDesc =
      'Prompts after a scheduled class ends to log attendance and lessons covered.';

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

  /// Replaces all scheduled class check-ins with the current list of active
  /// `commitment` records where `activity == 'tuition'`.
  Future<void> syncCommitments(List<StudyRecord> commitments) async {
    if (!_initialized || _colombo == null || kIsWeb) return;
    try {
      await _plugin.cancelAll();
      final colombo = _colombo!;
      final now = tz.TZDateTime.now(colombo);

      var notifId = 1000;
      for (final c in commitments) {
        if (c.archived) continue;
        final activity = c.data['activity']?.toString();
        if (activity != 'tuition') continue;

        final rules = c.data['rules'];
        if (rules is! List || rules.isEmpty) continue;
        final subjectId =
            c.subject ?? (c.data['subjectGroup'] == 'combined-maths' ? 'al-2028-subject-0' : 'al-2028-subject-2');
        final title = c.title ?? 'Class';

        for (final rawRule in rules) {
          if (rawRule is! Map) continue;
          final weekday = (rawRule['weekday'] as num?)?.toInt();
          final startMinute = (rawRule['startMinute'] as num?)?.toInt();
          final duration = (rawRule['durationMinutes'] as num?)?.toInt() ?? 120;
          if (weekday == null || weekday < 1 || weekday > 7 || startMinute == null) {
            continue;
          }

          // Fire right when the class finishes (Asia/Colombo)
          final endTotalMinutes = (startMinute + duration).clamp(0, 23 * 60 + 59);
          final endHour = endTotalMinutes ~/ 60;
          final endMin = endTotalMinutes % 60;

          final scheduled = _nextInstanceOfWeekdayTime(
            colombo: colombo,
            now: now,
            weekday: weekday,
            hour: endHour,
            minute: endMin,
          );

          final payload = ClassCheckInPayload(
            commitmentId: c.id,
            subjectId: subjectId,
            title: title,
            durationMinutes: duration,
          );

          await _plugin.zonedSchedule(
            id: notifId++,
            title: '$title finished',
            body: 'Did you attend today\'s class? Tap to log the lesson.',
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
  /// end-of-class check-in flow without waiting for the next class.
  Future<void> showTestCheckIn({
    required String subjectId,
    required String title,
    int durationMinutes = 120,
  }) async {
    if (!_initialized || kIsWeb) return;
    await requestPermission();
    final payload = ClassCheckInPayload(
      commitmentId: 'test-checkin',
      subjectId: subjectId,
      title: title,
      durationMinutes: durationMinutes,
    );
    await _plugin.show(
      id: 999,
      title: '$title finished',
      body: 'Did you attend today\'s class? Tap to log the lesson.',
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
