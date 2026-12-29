import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/curriculum_analytics.dart';
import '../models/record_models.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';

/// Screen 5: Settings — full parity with web `src/settings.tsx`.
class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  bool _legacyOpen = false;
  String _legacyFilter = 'All';

  Future<void> _exportBackup(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    try {
      final json = ctrl.exportBackupJson();
      final dir = await getTemporaryDirectory();
      final file = File(
          '${dir.path}/studyforge-backup-${ctrl.username}-${ctrl.today}.json');
      await file.writeAsString(json);
      await SharePlus.instance.share(
        ShareParams(
          files: [XFile(file.path)],
          subject: 'StudyForge Backup (v3)',
        ),
      );
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('Export failed: $e')));
      }
    }
  }

  Future<void> _importBackup(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    try {
      final result = await FilePicker.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['json'],
      );
      final path = result.isEmpty ? null : result.first.path;
      if (path == null) return;
      final content = await File(path).readAsString();
      final payload = BackupPayload.parse(content);
      final existingIds = ctrl.records.map((r) => r.id).toSet();
      final addedCount =
          payload.records.where((r) => !existingIds.contains(r.id)).length;
      final dupCount = payload.records.length - addedCount;
      if (!context.mounted) return;
      var replaceMode = false;
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (ctx) => StatefulBuilder(
          builder: (ctx, setLocal) => AlertDialog(
            title: Text('Import backup (v${payload.version})'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${payload.records.length} total records in file'),
                Text('$addedCount new · $dupCount already present'),
                const SizedBox(height: 12),
                DropdownButtonFormField<bool>(
                  initialValue: replaceMode,
                  decoration: const InputDecoration(labelText: 'Import mode'),
                  items: const [
                    DropdownMenuItem(
                        value: false, child: Text('Merge (keep existing)')),
                    DropdownMenuItem(
                        value: true, child: Text('Restore (replace all)')),
                  ],
                  onChanged: (v) => setLocal(() => replaceMode = v ?? false),
                ),
              ],
            ),
            actions: [
              TextButton(
                  onPressed: () => Navigator.pop(ctx, false),
                  child: const Text('Cancel')),
              FilledButton(
                  onPressed: () => Navigator.pop(ctx, true),
                  child: const Text('Import')),
            ],
          ),
        ),
      );
      if (confirmed == true && context.mounted) {
        final count = await ctrl.importBackupJson(content, replace: replaceMode);
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Imported $count records.')),
          );
        }
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('Import failed: $e')));
      }
    }
  }

  Future<void> _editNumberRule(
    BuildContext context, {
    required String label,
    required int current,
    required int min,
    required int max,
    required Future<void> Function(int value) onSave,
  }) async {
    final next = await showManagedDialog<int>(
      context: context,
      builder: (ctx, scope) {
        final textCtrl = scope.controller('value', text: current.toString());
        String? err;
        return StatefulBuilder(
          builder: (ctx, setLocal) => AlertDialog(
            title: Text(label),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: textCtrl,
                  keyboardType: TextInputType.number,
                  autofocus: true,
                  decoration: InputDecoration(
                    suffixText: 'min ($min–$max)',
                    errorText: err,
                  ),
                ),
              ],
            ),
            actions: [
              TextButton(
                  onPressed: () => safePop(ctx),
                  child: const Text('Cancel')),
              FilledButton(
                onPressed: () {
                  final val = int.tryParse(textCtrl.text.trim());
                  if (val == null || val < min || val > max) {
                    setLocal(() => err = 'Enter a number from $min to $max.');
                    return;
                  }
                  safePop(ctx, val);
                },
                child: const Text('Save'),
              ),
            ],
          ),
        );
      },
    );
    if (next != null) await onSave(next);
  }

  Future<void> _editIntervals(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    final saved = await showManagedDialog<List<int>>(
      context: context,
      builder: (ctx, scope) {
        final textCtrl = scope.controller(
          'intervals',
          text: ctrl.preferences.intervals.join(', '),
        );
        String? err;
        return StatefulBuilder(
          builder: (ctx, setLocal) => AlertDialog(
            title: const Text('Spaced intervals (7 values)'),
            content: TextField(
              controller: textCtrl,
              decoration: InputDecoration(
                helperText: 'Must start at 1, strictly increasing, max 365',
                errorText: err,
              ),
            ),
            actions: [
              TextButton(
                  onPressed: () => safePop(ctx),
                  child: const Text('Cancel')),
              FilledButton(
                onPressed: () {
                  final parsed = textCtrl.text
                      .split(',')
                      .map((s) => int.tryParse(s.trim()))
                      .whereType<int>()
                      .toList();
                  if (!StudySchema.isValidIntervals(parsed)) {
                    setLocal(
                      () => err =
                          'Enter 7 strictly increasing numbers starting with 1.',
                    );
                    return;
                  }
                  safePop(ctx, parsed);
                },
                child: const Text('Save'),
              ),
            ],
          ),
        );
      },
    );
    if (saved != null) await ctrl.updatePreferences(intervals: saved);
  }

  Future<void> _editCatchUpTarget(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    final existing = ctrl.activeCatchUpTarget;
    final current = existing != null
        ? CatchUpTargetConfig.fromRecord(existing)
        : CatchUpTargetConfig(
            title: 'Grade 12 · 2nd Term Test',
            deadline: ColomboTime.shiftDay(ctrl.today, 30),
          );

    var rounds = current.revisionRounds;
    var subjectScope = current.subjectScope;
    String? error;

    final result = await showManagedDialog<({
      String title,
      String deadline,
      double coveragePercent,
      double learningHoursPerPeriod,
      double revisionHoursPerPeriod,
      double bufferPercent,
    })>(
      context: context,
      builder: (ctx, scope) {
        final titleCtrl = scope.controller('title', text: current.title);
        final deadlineCtrl =
            scope.controller('deadline', text: current.deadline);
        final covCtrl = scope.controller(
          'cov',
          text: current.coveragePercent.round().toString(),
        );
        final learnHrsCtrl = scope.controller(
          'learnHrs',
          text: current.learningHoursPerPeriod.toStringAsFixed(2),
        );
        final revHrsCtrl = scope.controller(
          'revHrs',
          text: current.revisionHoursPerPeriod.toStringAsFixed(2),
        );
        final bufferCtrl = scope.controller(
          'buffer',
          text: current.bufferPercent.round().toString(),
        );
        return StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Catch-up target'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (error != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Text(
                      error!,
                      style: TextStyle(color: ctx.trululu.error),
                    ),
                  ),
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Target title',
                    hintText: 'e.g. Grade 12 2nd Term Test',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: deadlineCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Target deadline (YYYY-MM-DD)',
                    suffixIcon: Icon(Icons.calendar_today, size: 16),
                  ),
                  readOnly: true,
                  onTap: () async {
                    final parsed = DateTime.tryParse(deadlineCtrl.text);
                    final now = DateTime.now();
                    final picked = await showDatePicker(
                      context: ctx,
                      initialDate: (parsed != null && !parsed.isBefore(now))
                          ? parsed
                          : now.add(const Duration(days: 30)),
                      firstDate: now,
                      lastDate: now.add(const Duration(days: 730)),
                    );
                    if (picked != null) {
                      setLocal(() {
                        deadlineCtrl.text =
                            '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
                      });
                    }
                  },
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: const [
                    'all',
                    'combined-maths',
                    'al-2028-subject-2',
                    'al-2028-subject-3',
                  ].contains(subjectScope)
                      ? subjectScope
                      : 'all',
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Scope'),
                  items: const [
                    DropdownMenuItem(value: 'all', child: Text('All subjects')),
                    DropdownMenuItem(
                        value: 'combined-maths', child: Text('Combined Maths')),
                    DropdownMenuItem(
                        value: 'al-2028-subject-2', child: Text('Physics')),
                    DropdownMenuItem(
                        value: 'al-2028-subject-3', child: Text('Chemistry')),
                  ],
                  onChanged: (v) => setLocal(() => subjectScope = v ?? 'all'),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: covCtrl,
                        keyboardType: TextInputType.number,
                        decoration:
                            const InputDecoration(labelText: 'Coverage %'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: DropdownButtonFormField<int>(
                        initialValue: rounds,
                        isExpanded: true,
                        decoration:
                            const InputDecoration(labelText: 'Rev rounds'),
                        items: const [
                          DropdownMenuItem(value: 0, child: Text('0')),
                          DropdownMenuItem(value: 1, child: Text('1')),
                          DropdownMenuItem(value: 2, child: Text('2')),
                          DropdownMenuItem(value: 3, child: Text('3')),
                        ],
                        onChanged: (v) => setLocal(() => rounds = v ?? 1),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: learnHrsCtrl,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'Learn hrs/p',
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: revHrsCtrl,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'Rev hrs/p',
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: bufferCtrl,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Safety buffer %',
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => safePop(ctx),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () {
                if (!RegExp(r'^\d{4}-\d{2}-\d{2}$')
                    .hasMatch(deadlineCtrl.text.trim())) {
                  setLocal(() => error = 'Pick a valid deadline date.');
                  return;
                }
                safePop(ctx, (
                  title: titleCtrl.text,
                  deadline: deadlineCtrl.text.trim(),
                  coveragePercent: double.tryParse(covCtrl.text.trim()) ?? 100,
                  learningHoursPerPeriod:
                      double.tryParse(learnHrsCtrl.text.trim()) ?? 0.75,
                  revisionHoursPerPeriod:
                      double.tryParse(revHrsCtrl.text.trim()) ?? 0.25,
                  bufferPercent: double.tryParse(bufferCtrl.text.trim()) ?? 10,
                ));
              },
              child: const Text('Save target'),
            ),
          ],
        ),
        );
      },
    );
    if (result != null && context.mounted) {
      try {
        await ctrl.saveCatchUpTarget(
          title: result.title,
          deadline: result.deadline,
          coveragePercent: result.coveragePercent,
          learningHoursPerPeriod: result.learningHoursPerPeriod,
          revisionHoursPerPeriod: result.revisionHoursPerPeriod,
          bufferPercent: result.bufferPercent,
          revisionRounds: rounds,
          subjectScope: subjectScope,
        );
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content:
                  Text('Catch-up target saved · Deadline ${result.deadline}'),
            ),
          );
        }
      } catch (e) {
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Could not save target: $e')),
          );
        }
      }
    }
  }

  Future<void> _editRoutine(BuildContext context) async {
    final ctrl = WorkspaceScope.of(context);
    final r = ctrl.preferences.personalRoutine ?? PersonalRoutine.defaults;
    final days = r.schoolWeekdays.toSet();
    var studyStartH = r.schoolStudyStartMinute ~/ 60;
    var studyEndH = r.schoolStudyEndMinute ~/ 60;
    var leaveH = r.leaveMinute ~/ 60;
    var returnH = r.returnMinute ~/ 60;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Personal routine'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('School weekdays'),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 4,
                  children: [
                    for (final pair in [
                      (1, 'M'),
                      (2, 'T'),
                      (3, 'W'),
                      (4, 'T'),
                      (5, 'F'),
                      (6, 'S'),
                      (7, 'S'),
                    ])
                      FilterChip(
                        label: Text(pair.$2),
                        selected: days.contains(pair.$1),
                        onSelected: (sel) => setLocal(() {
                          if (sel) {
                            days.add(pair.$1);
                          } else {
                            days.remove(pair.$1);
                          }
                        }),
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<int>(
                        initialValue: leaveH,
                        decoration:
                            const InputDecoration(labelText: 'Leave school'),
                        items: [
                          for (var h = 5; h <= 10; h++)
                            DropdownMenuItem(value: h, child: Text('$h:00')),
                        ],
                        onChanged: (v) => setLocal(() => leaveH = v ?? 6),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: DropdownButtonFormField<int>(
                        initialValue: returnH,
                        decoration: const InputDecoration(labelText: 'Return'),
                        items: [
                          for (var h = 12; h <= 17; h++)
                            DropdownMenuItem(value: h, child: Text('$h:00')),
                        ],
                        onChanged: (v) => setLocal(() => returnH = v ?? 15),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<int>(
                        initialValue: studyStartH,
                        decoration:
                            const InputDecoration(labelText: 'Study start'),
                        items: [
                          for (var h = 15; h <= 21; h++)
                            DropdownMenuItem(value: h, child: Text('$h:00')),
                        ],
                        onChanged: (v) => setLocal(() => studyStartH = v ?? 16),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: DropdownButtonFormField<int>(
                        initialValue: studyEndH,
                        decoration:
                            const InputDecoration(labelText: 'Study end'),
                        items: [
                          for (var h = 18; h <= 23; h++)
                            DropdownMenuItem(value: h, child: Text('$h:00')),
                        ],
                        onChanged: (v) => setLocal(() => studyEndH = v ?? 22),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: const Text('Cancel')),
            FilledButton(
                onPressed: () => Navigator.pop(ctx, true),
                child: const Text('Save')),
          ],
        ),
      ),
    );
    if (saved == true &&
        leaveH < returnH &&
        returnH <= studyStartH &&
        studyStartH < studyEndH) {
      await ctrl.updatePreferences(
        personalRoutine: PersonalRoutine(
          schoolWeekdays: (days.toList()..sort()),
          wakeMinute: (leaveH - 1).clamp(0, 23) * 60,
          leaveMinute: leaveH * 60,
          returnMinute: returnH * 60,
          schoolStudyStartMinute: studyStartH * 60,
          schoolStudyEndMinute: studyEndH * 60,
          bedtimeMinute: studyEndH * 60,
          nonSchoolStudyStartMinute: r.nonSchoolStudyStartMinute,
          nonSchoolStudyEndMinute: r.nonSchoolStudyEndMinute,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    final prefs = ctrl.preferences;
    final routine = prefs.personalRoutine ?? PersonalRoutine.defaults;

    final legacyKinds = {
      'deck',
      'card',
      'review',
      'goal',
      'problem',
      'attempt',
    };
    final legacyRecords = ctrl.records
        .where((r) =>
            !StudySchema.isTempSubjectWorkItem(r) &&
            (r.track == 'ai-olympiads' || legacyKinds.contains(r.kind)))
        .where((r) => switch (_legacyFilter) {
              'AI Olympiads' => r.track == 'ai-olympiads',
              'Flashcards' =>
                r.kind == 'deck' || r.kind == 'card' || r.kind == 'review',
              'Goals' => r.kind == 'goal',
              _ => true,
            })
        .toList();

    return Scaffold(
      body: NotebookGridBackground(
        child: Column(
          children: [
            FrostedTopBar(
              child: Row(
                children: [
                  IconButton(
                    icon: Icon(Icons.arrow_back, color: c.onSurface),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  const SizedBox(width: 4),
                  Text('Settings', style: TrululuTypography.display(context)),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(TrululuSpacing.pageMargin),
                children: [
                  // 1. Account & sync
                  _SectionLabel('Workspace & sync'),
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '${ctrl.username} · ${ctrl.mode == WorkspaceMode.cloud ? 'Private cloud' : 'Local device'}',
                                    style: TrululuTypography.titleMd(context),
                                  ),
                                  Text(
                                    'Asia/Colombo (+05:30) · ${ctrl.records.length} records',
                                    style: TrululuTypography.monoSm(context),
                                  ),
                                ],
                              ),
                            ),
                            SyncBadge(
                              label: ctrl.syncLabel,
                              dotColor: ctrl.mode == WorkspaceMode.cloud &&
                                      !ctrl.fromCache
                                  ? c.success
                                  : c.warning,
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'Cached records are readable offline. Saving requires a connection. The timer runs locally.',
                          style: TrululuTypography.labelSm(context),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.section),

                  // 2. Appearance
                  _SectionLabel('Appearance'),
                  PaperCard(
                    child: Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        color: c.surfaceContainerHigh,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: c.outline),
                      ),
                      child: Row(
                        children: [
                          _ThemeOption(
                            label: 'Light',
                            selected: ctrl.themeMode == ThemeMode.light,
                            onTap: () => ctrl.setThemeMode(ThemeMode.light),
                          ),
                          _ThemeOption(
                            label: 'Dark',
                            selected: ctrl.themeMode == ThemeMode.dark,
                            onTap: () => ctrl.setThemeMode(ThemeMode.dark),
                          ),
                          _ThemeOption(
                            label: 'System',
                            selected: ctrl.themeMode == ThemeMode.system,
                            onTap: () => ctrl.setThemeMode(ThemeMode.system),
                          ),
                        ],
                      ),
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.section),

                  // 3. Study & review rules
                  _SectionLabel('Study & review rules'),
                  PaperCard(
                    padding: EdgeInsets.zero,
                    child: Column(
                      children: [
                        _SettingRow(
                          title: 'Daily independent target',
                          value: '${prefs.dailyTargetMinutes}m',
                          valueColor: c.primary,
                          onTap: () => _editNumberRule(
                            context,
                            label: 'Daily independent target',
                            current: prefs.dailyTargetMinutes,
                            min: 0,
                            max: 1440,
                            onSave: (v) =>
                                ctrl.updatePreferences(dailyTargetMinutes: v),
                          ),
                        ),
                        Divider(color: c.outlineVariant),
                        _SettingRow(
                          title: 'Daily review budget',
                          value: '${prefs.reviewBudgetMinutes}m',
                          valueColor: c.primary,
                          onTap: () => _editNumberRule(
                            context,
                            label: 'Daily review budget',
                            current: prefs.reviewBudgetMinutes,
                            min: 0,
                            max: 240,
                            onSave: (v) =>
                                ctrl.updatePreferences(reviewBudgetMinutes: v),
                          ),
                        ),
                        Divider(color: c.outlineVariant),
                        _SettingRow(
                          title: 'Default review estimate',
                          value: '${prefs.reviewEstimateMinutes}m',
                          valueColor: c.primary,
                          onTap: () => _editNumberRule(
                            context,
                            label: 'Default review estimate',
                            current: prefs.reviewEstimateMinutes,
                            min: 1,
                            max: 120,
                            onSave: (v) => ctrl.updatePreferences(
                                reviewEstimateMinutes: v),
                          ),
                        ),
                        Divider(color: c.outlineVariant),
                        _SettingRow(
                          title: 'Spaced intervals (days)',
                          value: prefs.intervals.join(', '),
                          valueColor: c.onSurfaceVariant,
                          onTap: () => _editIntervals(context),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.section),

                  // 3b. Catch-up target (infrequent configuration lives here!)
                  _SectionLabel('Catch-up target'),
                  Builder(builder: (_) {
                    final targetRec = ctrl.activeCatchUpTarget;
                    final cfg = targetRec != null
                        ? CatchUpTargetConfig.fromRecord(targetRec)
                        : null;
                    return PaperCard(
                      padding: EdgeInsets.zero,
                      child: Column(
                        children: [
                          _SettingRow(
                            title: 'Target exam / goal',
                            value: cfg?.title ?? 'Not set',
                            valueColor: cfg != null ? c.onSurface : c.primary,
                            onTap: () => _editCatchUpTarget(context),
                          ),
                          Divider(color: c.outlineVariant),
                          _SettingRow(
                            title: 'Target deadline',
                            value: cfg?.deadline ?? 'Choose date',
                            valueColor: c.primary,
                            onTap: () => _editCatchUpTarget(context),
                          ),
                          if (cfg != null) ...[
                            Divider(color: c.outlineVariant),
                            _SettingRow(
                              title: 'Coverage · buffer · rev rounds',
                              value:
                                  '${cfg.coveragePercent.round()}% · +${cfg.bufferPercent.round()}% · ${cfg.revisionRounds}x',
                              valueColor: c.onSurfaceVariant,
                              onTap: () => _editCatchUpTarget(context),
                            ),
                          ],
                        ],
                      ),
                    );
                  }),

                  const SizedBox(height: TrululuSpacing.section),

                  // 4. Class / Tuition tracking per subject
                  _SectionLabel('Class tracking by subject'),
                  PaperCard(
                    padding: EdgeInsets.zero,
                    child: Column(
                      children: [
                        for (final pair in [
                          ('al-2028-subject-0', 'Pure Mathematics'),
                          ('al-2028-subject-1', 'Applied Mathematics'),
                          ('al-2028-subject-2', 'Physics'),
                          ('al-2028-subject-3', 'Chemistry'),
                        ])
                          SwitchListTile(
                            title: Text(pair.$2,
                                style: TrululuTypography.bodyMd(context)),
                            value: prefs.tuitionEnabled[pair.$1] ?? true,
                            onChanged: (v) => ctrl.setTuitionEnabled(pair.$1, v),
                          ),
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.section),

                  // 5. Personal routine
                  _SectionLabel('Personal routine'),
                  PaperCard(
                    padding: EdgeInsets.zero,
                    child: Column(
                      children: [
                        _SettingRow(
                          title: 'School window',
                          value:
                              '${ColomboTime.formatMinutesOfDay(routine.leaveMinute)}–${ColomboTime.formatMinutesOfDay(routine.returnMinute)}',
                          valueColor: c.onSurfaceVariant,
                          onTap: () => _editRoutine(context),
                        ),
                        Divider(color: c.outlineVariant),
                        _SettingRow(
                          title: 'Evening study window',
                          value:
                              '${ColomboTime.formatMinutesOfDay(routine.schoolStudyStartMinute)}–${ColomboTime.formatMinutesOfDay(routine.schoolStudyEndMinute)}',
                          valueColor: c.primary,
                          onTap: () => _editRoutine(context),
                        ),
                      ],
                    ),
                  ),

                  if (ctrl.invalidCount > 0) ...[
                    const SizedBox(height: TrululuSpacing.section),
                    PaperCard(
                      borderColor: c.error,
                      child: Text(
                        '${ctrl.invalidCount} unreadable record(s) skipped during sync.',
                        style: TrululuTypography.bodyMd(context, color: c.error),
                      ),
                    ),
                  ],

                  const SizedBox(height: TrululuSpacing.section),

                  // 6. Legacy Archive (read-only)
                  PaperCard(
                    padding: EdgeInsets.zero,
                    child: Column(
                      children: [
                        ListTile(
                          title: Text('Legacy archive (${legacyRecords.length})',
                              style: TrululuTypography.bodyMd(context)),
                          subtitle: const Text(
                              'Read-only AI Olympiads, flashcards & goals'),
                          trailing: Icon(_legacyOpen
                              ? Icons.expand_less
                              : Icons.expand_more),
                          onTap: () =>
                              setState(() => _legacyOpen = !_legacyOpen),
                        ),
                        if (_legacyOpen) ...[
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            child: Wrap(
                              spacing: 6,
                              children: ['All', 'AI Olympiads', 'Flashcards', 'Goals']
                                  .map((f) => ChoiceChip(
                                        label: Text(f),
                                        selected: _legacyFilter == f,
                                        onSelected: (_) =>
                                            setState(() => _legacyFilter = f),
                                      ))
                                  .toList(),
                            ),
                          ),
                          for (final r in legacyRecords.take(20))
                            ListTile(
                              title: Text(r.title ?? r.kind),
                              subtitle: Text('${r.track} · ${r.kind}'),
                            ),
                        ],
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.section),

                  // 7. Backups & Sign out
                  PaperCard(
                    padding: EdgeInsets.zero,
                    child: Column(
                      children: [
                        ListTile(
                          title: Text('Export JSON backup (v3)',
                              style: TrululuTypography.bodyMd(context)),
                          trailing: Icon(Icons.chevron_right,
                              color: c.onSurfaceVariant),
                          onTap: () => _exportBackup(context),
                        ),
                        Divider(color: c.outlineVariant),
                        ListTile(
                          title: Text('Import JSON backup (Merge / Restore)',
                              style: TrululuTypography.bodyMd(context)),
                          trailing: Icon(Icons.upload_file_outlined,
                              color: c.onSurfaceVariant),
                          onTap: () => _importBackup(context),
                        ),
                        Divider(color: c.outlineVariant),
                        ListTile(
                          title: Text('Sign out',
                              style: TrululuTypography.bodyMd(context,
                                  color: c.error)),
                          trailing: Icon(Icons.logout, color: c.error),
                          onTap: () async {
                            await ctrl.signOut();
                            if (context.mounted) {
                              Navigator.of(context)
                                  .popUntil((route) => route.isFirst);
                            }
                          },
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);
  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 4, bottom: 8),
      child: Text(text, style: TrululuTypography.labelSm(context)),
    );
  }
}

class _ThemeOption extends StatelessWidget {
  const _ThemeOption({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Container(
          height: 36,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: selected ? c.surfaceContainerLow : Colors.transparent,
            borderRadius: BorderRadius.circular(999),
            border: selected ? Border.all(color: c.outline) : null,
          ),
          child: Text(
            label,
            style: TrululuTypography.labelSm(
              context,
              color: selected ? c.primary : c.onSurfaceVariant,
            ),
          ),
        ),
      ),
    );
  }
}

class _SettingRow extends StatelessWidget {
  const _SettingRow({
    required this.title,
    required this.value,
    required this.valueColor,
    this.onTap,
  });

  final String title;
  final String value;
  final Color valueColor;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: TrululuSpacing.md,
          vertical: 14,
        ),
        child: Row(
          children: [
            Expanded(
              child: Text(
                title,
                style: TrululuTypography.bodyMd(context),
              ),
            ),
            const SizedBox(width: 10),
            Flexible(
              child: Text(
                value,
                textAlign: TextAlign.end,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TrululuTypography.monoSm(context, color: valueColor),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
