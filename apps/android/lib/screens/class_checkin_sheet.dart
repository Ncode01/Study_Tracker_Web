import 'package:material_ui/material_ui.dart';

import '../data/class_notification_service.dart';
import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/record_models.dart';
import '../theme/trululu_theme.dart';

/// Fast attendance confirmation bottom sheet for both **school** and
/// **tuition classes** (triggered 30 minutes before start):
/// - School: "Are you attending school today?" → updates day override to
///   `school` (default) or `absent` (freeing the day in Planner).
/// - Class: "Will you attend `<Class>`?" → **Yes** lets you log covered
///   lesson(s); **No, missed** logs `missed` and asks when to watch the
///   recording on your Planner.
Future<void> showClassCheckInSheet(
  BuildContext context, {
  required ClassCheckInPayload payload,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    builder: (_) => _ClassCheckInSheet(payload: payload),
  );
}

enum _CheckInStep { askAttendance, pickLessons, scheduleRecording }

class _ClassCheckInSheet extends StatefulWidget {
  const _ClassCheckInSheet({required this.payload});

  final ClassCheckInPayload payload;

  @override
  State<_ClassCheckInSheet> createState() => _ClassCheckInSheetState();
}

class _ClassCheckInSheetState extends State<_ClassCheckInSheet> {
  _CheckInStep _step = _CheckInStep.askAttendance;
  final Set<String> _pickedTopicIds = {};
  String _search = '';
  bool _saving = false;

  // Recording schedule state (used when class was missed)
  late String _watchDate;
  int _watchStartMinute = 20 * 60; // 8:00 PM default (Asia/Colombo)

  @override
  void initState() {
    super.initState();
    _watchDate = ColomboTime.dayKey();
  }

  List<StudyRecord> _suggestedTopics(WorkspaceController ctrl) {
    final leaves = ctrl.topicIndex.under(widget.payload.subjectId);
    final q = _search.trim().toLowerCase();
    if (q.isNotEmpty) {
      return leaves
          .where((t) => (t.title ?? '').toLowerCase().contains(q))
          .take(20)
          .toList();
    }
    // Prioritize topics not yet covered by tuition, falling back to all leaves
    final uncovered = leaves
        .where((t) =>
            ctrl.lessonIndex
                .coverageFor(t, ctrl.preferences)
                .tuition
                .observations
                .isEmpty)
        .toList();
    return (uncovered.isNotEmpty ? uncovered : leaves).take(10).toList();
  }

  String _formatMinute(int minute) {
    final h24 = (minute ~/ 60) % 24;
    final m = minute % 60;
    final suffix = h24 >= 12 ? 'PM' : 'AM';
    final h12 = h24 == 0 ? 12 : (h24 > 12 ? h24 - 12 : h24);
    return '$h12:${m.toString().padLeft(2, '0')} $suffix';
  }

  String _shiftDay(String dayKey, int deltaDays) {
    final parts = dayKey.split('-').map(int.parse).toList();
    final dt = DateTime.utc(parts[0], parts[1], parts[2])
        .add(Duration(days: deltaDays));
    return '${dt.year.toString().padLeft(4, '0')}-${dt.month.toString().padLeft(2, '0')}-${dt.day.toString().padLeft(2, '0')}';
  }

  String get _targetDate => widget.payload.date ?? ColomboTime.dayKey();

