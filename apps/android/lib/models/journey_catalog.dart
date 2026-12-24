import 'dart:isolate';

import 'package:flutter/services.dart';

class JourneyNode {
  const JourneyNode({
    required this.id,
    required this.parent,
    required this.subject,
    required this.subjectCode,
    required this.title,
    required this.kind,
    this.reference,
    this.term,
    this.objective,
    this.formula,
    this.conditions,
    this.prerequisiteResearchStatus = 'unresolved',
  });

  final String id;
  final String parent;
  final String subject; // al-2028-subject-X
  final String subjectCode; // pure | applied | physics | chemistry
  final String title;
  final String kind; // unit | lesson | subtopic | concept
  final String? reference;
  final String? term;
  final String? objective;
  final String? formula;
  final String? conditions;
  final String prerequisiteResearchStatus;
}

class JourneyEdge {
  const JourneyEdge({
    required this.from,
    required this.to,
    required this.kind, // 'required' | 'helpful' | 'related'
    required this.reason,
  });

  final String from;
  final String to;
  final String kind;
  final String reason;
}

class JourneyCatalog {
  JourneyCatalog({required this.nodes, required this.edges})
      : byId = {for (final n in nodes) n.id: n};

  final List<JourneyNode> nodes;
  final List<JourneyEdge> edges;
  final Map<String, JourneyNode> byId;

  List<JourneyNode> unitsForSubject(String subjectId) => nodes
      .where((n) => n.subject == subjectId && n.kind == 'unit')
      .toList();

  List<JourneyNode> lessonsForUnit(String unitId) =>
      nodes.where((n) => n.parent == unitId && n.kind == 'lesson').toList();

  List<JourneyNode> conceptsForLesson(String lessonId) {
    final subtopics = nodes
        .where((n) => n.parent == lessonId && n.kind == 'subtopic')
        .map((n) => n.id)
        .toSet();
    return nodes
        .where((n) => subtopics.contains(n.parent) && n.kind == 'concept')
        .toList();
  }

  List<JourneyEdge> prerequisitesOf(String nodeId) =>
      edges.where((e) => e.to == nodeId).toList();

  List<JourneyEdge> unlocksFrom(String nodeId) =>
      edges.where((e) => e.from == nodeId).toList();

  static const _scienceTerms = {
    'physics': ['2.5', '3.5', '4.9', '7.6', '10.2', '11.6'],
    'chemistry': ['3.3', '6.6', '10.3', '12.2', '13.4', '14.8'],
  };
  static const _mathTerms = {
    'pure': [12, 15, 17, 19, 23, 26],
    'applied': [2, 4, 9, 14, 17, 19],
  };

  static int _compareNumeric(String a, String b) {
    final pa = a.split(RegExp(r'[^0-9]+')).where((s) => s.isNotEmpty).map(int.parse).toList();
    final pb = b.split(RegExp(r'[^0-9]+')).where((s) => s.isNotEmpty).map(int.parse).toList();
    for (var i = 0; i < pa.length && i < pb.length; i++) {
      final c = pa[i].compareTo(pb[i]);
      if (c != 0) return c;
    }
    return pa.length.compareTo(pb.length);
  }

  static String? _lessonTerm(String code, String ref, int unitNumber) {
    int idx = -1;
    final sci = _scienceTerms[code];
    if (sci != null) {
      idx = sci.indexWhere((last) => _compareNumeric(ref, last) <= 0);
    } else {
      final math = _mathTerms[code];
      if (math != null) {
        idx = math.indexWhere((last) => unitNumber <= last);
      }
    }
    if (idx < 0) return null;
    return 'Grade ${idx < 3 ? 12 : 13} · Term ${(idx % 3) + 1}';
  }

  static String slug(String title) => title
      .toLowerCase()
      .replaceAll(RegExp(r'[^a-z0-9]+'), '-')
      .replaceAll(RegExp(r'^-|-$'), '');

  /// Parses the bundled NIE A/L 2028 curriculum text files matching
  /// `src/journey-catalog.ts` and `src/journey-dependencies.txt`.
  static Future<JourneyCatalog> loadFromAssets() async {
    final files = await Future.wait([
      rootBundle.loadString('assets/curriculum/journey-pure.txt'),
      rootBundle.loadString('assets/curriculum/journey-applied.txt'),
      rootBundle.loadString('assets/curriculum/journey-physics.txt'),
      rootBundle.loadString('assets/curriculum/journey-chemistry.txt'),
      rootBundle.loadString('assets/curriculum/journey-term2-notes.txt'),
      rootBundle.loadString('assets/curriculum/journey-dependencies.txt'),
    ]);

    final pureText = files[0];
    final appliedText = files[1];
    final physicsText = files[2];
    final chemistryText = files[3];
    final termNotesText = files[4];
    final dependenciesText = files[5];

    return Isolate.run(
      () => parse(
        pureText: pureText,
        appliedText: appliedText,
        physicsText: physicsText,
        chemistryText: chemistryText,
        termNotesText: termNotesText,
        dependenciesText: dependenciesText,
      ),
    );
  }

