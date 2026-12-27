import 'package:material_ui/material_ui.dart';

import '../data/workspace_controller.dart';
import '../models/al_logic.dart';
import '../models/journey_catalog.dart';
import '../theme/paper_widgets.dart';
import '../theme/trululu_theme.dart';
import 'app_shell.dart';

/// Screen 6: Academic Journey — matches `screens/journey/AcademicJourney.html`.
/// Driven by the REAL bundled NIE A/L 2028 curriculum text files.
class JourneyScreen extends StatefulWidget {
  const JourneyScreen({
    super.key,
    this.initialSubjectId = 'al-2028-subject-2',
    this.onBackToOutline,
  });

  final String initialSubjectId;
  final VoidCallback? onBackToOutline;

  @override
  State<JourneyScreen> createState() => _JourneyScreenState();
}

class _JourneyScreenState extends State<JourneyScreen> {
  late String _subjectId = widget.initialSubjectId;
  bool _showHistory = false;
  String _query = '';
  double _zoom = 1.0;
  String? _selectedNodeId;
  bool _showDirect = true;
  bool _showHelpful = true;
  bool _crossSubject = false;
  bool _missingOnly = false;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final ctrl = WorkspaceScope.of(context);
    final catalog = ctrl.catalog;

    if (catalog == null) {
      return NotebookGridBackground(
        child: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              CircularProgressIndicator(color: c.primary),
              const SizedBox(height: 12),
              Text('Loading NIE A/L 2028 syllabus...',
                  style: TrululuTypography.labelSm(context)),
            ],
          ),
        ),
      );
    }

    final units = catalog.unitsForSubject(_subjectId);
    final q = _query.trim().toLowerCase();

    // All concepts in this subject matching search
    final matchingConcepts = catalog.nodes
        .where((n) =>
            n.subject == _subjectId &&
            n.kind == 'concept' &&
            (q.isEmpty ||
                n.title.toLowerCase().contains(q) ||
                (n.reference ?? '').toLowerCase().contains(q)))
        .toList();

    final selectedNode = _selectedNodeId != null
        ? catalog.byId[_selectedNodeId!]
        : matchingConcepts.isNotEmpty
            ? matchingConcepts.first
            : null;

    // Pick a clean slice of nodes for the interactive graph canvas
    final canvasNodes = matchingConcepts.take(5).toList();
    final prereqs = selectedNode != null
        ? catalog.prerequisitesOf(selectedNode.id).where((e) {
            if (e.kind == 'required' && !_showDirect) return false;
            if (e.kind == 'helpful' && !_showHelpful) return false;
            if (!_crossSubject &&
                catalog.byId[e.from]?.subject != selectedNode.subject) {
              return false;
            }
            if (_missingOnly) {
              final linked = ctrl.topics
                  .where((t) => t.curriculumKey == e.from && !t.archived)
                  .firstOrNull;
              if (linked != null &&
                  (linked.learning == 'Practicing' ||
                      linked.learning == 'Confident')) {
                return false;
              }
            }
            return true;
          }).toList()
        : const <JourneyEdge>[];
    final unlocks = selectedNode != null
        ? catalog.unlocksFrom(selectedNode.id)
        : const <JourneyEdge>[];

    // Cross-reference real workspace learning state if linked by curriculumKey
    String stateForConcept(JourneyNode node) {
      for (final t in ctrl.topics) {
        if (t.curriculumKey == node.id && !t.archived) return t.learning;
      }
      return 'Open';
    }

    final evidenceHistory = ctrl.learningEvidence.toList()
      ..sort((a, b) => b.created.compareTo(a.created));

    return NotebookGridBackground(
      child: Column(
        children: [
          FrostedTopBar(
            child: Row(
              children: [
                if (widget.onBackToOutline != null)
                  IconButton(
                    icon: Icon(Icons.arrow_back, color: c.onSurface),
                    onPressed: widget.onBackToOutline,
                  ),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Curriculum Map',
                          style: TrululuTypography.headlineMd(context)),
                      Text(
                        '${c.subjectShortLabel(_subjectId)} · ${units.length} units',
                        style: TrululuTypography.labelSm(context),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.all(3),
                  decoration: BoxDecoration(
                    color: c.surfaceContainerHigh,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: c.outline),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _PillTab(
                        label: 'Map',
                        selected: !_showHistory,
                        onTap: () => setState(() => _showHistory = false),
                      ),
                      _PillTab(
                        label: 'History',
                        selected: _showHistory,
                        onTap: () => setState(() => _showHistory = true),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(
                TrululuSpacing.pageMargin,
                TrululuSpacing.md,
                TrululuSpacing.pageMargin,
                160,
              ),
              children: [
                // Search + Subject Switcher
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        onChanged: (v) => setState(() => _query = v),
                        decoration: InputDecoration(
                          hintText: 'Search syllabus concept...',
                          prefixIcon: Icon(Icons.search,
                              size: 18, color: c.onSurfaceVariant),
                          fillColor: c.surfaceContainerLow,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    PopupMenuButton<String>(
                      initialValue: _subjectId,
                      onSelected: (v) => setState(() {
                        _subjectId = v;
                        _selectedNodeId = null;
                      }),
                      itemBuilder: (_) => const [
                        PopupMenuItem(
                            value: 'al-2028-subject-2', child: Text('Physics')),
                        PopupMenuItem(
                            value: 'al-2028-subject-0',
                            child: Text('Pure Maths')),
                        PopupMenuItem(
                            value: 'al-2028-subject-1',
                            child: Text('Applied Maths')),
                        PopupMenuItem(
                            value: 'al-2028-subject-3',
                            child: Text('Chemistry')),
                      ],
                      child: Container(
                        height: 48,
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                        decoration: BoxDecoration(
                          color: c.surfaceContainerLow,
                          borderRadius:
                              BorderRadius.circular(TrululuSpacing.radiusSm),
                          border: Border.all(color: c.outline),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            SubjectDot(
                              color: c.subjectColor(_subjectId),
                              size: 10,
                              outlined: true,
                            ),
                            const SizedBox(width: 6),
                            Text(
                              c.subjectShortLabel(_subjectId),
                              style: TrululuTypography.labelSm(
                                context,
                                color: c.onSurface,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),

                const SizedBox(height: TrululuSpacing.sm),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      FilterChip(
                        label: const Text('Direct'),
                        selected: _showDirect,
                        onSelected: (v) => setState(() => _showDirect = v),
                      ),
                      const SizedBox(width: 6),
                      FilterChip(
                        label: const Text('Helpful'),
                        selected: _showHelpful,
                        onSelected: (v) => setState(() => _showHelpful = v),
                      ),
                      const SizedBox(width: 6),
                      FilterChip(
                        label: const Text('Cross-subject'),
                        selected: _crossSubject,
                        onSelected: (v) => setState(() => _crossSubject = v),
                      ),
                      const SizedBox(width: 6),
                      FilterChip(
                        label: const Text('Missing only'),
                        selected: _missingOnly,
                        onSelected: (v) => setState(() => _missingOnly = v),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: TrululuSpacing.md),

                if (!_showHistory) ...[
                  // Interactive Graph Card with Bezier Dependency Connectors
                  PaperCard(
                    color: c.plannerPaper,
                    padding: const EdgeInsets.all(TrululuSpacing.md),
                    child: Column(
                      children: [
                        Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 10,
                          runSpacing: 6,
                          children: [
                            Wrap(
                              spacing: 10,
                              children: [
                                _LegendDot(color: c.success, label: 'Ready'),
                                _LegendDot(
                                    color: c.warning, label: 'Learning'),
                                _LegendDot(
                                    color: c.onSurfaceVariant,
                                    label: 'Open',
                                    hollow: true),
                              ],
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 4, vertical: 2),
                              decoration: BoxDecoration(
                                color: c.surfaceContainerLow,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: c.outline),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  InkWell(
                                    onTap: () => setState(() =>
                                        _zoom = (_zoom - 0.1).clamp(0.8, 1.2)),
                                    child: const Padding(
                                      padding: EdgeInsets.all(4),
                                      child: Icon(Icons.remove, size: 16),
                                    ),
                                  ),
                                  Text(
                                    '${(_zoom * 100).round()}%',
                                    style: TrululuTypography.monoSm(context),
                                  ),
                                  InkWell(
                                    onTap: () => setState(() =>
                                        _zoom = (_zoom + 0.1).clamp(0.8, 1.2)),
                                    child: const Padding(
                                      padding: EdgeInsets.all(4),
                                      child: Icon(Icons.add, size: 16),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Divider(color: c.outlineVariant),
                        const SizedBox(height: 12),
                        Transform.scale(
                          scale: _zoom,
                          alignment: Alignment.topCenter,
                          child: SizedBox(
                            height: 230,
                            child: Stack(
                              children: [
                                Positioned.fill(
                                  child: CustomPaint(
                                    painter: _BezierEdgePainter(
                                      lineColor: c.onSurface
                                          .withValues(alpha: 0.30),
                                    ),
                                  ),
                                ),
                                if (canvasNodes.isNotEmpty)
                                  Positioned(
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: _GraphNodeTile(
                                            node: canvasNodes[0],
                                            status:
                                                stateForConcept(canvasNodes[0]),
                                            active: selectedNode?.id ==
                                                canvasNodes[0].id,
                                            onTap: () => setState(() =>
                                                _selectedNodeId =
                                                    canvasNodes[0].id),
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        if (canvasNodes.length > 1)
                                          Expanded(
                                            child: _GraphNodeTile(
                                              node: canvasNodes[1],
                                              status: stateForConcept(
                                                  canvasNodes[1]),
                                              active: selectedNode?.id ==
                                                  canvasNodes[1].id,
                                              onTap: () => setState(() =>
                                                  _selectedNodeId =
                                                      canvasNodes[1].id),
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                                if (canvasNodes.length > 2)
                                  Positioned(
                                    top: 84,
                                    left: 44,
                                    right: 44,
                                    child: _GraphNodeTile(
                                      node: canvasNodes[2],
                                      status: stateForConcept(canvasNodes[2]),
                                      active:
                                          selectedNode?.id == canvasNodes[2].id,
                                      highlight: true,
                                      onTap: () => setState(() =>
                                          _selectedNodeId = canvasNodes[2].id),
                                    ),
                                  ),
                                if (canvasNodes.length > 3)
                                  Positioned(
                                    top: 168,
                                    left: 0,
                                    right: 0,
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: _GraphNodeTile(
                                            node: canvasNodes[3],
                                            status:
                                                stateForConcept(canvasNodes[3]),
                                            active: selectedNode?.id ==
                                                canvasNodes[3].id,
                                            onTap: () => setState(() =>
                                                _selectedNodeId =
                                                    canvasNodes[3].id),
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        if (canvasNodes.length > 4)
                                          Expanded(
                                            child: _GraphNodeTile(
                                              node: canvasNodes[4],
                                              status: stateForConcept(
                                                  canvasNodes[4]),
                                              active: selectedNode?.id ==
                                                  canvasNodes[4].id,
                                              onTap: () => setState(() =>
                                                  _selectedNodeId =
                                                      canvasNodes[4].id),
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: TrululuSpacing.md),

                  // Selected Node Detail Sheet
                  if (selectedNode != null)
                    PaperCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${selectedNode.reference ?? 'NIE'} · ${stateForConcept(selectedNode)}',
                            style: TrululuTypography.monoSm(context),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            selectedNode.title,
                            style: TrululuTypography.headlineMd(context),
                          ),
                          if (selectedNode.term != null) ...[
                            const SizedBox(height: 2),
                            Text(
                              selectedNode.term!,
                              style: TrululuTypography.labelSm(context),
                            ),
                          ],
                          if (selectedNode.objective != null) ...[
                            const SizedBox(height: 10),
                            Text(
                              selectedNode.objective!,
                              style: TrululuTypography.bodyMd(
                                context,
                                color: c.onSurfaceVariant,
                              ),
                            ),
                          ],
                          if (selectedNode.formula != null) ...[
                            const SizedBox(height: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 10, vertical: 6),
                              decoration: BoxDecoration(
                                color: c.plannerNote,
                                borderRadius: BorderRadius.circular(
                                    TrululuSpacing.radiusSm),
                                border: Border.all(color: c.outline),
                              ),
                              child: Text(
                                selectedNode.formula!,
                                style: TrululuTypography.monoSm(
                                  context,
                                  color: c.onSurface,
                                ),
                              ),
                            ),
                          ],
                          const SizedBox(height: 12),
                          Text(
                            'Prerequisites (${prereqs.length})',
                            style: TrululuTypography.labelSm(
                              context,
                              color: c.onSurface,
                            ),
                          ),
                          const SizedBox(height: 6),
                          if (prereqs.isEmpty)
                            Text(
                              'No prerequisite links recorded for this concept.',
                              style: TrululuTypography.labelSm(context),
                            )
                          else
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: prereqs.take(4).map((edge) {
                                final target = catalog.byId[edge.from];
                                return Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 8, vertical: 4),
                                  decoration: BoxDecoration(
                                    color: edge.kind == 'required'
                                        ? c.primaryContainer
                                        : c.surfaceContainer,
                                    borderRadius: BorderRadius.circular(
                                        TrululuSpacing.radiusSm),
                                    border: Border.all(color: c.outline),
                                  ),
                                  child: Text(
                                    '${edge.kind == 'required' ? 'Required' : 'Helpful'}: ${target?.title ?? edge.from}',
                                    style: TrululuTypography.labelSm(
                                      context,
                                      color: c.onPrimaryContainer,
                                    ),
                                  ),
                                );
                              }).toList(),
                            ),
                          if (unlocks.isNotEmpty) ...[
                            const SizedBox(height: 12),
                            Text(
                              'Future impact',
                              style: TrululuTypography.labelSm(
                                context,
                                color: c.onSurface,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Unlocks ${unlocks.take(3).map((e) => catalog.byId[e.to]?.title ?? e.to).join(', ')}',
                              style: TrululuTypography.bodyMd(
                                context,
                                color: c.onSurfaceVariant,
                              ),
                            ),
                          ],
                          const SizedBox(height: 16),
                          Row(
                            children: [
                              Expanded(
                                child: SizedBox(
                                  height: 44,
                                  child: FilledButton.icon(
                                    onPressed: () =>
                                        AppShell.maybeOf(context)?.openFocus(
                                      subjectId: _subjectId,
                                      topicTitle: selectedNode.title,
                                      purpose: 'Learning',
                                    ),
                                    icon: Icon(Icons.play_arrow,
                                        size: 18, color: c.onPrimary),
                                    label: Text(
                                      'Start Focus',
                                      style: TrululuTypography.labelLg(
                                        context,
                                        color: c.onPrimary,
                                      ),
                                    ),
                                    style: FilledButton.styleFrom(
                                      backgroundColor: c.primary,
                                      foregroundColor: c.onPrimary,
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(
                                            TrululuSpacing.radiusMd),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: SizedBox(
                                  height: 44,
                                  child: OutlinedButton(
                                    onPressed: () async {
                                      await ctrl.addTopic(
                                        subjectId: _subjectId,
                                        title: selectedNode.title,
                                        curriculumKey: selectedNode.id,
                                        learning: 'Learning',
                                      );
                                      if (context.mounted) {
                                        ScaffoldMessenger.of(context)
                                            .showSnackBar(
                                          SnackBar(
                                            content: Text(
                                              'Added "${selectedNode.title}" to Studies',
                                            ),
                                          ),
                                        );
                                      }
                                    },
                                    style: OutlinedButton.styleFrom(
                                      backgroundColor: c.primaryContainer,
                                      side: BorderSide(color: c.outline),
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(
                                            TrululuSpacing.radiusMd),
                                      ),
                                    ),
                                    child: Text(
                                      'Add to Studies',
                                      style: TrululuTypography.labelLg(
                                        context,
                                        color: c.onPrimaryContainer,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                ] else
                  // Dated Curriculum History
                  PaperCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Dated curriculum history',
                            style: TrululuTypography.titleMd(context)),
                        const SizedBox(height: 8),
                        if (evidenceHistory.isEmpty)
                          Text(
                            'No learning state transitions recorded yet.',
                            style: TrululuTypography.bodyMd(
                              context,
                              color: c.onSurfaceVariant,
                            ),
                          )
                        else
                          Column(
                            children: [
                              for (var i = 0;
                                  i < evidenceHistory.length;
                                  i++) ...[
                                if (i > 0) Divider(color: c.outlineVariant),
                                Padding(
                                  padding:
                                      const EdgeInsets.symmetric(vertical: 8),
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              '${ctrl.topicIndex.byId[evidenceHistory[i].data['topicIdentity']]?.title ?? 'Topic'} → ${evidenceHistory[i].data['resulting']}',
                                              style: TrululuTypography.bodyMd(
                                                  context),
                                            ),
                                            Text(
                                              '${ColomboTime.formatDayMonth(evidenceHistory[i].created.substring(0, 10))} · ${evidenceHistory[i].data['source']}',
                                              style: TrululuTypography.monoSm(
                                                  context),
                                            ),
                                          ],
                                        ),
                                      ),
                                      SubjectDot(
                                        color: evidenceHistory[i]
                                                    .data['resulting'] ==
                                                'Confident'
                                            ? c.success
                                            : c.warning,
                                        size: 10,
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ],
                          ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _PillTab extends StatelessWidget {
  const _PillTab({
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
    return InkWell(
      borderRadius: BorderRadius.circular(999),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: selected ? c.surfaceContainerLow : Colors.transparent,
          borderRadius: BorderRadius.circular(999),
        ),
        child: Text(
          label,
          style: TrululuTypography.labelSm(
            context,
            color: selected ? c.primary : c.onSurfaceVariant,
          ),
        ),
      ),
    );
  }
}

class _LegendDot extends StatelessWidget {
  const _LegendDot({
    required this.color,
    required this.label,
    this.hollow = false,
  });

  final Color color;
  final String label;
  final bool hollow;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 9,
          height: 9,
          decoration: BoxDecoration(
            color: hollow ? Colors.transparent : color,
            shape: BoxShape.circle,
            border: hollow ? Border.all(color: color, width: 1.2) : null,
          ),
        ),
        const SizedBox(width: 4),
        Text(label, style: TrululuTypography.labelSm(context)),
      ],
    );
  }
}

class _GraphNodeTile extends StatelessWidget {
  const _GraphNodeTile({
    required this.node,
    required this.status,
    required this.active,
    required this.onTap,
    this.highlight = false,
  });

  final JourneyNode node;
  final String status;
  final bool active;
  final bool highlight;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.trululu;
    final dotColor = status == 'Confident' || status == 'Practicing'
        ? c.success
        : status == 'Learning'
            ? c.warning
            : c.outline;
    return InkWell(
      borderRadius: BorderRadius.circular(TrululuSpacing.radiusMd),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          color: highlight || active ? c.plannerNote : c.surfaceContainerLow,
          borderRadius: BorderRadius.circular(TrululuSpacing.radiusMd),
          border: Border.all(
            color: active ? c.primary : c.outline,
            width: active ? 2 : 1,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                SubjectDot(color: dotColor, size: 7),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(
                    '${node.reference ?? ''} · $status',
                    overflow: TextOverflow.ellipsis,
                    style: TrululuTypography.monoSm(
                      context,
                      color: active ? c.primary : c.onSurfaceVariant,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 2),
            Text(
              node.title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TrululuTypography.labelSm(context, color: c.onSurface),
            ),
          ],
        ),
      ),
    );
  }
}

class _BezierEdgePainter extends CustomPainter {
  const _BezierEdgePainter({required this.lineColor});
  final Color lineColor;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = lineColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;

    final w = size.width;
    final paths = [
      Path()
        ..moveTo(w * 0.25, 48)
        ..cubicTo(w * 0.25, 72, w * 0.5, 62, w * 0.5, 86),
      Path()
        ..moveTo(w * 0.75, 48)
        ..cubicTo(w * 0.75, 72, w * 0.5, 62, w * 0.5, 86),
      Path()
        ..moveTo(w * 0.5, 134)
        ..cubicTo(w * 0.5, 152, w * 0.25, 146, w * 0.25, 170),
      Path()
        ..moveTo(w * 0.5, 134)
        ..cubicTo(w * 0.5, 152, w * 0.75, 146, w * 0.75, 170),
    ];
    for (final p in paths) {
      canvas.drawPath(p, paint);
    }
  }

  @override
  bool shouldRepaint(covariant _BezierEdgePainter oldDelegate) =>
      oldDelegate.lineColor != lineColor;
}