  Future<void> _saveAttended(WorkspaceController ctrl) async {
    if (_pickedTopicIds.isEmpty) return;
    setState(() => _saving = true);
    try {
      await ctrl.addLesson(
        subjectId: widget.payload.subjectId,
        source: 'tuition',
        date: _targetDate,
        attendance: 'attended',
        topicIds: _pickedTopicIds.toList(),
      );
      if (widget.payload.commitmentId.isNotEmpty &&
          !widget.payload.commitmentId.startsWith('test-')) {
        await ctrl.setOccurrenceStatus(
          seriesId: widget.payload.commitmentId,
          originalDate: _targetDate,
          cancelled: false,
          outcome: widget.payload.isRecording ? 'completed' : 'attended',
          outcomeOn: _targetDate,
        );
      }
      if (!mounted) return;
      Navigator.pop(context);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Logged ${_pickedTopicIds.length} lesson(s) for ${widget.payload.title}.',
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not save lesson: $e')),
      );
    }
  }

  Future<void> _setSchoolAttendance(
    WorkspaceController ctrl, {
    required bool attending,
  }) async {
    setState(() => _saving = true);
    try {
      await ctrl.setDayOverride(_targetDate, attending ? null : 'absent');
      await ctrl.setOccurrenceStatus(
        seriesId: 'routine-school',
        originalDate: _targetDate,
        outcome: attending ? 'attended' : 'missed',
        outcomeOn: _targetDate,
      );
      if (!mounted) return;
      Navigator.pop(context);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            attending
                ? 'Confirmed attending school on $_targetDate.'
                : 'Marked absent from school on $_targetDate — Planner updated.',
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not update attendance: $e')),
      );
    }
  }

  Future<void> _markMissedAndAskSchedule(WorkspaceController ctrl) async {
    setState(() => _saving = true);
    try {
      await ctrl.addLesson(
        subjectId: widget.payload.subjectId,
        source: 'tuition',
        date: _targetDate,
        attendance: 'missed',
        topicIds: const [],
        notes: 'Missed ${widget.payload.title}',
      );
      if (widget.payload.commitmentId.isNotEmpty &&
          !widget.payload.commitmentId.startsWith('test-')) {
        await ctrl.setOccurrenceStatus(
          seriesId: widget.payload.commitmentId,
          originalDate: _targetDate,
          outcome: widget.payload.isRecording ? 'skipped' : 'missed',
          outcomeOn: _targetDate,
        );
      }
      if (!mounted) return;
      setState(() {
        _saving = false;
        _step = _CheckInStep.scheduleRecording;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not log missed class: $e')),
      );
    }
  }

  Future<void> _scheduleRecording(WorkspaceController ctrl) async {
    setState(() => _saving = true);
    try {
      final duration = widget.payload.durationMinutes.clamp(30, 300);
      await ctrl.addBlock(
        date: _watchDate,
        startMinute: _watchStartMinute,
        durationMinutes: duration,
        title: 'Watch recording: ${widget.payload.title}',
        category: 'study',
        subjectId: widget.payload.subjectId,
      );
      if (!mounted) return;
      Navigator.pop(context);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Scheduled recording for $_watchDate at ${_formatMinute(_watchStartMinute)}.',
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Could not schedule recording: $e')),
      );
    }
  }

  Future<void> _pickCustomDateTime() async {
    final now = DateTime.now();
    final parts = _watchDate.split('-').map(int.parse).toList();
    final initialDate = DateTime(parts[0], parts[1], parts[2]);
    final pickedDate = await showDatePicker(
      context: context,
      initialDate: initialDate.isBefore(now) ? now : initialDate,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: now.add(const Duration(days: 60)),
    );
    if (pickedDate == null || !mounted) return;
    final pickedTime = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(
        hour: _watchStartMinute ~/ 60,
        minute: _watchStartMinute % 60,
      ),
    );
    if (pickedTime == null || !mounted) return;
    setState(() {
      _watchDate =
          '${pickedDate.year.toString().padLeft(4, '0')}-${pickedDate.month.toString().padLeft(2, '0')}-${pickedDate.day.toString().padLeft(2, '0')}';
      _watchStartMinute = pickedTime.hour * 60 + pickedTime.minute;
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Padding(
      padding: EdgeInsets.fromLTRB(20, 4, 20, 20 + bottomInset),
      child: switch (_step) {
        _CheckInStep.askAttendance => Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                widget.payload.isSchool
                    ? 'School · Starts 6:30 AM'
                    : widget.payload.title,
                style: TrululuTypography.labelSm(context, color: c.primary),
              ),
              const SizedBox(height: 4),
              Text(
                widget.payload.isSchool
                    ? 'Are you attending school?'
                    : widget.payload.isRecording
                        ? 'Did you watch this recording?'
                        : 'Will you attend this class?',
                style: TrululuTypography.headlineMd(context),
              ),
              const SizedBox(height: 6),
              Text(
                widget.payload.isSchool
                    ? 'If absent, today\'s Planner frees up for self-study without adding missed-class backlog.'
                    : widget.payload.isRecording
                        ? 'Keep your syllabus and Planner accurate.'
                        : 'Takes 2 seconds — keeps your syllabus and Planner accurate.',
                style: TrululuTypography.bodyMd(
                  context,
                  color: c.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _saving
                          ? null
                          : () => widget.payload.isSchool
                              ? _setSchoolAttendance(ctrl, attending: false)
                              : _markMissedAndAskSchedule(ctrl),
                      icon: const Icon(Icons.close, size: 18),
                      label: Text(
                        widget.payload.isSchool
                            ? 'No, absent'
                            : widget.payload.isRecording
                                ? 'No, skipped'
                                : 'No, missed',
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: _saving
                          ? null
                          : () {
                              if (widget.payload.isSchool) {
                                _setSchoolAttendance(ctrl, attending: true);
                              } else {
                                setState(
                                  () => _step = _CheckInStep.pickLessons,
                                );
                              }
                            },
                      icon: const Icon(Icons.check, size: 18),
                      label: Text(
                        widget.payload.isSchool
                            ? 'Yes, attending'
                            : widget.payload.isRecording
                                ? 'Yes, watched'
                                : 'Yes, attending',
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        _CheckInStep.pickLessons => Builder(
            builder: (_) {
              final topics = _suggestedTopics(ctrl);
              return Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Which lesson was done?',
                    style: TrululuTypography.headlineMd(context),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    onChanged: (v) => setState(() => _search = v),
                    decoration: const InputDecoration(
                      hintText: 'Filter topics...',
                      prefixIcon: Icon(Icons.search, size: 18),
                    ),
                  ),
                  const SizedBox(height: 10),
                  ConstrainedBox(
                    constraints: const BoxConstraints(maxHeight: 280),
                    child: topics.isEmpty
                        ? Padding(
                            padding: const EdgeInsets.symmetric(vertical: 20),
                            child: Text(
                              'No topics found for this subject yet.',
                              style: TrululuTypography.labelSm(context),
                            ),
                          )
                        : ListView.builder(
                            shrinkWrap: true,
                            itemCount: topics.length,
                            itemBuilder: (_, i) {
                              final t = topics[i];
                              final selected = _pickedTopicIds.contains(t.id);
                              return CheckboxListTile(
                                dense: true,
                                contentPadding: EdgeInsets.zero,
                                value: selected,
                                title: Text(
                                  t.title ?? 'Topic',
                                  overflow: TextOverflow.ellipsis,
                                ),
                                onChanged: (_) => setState(() {
                                  if (!selected) {
                                    _pickedTopicIds.add(t.id);
                                  } else {
                                    _pickedTopicIds.remove(t.id);
                                  }
                                }),
                              );
                            },
                          ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      TextButton(
                        onPressed: () =>
                            setState(() => _step = _CheckInStep.askAttendance),
                        child: const Text('Back'),
                      ),
                      const Spacer(),
                      FilledButton(
                        onPressed: _pickedTopicIds.isEmpty || _saving
                            ? null
                            : () => _saveAttended(ctrl),
                        child: Text(
                          _pickedTopicIds.isEmpty
                              ? 'Select lesson'
                              : 'Save (${_pickedTopicIds.length})',
                        ),
                      ),
                    ],
                  ),
                ],
              );
            },
          ),
        _CheckInStep.scheduleRecording => Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Schedule time for recording',
                style: TrululuTypography.headlineMd(context),
              ),
              const SizedBox(height: 4),
              Text(
                'Pick a slot on your Planner to watch ${widget.payload.title} (${widget.payload.durationMinutes} min).',
                style: TrululuTypography.bodyMd(
                  context,
                  color: c.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 14),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  ChoiceChip(
                    label: const Text('Tonight 8 PM'),
                    selected: _watchDate == ctrl.today &&
                        _watchStartMinute == 20 * 60,
                    onSelected: (_) => setState(() {
                      _watchDate = ctrl.today;
                      _watchStartMinute = 20 * 60;
                    }),
                  ),
                  ChoiceChip(
                    label: const Text('Tomorrow 5 PM'),
                    selected: _watchDate == _shiftDay(ctrl.today, 1) &&
                        _watchStartMinute == 17 * 60,
                    onSelected: (_) => setState(() {
                      _watchDate = _shiftDay(ctrl.today, 1);
                      _watchStartMinute = 17 * 60;
                    }),
                  ),
                  ChoiceChip(
                    label: const Text('Tomorrow 8 PM'),
                    selected: _watchDate == _shiftDay(ctrl.today, 1) &&
                        _watchStartMinute == 20 * 60,
                    onSelected: (_) => setState(() {
                      _watchDate = _shiftDay(ctrl.today, 1);
                      _watchStartMinute = 20 * 60;
                    }),
                  ),
                  ActionChip(
                    avatar: const Icon(Icons.calendar_today, size: 15),
                    label: const Text('Pick time'),
                    onPressed: _pickCustomDateTime,
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                'Selected: $_watchDate · ${_formatMinute(_watchStartMinute)} (Sri Lanka)',
                style: TrululuTypography.monoSm(context, color: c.primary),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  TextButton(
                    onPressed: () => Navigator.pop(context),
                    child: const Text('Skip for now'),
                  ),
                  const Spacer(),
                  FilledButton.icon(
                    onPressed:
                        _saving ? null : () => _scheduleRecording(ctrl),
                    icon: const Icon(Icons.schedule, size: 18),
                    label: const Text('Add to Planner'),
                  ),
                ],
              ),
            ],
          ),
      },
    );
  }
}