  static JourneyCatalog parse({
    required String pureText,
    required String appliedText,
    required String physicsText,
    required String chemistryText,
    required String termNotesText,
    required String dependenciesText,
  }) {
    final notes = <String, ({String objective, String? formula, String? conditions, String status})>{};
    for (final raw in termNotesText.split(RegExp(r'\r?\n'))) {
      final line = raw.trim();
      if (line.isEmpty || line.startsWith('#')) continue;
      final parts = line.split(' | ');
      if (parts.length < 5) continue;
      notes[parts[0]] = (
        objective: parts[1],
        formula: parts[2].isEmpty ? null : parts[2],
        conditions: parts[3].isEmpty ? null : parts[3],
        status: parts[4],
      );
    }

    final sources = [
      (subjectId: 'al-2028-subject-0', code: 'pure', text: pureText),
      (subjectId: 'al-2028-subject-1', code: 'applied', text: appliedText),
      (subjectId: 'al-2028-subject-2', code: 'physics', text: physicsText),
      (subjectId: 'al-2028-subject-3', code: 'chemistry', text: chemistryText),
    ];

    final nodes = <JourneyNode>[];
    for (final src in sources) {
      var unitId = '';
      var unitNumber = 0;
      for (final raw in src.text.trim().split(RegExp(r'\r?\n'))) {
        final line = raw.trim();
        if (line.isEmpty) continue;
        final sp = line.indexOf(' ');
        if (sp <= 0) continue;
        final key = line.substring(0, sp);
        final body = line.substring(sp + 1);
        if (key.startsWith('@')) {
          unitId = '${src.code}/unit-${key.substring(1)}';
          unitNumber++;
          nodes.add(JourneyNode(
            id: unitId,
            parent: src.subjectId,
            subject: src.subjectId,
            subjectCode: src.code,
            title: body,
            kind: 'unit',
            reference: RegExp(r'^@\d+$').hasMatch(key) ? key.substring(1) : null,
          ));
          continue;
        }

        final lessonId = '${src.code}/$key';
        final sections = body.split(';');
        final title = sections.first.split(':').first;
        final term = _lessonTerm(src.code, key, unitNumber);
        nodes.add(JourneyNode(
          id: lessonId,
          parent: unitId,
          subject: src.subjectId,
          subjectCode: src.code,
          title: title,
          kind: 'lesson',
          reference: key,
          term: term,
        ));

        final scopeSections =
            sections.length > 1 ? sections.sublist(1) : sections;
        for (final sec in scopeSections) {
          final colon = sec.indexOf(':');
          if (colon <= 0) continue;
          final group = sec.substring(0, colon);
          final conceptsStr = sec.substring(colon + 1);
          final subtopicId = '$lessonId/scope-${slug(group)}';
          nodes.add(JourneyNode(
            id: subtopicId,
            parent: lessonId,
            subject: src.subjectId,
            subjectCode: src.code,
            title: group,
            kind: 'subtopic',
            term: term,
          ));

          for (final concept in conceptsStr.split('|')) {
            final clean = concept.trim();
            if (clean.isEmpty) continue;
            final conceptId = '$lessonId/${slug(clean)}';
            final note = notes[conceptId];
            nodes.add(JourneyNode(
              id: conceptId,
              parent: subtopicId,
              subject: src.subjectId,
              subjectCode: src.code,
              title: clean,
              kind: 'concept',
              reference: key,
              term: term,
              objective: note?.objective,
              formula: note?.formula,
              conditions: note?.conditions,
              prerequisiteResearchStatus: note?.status ?? 'unresolved',
            ));
          }
        }
      }
    }

    final edges = <JourneyEdge>[];
    for (final raw in dependenciesText.split(RegExp(r'\r?\n'))) {
      final line = raw.trim();
      if (line.isEmpty || line.startsWith('#')) continue;
      final parts = line.split(' | ');
      if (parts.length < 2) continue;
      final relation = parts[0];
      final reason = parts[1];
      final match = RegExp(r'^(.+?)\s*([>+~])\s*(.+)$').firstMatch(relation);
      if (match == null) continue;
      final op = match.group(2)!;
      edges.add(JourneyEdge(
        from: match.group(1)!.trim(),
        to: match.group(3)!.trim(),
        kind: op == '>'
            ? 'required'
            : op == '+'
                ? 'helpful'
                : 'related',
        reason: reason,
      ));
    }

    return JourneyCatalog(nodes: nodes, edges: edges);
  }
}
