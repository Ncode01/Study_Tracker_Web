import 'dart:math' as math;

import 'package:flutter/foundation.dart' show debugPrint, kDebugMode;

import 'al_logic.dart';
import 'journey_catalog.dart';
import 'record_models.dart';

/// Official NIE 2017 A/L period allocations mirroring `src/curriculum-weights.ts`.
class CurriculumPeriods {
  static const weightVersion = 'nie-2017-periods-2';

  static const physicsUnits = [
    30, 110, 100, 60, 20, 60, 40, 70, 40, 40, 30,
  ];
  static const chemistryUnits = [
    35, 35, 37, 32, 41, 64, 17, 46, 46, 14, 41, 94, 33, 65,
  ];

  static const physicsLessons = [
    [2, 4, 4, 12, 8],
    [18, 12, 20, 12, 15, 13, 10, 10],
    [15, 8, 15, 12, 10, 5, 5, 5, 15],
  ];
  // Reconciled against official NIE Grade 12 Chemistry competency-level periods:
  // Unit 1: 6+3+8+6+12 = 35 | Unit 2: 14+11+10 = 35 | Unit 3: 9+10+18 = 37
  static const chemistryLessons = [
    [6, 3, 8, 6, 12],
    [14, 11, 10],
    [9, 10, 18],
  ];
  // Units 4–6 official NIE allocations mapped onto catalog sub-lessons:
  // Unit 4 (32): 4.1=1, 4.2=10, 4.3=7, 4.4=6, 4.5=8
  // Unit 5 (41): 5.1=4, 5.2=22, 5.3=10, 5.4=5
  // Unit 6 (64): 6.1=10 (s-elem), 6.2=24 (p-block), 6.3=8 (s-comp), 6.4=8, 6.5=6, 6.6=8
  static const Map<String, ({String pool, double periods, List<String> lessons})>
      chemistryPools = {
    'chemistry/4.1': (
      pool: 'chemistry/4.1',
      periods: 1,
      lessons: ['chemistry/4.1'],
    ),
    'chemistry/4.2': (
      pool: 'chemistry/4.2',
      periods: 10,
      lessons: ['chemistry/4.2'],
    ),
    'chemistry/4.3': (
      pool: 'chemistry/4.3',
      periods: 7,
      lessons: ['chemistry/4.3'],
    ),
    'chemistry/4.4': (
      pool: 'chemistry/4.4',
      periods: 6,
      lessons: ['chemistry/4.4'],
    ),
    'chemistry/4.5': (
      pool: 'chemistry/4.5',
      periods: 8,
      lessons: ['chemistry/4.5'],
    ),
    'chemistry/5.1': (
      pool: 'chemistry/5.1',
      periods: 4,
      lessons: ['chemistry/5.1'],
    ),
    'chemistry/5.2': (
      pool: 'chemistry/5.2',
      periods: 22,
      lessons: ['chemistry/5.2'],
    ),
    'chemistry/5.3': (
      pool: 'chemistry/5.3',
      periods: 10,
      lessons: ['chemistry/5.3'],
    ),
    'chemistry/5.4': (
      pool: 'chemistry/5.4',
      periods: 5,
      lessons: ['chemistry/5.4'],
    ),
    'chemistry/6.1': (
      pool: 'chemistry/6.1',
      periods: 10,
      lessons: ['chemistry/6.1'],
    ),
    'chemistry/6.2': (
      pool: 'chemistry/6.2',
      periods: 24,
      lessons: ['chemistry/6.2'],
    ),
    'chemistry/6.3': (
      pool: 'chemistry/6.3',
      periods: 8,
      lessons: ['chemistry/6.3'],
    ),
    'chemistry/6.4': (
      pool: 'chemistry/6.4',
      periods: 8,
      lessons: ['chemistry/6.4'],
    ),
    'chemistry/6.5': (
      pool: 'chemistry/6.5',
      periods: 6,
      lessons: ['chemistry/6.5'],
    ),
    'chemistry/6.6': (
      pool: 'chemistry/6.6',
      periods: 8,
      lessons: ['chemistry/6.6'],
    ),
  };

  static const Map<String, double> mathsPeriods = {
    'pure/1.1–1.2': 2,
    'pure/2.1–2.2': 4,
    'pure/8.1–8.2': 2,
    'pure/17.1–17.2': 3,
    'pure/9.1–9.4': 12,
    'pure/11.1': 1,
    'pure/11.2': 6,
    'pure/4.1–4.3': 7,
    'pure/10.1–10.4': 14,
    'pure/5.1': 6,
    'pure/6.1': 1,
    'pure/7.1–7.3': 14,
    'pure/9.5': 4,
    'pure/3.1–3.2': 25,
    'pure/12.1–12.3': 8,
    'pure/13.1–13.8': 18,
    'pure/14.1–14.8': 30,
    'pure/15.1–15.4': 15,
    'pure/18.1–18.5': 16,
    'pure/16.1–16.9': 28,
    'pure/26.1,27.1–27.5': 15,
    'pure/24.1–24.5': 15,
    'pure/19.1': 5,
    'pure/20.1–21.2': 18,
    'pure/22.1–22.3': 12,
    'pure/23': 18,
    'pure/25.1–25.4': 14,
    'applied/1.1–1.4': 14,
    'applied/2.1–2.3': 11,
    'applied/2.4–2.7': 23,
    'applied/3.1–3.3': 23,
    'applied/3.7': 10,
    'applied/2.8': 8,
    'applied/2.9': 10,
    'applied/3.4–3.6': 22,
    'applied/3.8': 17,
    'applied/2.10': 10,
    'applied/2.11': 10,
    'applied/3.11–3.13': 16,
    'applied/3.9–3.10': 10,
    'applied/3.14–3.16': 20,
    'applied/4.1–4.2': 10,
    'applied/3.17–3.19': 18,
    'applied/2.12–2.17': 20,
    'applied/4.3–4.5': 18,
    'applied/5.1–5.9': 18,
  };

  static String _normalizeTitle(String raw) => raw
      .toLowerCase()
      .replaceAll(RegExp(r'[^a-z0-9]+'), ' ')
      .trim();

  /// Exact period weights per normalized Grade 12 Chemistry sub-topic title
  /// covering both the attached NIE CSV titles and the legacy 66-sub-topic
  /// titles (244 periods across Units 1–6).
  static const Map<String, double> chemistrySubTopicPeriods = {
    // Unit 1: Atomic Structure (35p) -> 1.1=6/4, 1.2=3/2, 1.3=8/3, 1.4=6/2, 1.5=12/1
    'cathode and positive rays': 1.5,
    'atomic particles and atomic models': 1.5,
    'atomic number mass number and nuclides': 1.5,
    'isotopes and relative atomic mass': 1.5,
    'electromagnetic radiation and photons': 1.5,
    'wave particle duality': 1.5,
    'bohr model and hydrogen spectrum': 8.0 / 3.0,
    'successive ionisation energies': 8.0 / 3.0,
    'quantum numbers and atomic orbitals': 8.0 / 3.0,
    'principles of electronic configuration': 3.0,
    'principles of electronic configuration aufbau pauli hund': 3.0,
    'ground state electronic configurations of atoms and ions': 3.0,
    'ground state electronic configurations z 1 to 54 and ions': 3.0,
    'electronic configuration and periodic trends': 12.0,
    'periodic table blocks and periodic trends': 12.0,
    // Unit 2: Structure & Bonding (35p) -> 2.1=14, 2.2=11, 2.3=10
    'ionic covalent dative and metallic bonding': 7.0,
    'lewis structures formal charge resonance and polarity': 7.0,
    'vsepr theory and shapes of molecules ions': 5.5,
    'hybridisation sp sp2 sp3 and sigma pi bonds': 5.5,
    'secondary intermolecular interactions and lattice properties': 10.0,
    // Legacy Unit 2 8-sub-topic split
    'ionic bonding and ionic lattices': 3.5,
    'covalent and dative covalent bonding': 3.5,
    'lewis structures formal charge and resonance': 3.5,
    'metallic bonding electronegativity and bond polarity': 3.5,
    'vsepr theory and shapes of molecules': 5.5,
    'hybridisation of atomic orbitals': 5.5,
    'secondary intermolecular interactions': 5.0,
    'structure property relationships of solids': 5.0,
    // Unit 3: Chemical Calculations (37p) -> 3.1=9, 3.2=10, 3.3=18 (new CSV)
    'oxidation numbers and iupac inorganic nomenclature': 4.5,
    'mole concept avogadro constant empirical molecular formulae': 4.5,
    'balancing chemical and redox equations': 10.0,
    'stoichiometry limiting reagents yield and purity': 9.0,
    'solution concentration units preparation and titrations': 9.0,
    // Legacy Unit 3 15-sub-topic split (3.1=10/3, 3.2=7/2, 3.3=20/10)
    'oxidation numbers and iupac nomenclature': 10.0 / 3.0,
    'mole concept and avogadro constant': 10.0 / 3.0,
    'empirical and molecular formulae': 10.0 / 3.0,
    'balancing chemical equations by inspection': 3.5,
    'balancing redox equations': 3.5,
    'stoichiometry limiting reagents and percentage yield': 2.0,
    'composition and concentration of solutions': 2.0,
    'preparation of solutions and dilutions': 2.0,
    'acid base titrations': 2.0,
    'redox and precipitation titrations': 2.0,
    'back titrations and mixture analysis': 2.0,
    'gravimetric and gas volume stoichiometry': 2.0,
    'water of crystallisation calculations': 2.0,
    'percentage purity of samples': 2.0,
    'industrial and laboratory solution applications': 2.0,
    // Unit 4: Gaseous State (32p) -> new CSV 4.1=1, 4.2=10, 4.3=7, 4.4=6, 4.5=8
    'organization of particles in the three states of matter': 1.0,
    'ideal gas laws boyle charles avogadro and pv nrt': 10.0,
    'kinetic molecular theory and molecular speed distribution': 7.0,
    'dalton s law of partial pressures and graham s law': 6.0,
    'real gases compressibility factor van der waals liquefaction': 8.0,
    // Legacy Unit 4 10-sub-topic split
    'ideal gas laws boyle charles avogadro': 3.5,
    'ideal gas equation and molar volume': 3.5,
    'dalton s law of partial pressures': 3.5,
    'graham s law of effusion and diffusion': 3.5,
    'kinetic molecular theory of gases': 2.5,
    'molecular speeds and maxwell boltzmann distribution': 2.5,
    'real gases and compressibility factor': 2.5,
    'van der waals equation of state': 2.5,
    'liquefaction of gases and critical constants': 4.0,
    'p v isotherms of real gases': 4.0,
    // Unit 5: Energetics (41p) -> new CSV 5.1=4, 5.2=22, 5.3=10, 5.4=5
    'basic concepts of enthalpy exothermic endothermic processes': 4.0,
    'standard enthalpy changes calorimetry hess s law bond enthalpies': 22.0,
    'born haber cycles and lattice enthalpy of ionic systems': 10.0,
    'entropy and gibbs free energy spontaneity of reactions': 5.0,
    // Legacy Unit 5 8-sub-topic split
    'basic thermochemical terms and enthalpy diagrams': 4.5,
    'standard enthalpy changes of reactions': 4.5,
    'calorimetry and experimental enthalpy determination': 4.5,
    'hess s law and thermochemical cycles': 4.5,
    'born haber cycles and lattice enthalpy': 4.5,
    'mean bond enthalpies': 4.5,
    'entropy and second law of thermodynamics': 7.0,
    'gibbs free energy and spontaneity': 7.0,
    // Unit 6: s, p, d Block (64p) -> new CSV 6.1=10, 6.2=8, 6.3=24, 6.4=8, 6.5=6, 6.6=8
    'chemical properties and reactions of s block elements': 10.0,
    'properties of s block compounds solubility thermal stability': 8.0,
    'properties of p block elements and compounds groups 13 18': 24.0,
    'general properties and oxidation states of d block elements': 8.0,
    'oxides and catalytic properties of d block elements': 6.0,
    'complex compounds of d block elements colour ion identification': 8.0,
    // Legacy Unit 6 13-sub-topic split
    'general properties and trends of s block elements': 3.5,
    'reactions of group 1 and group 2 elements': 3.5,
    'solubility and thermal stability of s block compounds': 3.5,
    'diagonal relationships in the periodic table': 3.5,
    'group 13 elements and aluminium chemistry': 5.6,
    'group 14 elements carbon and silicon': 5.6,
    'group 15 elements nitrogen and phosphorus': 5.6,
    'group 16 elements oxygen and sulphur': 5.6,
    'group 17 elements halogens and group 18 noble gases': 5.6,
    'introduction and oxidation states of 3d transition metals': 5.5,
    'complex ions coordination chemistry and colour': 5.5,
    'catalytic properties of transition elements': 5.5,
    'qualitative identification of cations and anions': 5.5,
  };

  /// Returns allocated NIE periods for a single [StudyRecord] leaf topic.
  /// Prioritizes:
  /// 1. Exact Grade 12 Chemistry sub-topic match (punctuation-insensitive!)
  /// 2. Official `curriculumKey` lookup in `JourneyCatalog`
  /// 3. Unit total ÷ leaves under that unit (only when catalog link is absent)
  /// 4. Safe `1.0` fallback
  static ({double periods, bool official, bool exact}) forTopic(
    StudyRecord topic,
    TopicIndex topicIndex,
    JourneyCatalog? catalog,
  ) {
    final subj = topic.subject ?? '';
    final key = topic.curriculumKey;
    final normTitle = _normalizeTitle(topic.title ?? '');

    // 1. Exact Grade 12 Chemistry sub-topic title match
    if (subj == 'al-2028-subject-3') {
      final exact = chemistrySubTopicPeriods[normTitle];
      if (exact != null) return (periods: exact, official: true, exact: true);
    }

    // 2. Official catalog link match
    if (catalog != null && key != null) {
      final node = catalog.byId[key];
      if (node != null) {
        final alloc = _forCatalogNode(node, catalog);
        if (alloc != null) {
          return (periods: alloc, official: true, exact: true);
        }
      }
    }

    // 3. Fallback: match by unit number in ancestor title for Physics/Chemistry
    final isPhysics = subj == 'al-2028-subject-2';
    final isChemistry = subj == 'al-2028-subject-3';
    if (isPhysics || isChemistry) {
      final unitMatch = _findUnitNumber(topic, topicIndex);
      if (unitMatch != null) {
        final list = isPhysics ? physicsUnits : chemistryUnits;
        if (unitMatch >= 1 && unitMatch <= list.length) {
          final siblings = _countLeavesUnderUnit(topic, topicIndex, unitMatch);
          return (
            periods: list[unitMatch - 1] / math.max(1, siblings),
            official: true,
            exact: false,
          );
        }
      }
    }

    // 4. Direct maths competency key prefix
    if (key != null) {
      for (final entry in mathsPeriods.entries) {
        if (key == entry.key || key.startsWith('${entry.key}/')) {
          return (periods: entry.value, official: true, exact: true);
        }
      }
    }

    return (periods: 1.0, official: false, exact: false);
  }

  /// Allocates exact NIE periods for every leaf in [leaves], enforcing the
  /// invariant that each Physics/Chemistry unit's leaves sum precisely to its
  /// official NIE unit total (e.g. Chemistry Unit 1 ALWAYS sums to 35.0p,
  /// never 27.0p due to a slightly different sub-topic title).
  static Map<String, double> allocateAll(
    List<StudyRecord> leaves,
    TopicIndex topicIndex,
    JourneyCatalog? catalog,
  ) {
    final result = <String, double>{};
    final exactById = <String, bool>{};
    final unitGroups = <String, List<StudyRecord>>{};
    final unitTotals = <String, double>{};

    for (final t in leaves) {
      final alloc = forTopic(t, topicIndex, catalog);
      result[t.id] = alloc.periods;
      exactById[t.id] = alloc.exact;

      final subj = t.subject ?? '';
      final isPhysics = subj == 'al-2028-subject-2';
      final isChemistry = subj == 'al-2028-subject-3';
      if (isPhysics || isChemistry) {
        final unitNum = _findUnitNumber(t, topicIndex);
        final list = isPhysics ? physicsUnits : chemistryUnits;
        if (unitNum != null && unitNum >= 1 && unitNum <= list.length) {
          final gKey = '$subj:unit-$unitNum';
          (unitGroups[gKey] ??= []).add(t);
          unitTotals[gKey] = list[unitNum - 1].toDouble();
        }
      }
    }

    // Reconcile every Physics/Chemistry unit so sum == official NIE unit total
    for (final entry in unitGroups.entries) {
      final gKey = entry.key;
      final groupLeaves = entry.value;
      final officialTotal = unitTotals[gKey]!;
      final unmatched = groupLeaves.where((t) => exactById[t.id] != true).toList();
      final matchedSum = groupLeaves
          .where((t) => exactById[t.id] == true)
          .fold<double>(0.0, (s, t) => s + (result[t.id] ?? 0));

      if (unmatched.isNotEmpty) {
        final residual = officialTotal - matchedSum;
        if (residual > 0.01) {
          final share = residual / unmatched.length;
          for (final t in unmatched) {
            result[t.id] = share;
          }
        } else {
          // Rescale whole unit if matched leaves alone exceeded official total
          final currentSum =
              groupLeaves.fold<double>(0.0, (s, t) => s + (result[t.id] ?? 0));
          if (currentSum > 0) {
            final factor = officialTotal / currentSum;
            for (final t in groupLeaves) {
              result[t.id] = (result[t.id] ?? 0) * factor;
            }
          }
        }
      } else if (matchedSum > 0 && (matchedSum - officialTotal).abs() > 0.05) {
        final factor = officialTotal / matchedSum;
        for (final t in groupLeaves) {
          result[t.id] = (result[t.id] ?? 0) * factor;
        }
      }
    }

    return result;
  }

  static double? _forCatalogNode(JourneyNode node, JourneyCatalog catalog) {
    // If node is a lesson itself (most common imported starter outline)
    final lessonNode = node.kind == 'lesson'
        ? node
        : (node.kind == 'concept'
            ? catalog.byId[catalog.byId[node.parent]?.parent ?? '']
            : catalog.byId[node.parent]);
    if (lessonNode == null) return null;

    if (node.subjectCode == 'physics' || node.subjectCode == 'chemistry') {
      final isPhysics = node.subjectCode == 'physics';
      if (!isPhysics) {
        final pool = chemistryPools[lessonNode.id];
        if (pool != null) {
          final totalConcepts = pool.lessons.fold<int>(
            0,
            (s, id) => s + catalog.conceptsForLesson(id).length,
          );
          if (node.kind == 'concept') {
            return totalConcepts > 0
                ? pool.periods / totalConcepts
                : pool.periods / pool.lessons.length;
          }
          final lessonConcepts = catalog.conceptsForLesson(lessonNode.id).length;
          return (totalConcepts > 0 && lessonConcepts > 0)
              ? pool.periods * (lessonConcepts / totalConcepts)
              : pool.periods / pool.lessons.length;
        }
      }
      final unitNode = catalog.byId[lessonNode.parent];
      final unitNum = int.tryParse(unitNode?.reference ?? '');
      final comp = int.tryParse(
        (lessonNode.reference ?? '').split('.').last,
      );
      if (unitNum != null && comp != null) {
        final unitTotals = isPhysics ? physicsUnits : chemistryUnits;
        final lessonTable = isPhysics ? physicsLessons : chemistryLessons;
        if (unitNum >= 1 && unitNum <= lessonTable.length) {
          final row = lessonTable[unitNum - 1];
          if (comp >= 1 && comp <= row.length) {
            return _shareIfConcept(
              node,
              lessonNode,
              row[comp - 1].toDouble(),
              catalog,
            );
          }
        }
        if (unitNum >= 1 && unitNum <= unitTotals.length) {
          final unitTotal = unitTotals[unitNum - 1].toDouble();
          final knownSum = (unitNum - 1 < lessonTable.length)
              ? lessonTable[unitNum - 1].fold<int>(0, (s, v) => s + v)
              : 0;
          final residual = unitTotal - knownSum;
          final siblingLessons = catalog.lessonsForUnit(lessonNode.parent);
          final residualCount = (unitNum - 1 < lessonTable.length)
              ? math.max(1, siblingLessons.length - lessonTable[unitNum - 1].length)
              : math.max(1, siblingLessons.length);
          final val = residual > 0 ? (residual / residualCount) : 4.0;
          return _shareIfConcept(node, lessonNode, val, catalog);
        }
      }
      return null;
    }

    // Combined Maths (Pure / Applied)
    if (lessonNode.id == 'pure/11.1–11.2') {
      if (node.kind == 'lesson') return 7.0; // 11.1 (1p) + 11.2 (6p)
      final subVal = mathsPeriods['pure/${node.reference}'];
      if (subVal != null) return subVal;
      return 7.0;
    }
    final group = lessonNode.id.startsWith('pure/23.')
        ? 'pure/23'
        : lessonNode.id;
    final val = mathsPeriods[group];
    if (val == null) return null;
    return _shareIfConcept(node, lessonNode, val, catalog);
  }

  static double _shareIfConcept(
    JourneyNode node,
    JourneyNode lessonNode,
    double lessonPeriods,
    JourneyCatalog catalog,
  ) {
    if (node.kind == 'lesson') return lessonPeriods;
    final concepts = catalog.conceptsForLesson(lessonNode.id);
    if (concepts.isEmpty) return lessonPeriods;
    return lessonPeriods / concepts.length;
  }

  static int? _findUnitNumber(StudyRecord topic, TopicIndex index) {
    StudyRecord? cur = topic;
    while (cur != null) {
      final m = RegExp(r'Unit\s+(\d+)', caseSensitive: false)
          .firstMatch(cur.title ?? '');
      if (m != null) return int.tryParse(m.group(1)!);
      cur = cur.parent != null ? index.byId[cur.parent!] : null;
    }
    return null;
  }

  static int _countLeavesUnderUnit(
    StudyRecord topic,
    TopicIndex index,
    int unitNum,
  ) {
    StudyRecord? cur = topic;
    while (cur != null) {
      final m = RegExp(r'Unit\s+(\d+)', caseSensitive: false)
          .firstMatch(cur.title ?? '');
      if (m != null && int.tryParse(m.group(1)!) == unitNum) {
        return index.under(cur.id).length;
      }
      cur = cur.parent != null ? index.byId[cur.parent!] : null;
    }
    return 1;
  }
}

/// User-configured catch-up target (persisted as `academicTarget` record).
class CatchUpTargetConfig {
  const CatchUpTargetConfig({
    required this.title,
    required this.deadline,
    this.coveragePercent = 100,
    this.learningHoursPerPeriod = 0.75,
    this.revisionHoursPerPeriod = 0.25,
    this.bufferPercent = 10,
    this.revisionRounds = 1,
    this.subjectScope = 'all',
  });

  final String title;
  final String deadline; // YYYY-MM-DD
  final double coveragePercent;
  final double learningHoursPerPeriod;
  final double revisionHoursPerPeriod;
  final double bufferPercent;
  final int revisionRounds;
  final String subjectScope; // all | combined-maths | al-2028-subject-X

  static CatchUpTargetConfig fromRecord(StudyRecord rec) {
    return CatchUpTargetConfig(
      title: rec.title ?? 'Catch-up target',
      deadline: rec.data['deadline']?.toString() ??
          ColomboTime.shiftDay(ColomboTime.dayKey(), 30),
      coveragePercent:
          ((rec.data['coverage'] as num?)?.toDouble() ?? 100).clamp(1, 100),
      learningHoursPerPeriod:
          ((rec.data['learningHours'] as num?)?.toDouble() ?? 0.75)
              .clamp(0.05, 12),
      revisionHoursPerPeriod:
          ((rec.data['revisionHours'] as num?)?.toDouble() ?? 0.25)
              .clamp(0.0, 12),
      bufferPercent:
          ((rec.data['buffer'] as num?)?.toDouble() ?? 10).clamp(0, 100),
      revisionRounds:
          ((rec.data['rounds'] as num?)?.toInt() ?? 1).clamp(0, 3),
      subjectScope: rec.data['subjectScope']?.toString() ?? 'all',
    );
  }
}

class SubjectPeriodBreakdown {
  const SubjectPeriodBreakdown({
    required this.subjectId,
    required this.label,
    required this.totalPeriods,
    required this.readyPeriods,
    required this.taughtDebtPeriods,
    required this.unlearnedPeriods,
  });

  final String subjectId;
  final String label;
  final double totalPeriods;
  final double readyPeriods;
  final double taughtDebtPeriods;
  final double unlearnedPeriods;
}

/// Complete mathematically verified catch-up analytics bundle powering
/// all 4 line graphs & KPI cards in Notebook → Catch-up.
class CatchUpAnalytics {
  const CatchUpAnalytics({
    required this.today,
    required this.target,
    required this.totalPeriods,
    required this.requiredPeriods,
    required this.readyPeriods,
    required this.schoolTaughtPeriods,
    required this.classTaughtPeriods,
    required this.catchUpDebtPeriods,
    required this.revisedPeriods,
    required this.remainingPeriods,
    required this.remainingHours,
    required this.daysLeft,
    required this.observedPeriodsPerWeek,
    required this.observedHoursPerDay,
    required this.requiredPeriodsPerWeek,
    required this.measuredFromHistory,
    required this.hoursPerPeriodUsed,
    required this.feasibility,
    required this.observedEtaDate,
    required this.scenarioEtaDate,
    required this.dates,
    required this.todayIndex,
    required this.deadlineIndex,
    required this.burndownActual,
    required this.burndownTargetLine,
    required this.burndownObservedProjection,
    required this.burndownScenarioProjection,
    required this.coverageReadyLine,
    required this.coverageSchoolLine,
    required this.coverageClassLine,
    required this.coverageTargetProjectedLine,
    required this.dailyStudyHours,
    required this.cumulativeStudyHours,
    required this.cumulativeTargetHoursLine,
    required this.breakdowns,
    required this.topicPeriods,
  });

  final String today;
  final CatchUpTargetConfig target;

  final double totalPeriods;
  final double requiredPeriods;
  final double readyPeriods;
  final double schoolTaughtPeriods;
  final double classTaughtPeriods;
  final double catchUpDebtPeriods;
  final double revisedPeriods;
  final double remainingPeriods;
  final double remainingHours;
  final int daysLeft;

  final double observedPeriodsPerWeek;
  final double observedHoursPerDay;
  final double requiredPeriodsPerWeek;
  final bool measuredFromHistory;
  final double hoursPerPeriodUsed;
  final String feasibility;
  final String? observedEtaDate;
  final String? scenarioEtaDate;

  // Shared timeline X-axis: past 21 days .. today .. horizon
  final List<String> dates;
  final int todayIndex;
  final int? deadlineIndex;

  // Chart 1: Burndown (Remaining Periods)
  final List<double?> burndownActual;
  final List<double?> burndownTargetLine;
  final List<double?> burndownObservedProjection;
  final List<double?> burndownScenarioProjection;

  // Chart 2: Period Coverage Growth (%)
  final List<double?> coverageReadyLine;
  final List<double?> coverageSchoolLine;
  final List<double?> coverageClassLine;
  final List<double?> coverageTargetProjectedLine;

  // Chart 3: Study Hours (Daily & Cumulative)
  final List<double?> dailyStudyHours;
  final List<double?> cumulativeStudyHours;
  final List<double?> cumulativeTargetHoursLine;

  // Chart 4: Per-subject breakdown
  final List<SubjectPeriodBreakdown> breakdowns;

  // Exact period lookup per topic ID for displaying in timeline
  final Map<String, double> topicPeriods;

  static double _round1(double v) => (v * 10).roundToDouble() / 10;

  static CatchUpAnalytics compute({
    required String today,
    required CatchUpTargetConfig target,
    required List<StudyRecord> topics,
    required TopicIndex topicIndex,
    required LessonIndex lessonIndex,
    required List<StudyRecord> sessions,
    required List<StudyRecord> learningEvidence,
    required List<StudyRecord> topicReviews,
    required StudyRecord preferences,
    required JourneyCatalog? catalog,
    required bool Function(String? subjectId) matchesSubject,
    int historyDays = 21,
    int extraDailyMinutes = 0,
  }) {
    final scopedLeaves = topicIndex.leaves
        .where((t) => !t.archived && matchesSubject(t.subject))
        .toList();

    final topicPeriods =
        CurriculumPeriods.allocateAll(scopedLeaves, topicIndex, catalog);
    final readyNow = <String>{};
    final openDebtNow = <String>{};
    final firstMissedDateByTopic = <String, String>{};
    final caughtUpDateByTopic = <String, String>{};
    final schoolDateByTopic = <String, String>{};
    final classDateByTopic = <String, String>{};
    final confidentReviewsByTopic = <String, int>{};

    // Index earliest positive `learningEvidence` date in window per topic.
    final windowStart = ColomboTime.shiftDay(today, -(historyDays - 1));
    final earliestReadyEvidenceDate = <String, String>{};
    for (final ev in learningEvidence) {
      if (!matchesSubject(ev.subject)) continue;
      final tid = ev.data['topicIdentity']?.toString();
      if (tid == null || !topicPeriods.containsKey(tid)) continue;
      final nextReady =
          ev.data['resulting'] == 'Practicing' ||
          ev.data['resulting'] == 'Confident';
      if (!nextReady) continue;
      final dt = DateTime.tryParse(ev.created);
      if (dt == null) continue;
      final d = ColomboTime.dayKey(dt);
      if (d.compareTo(today) > 0) continue;
      final prev = earliestReadyEvidenceDate[tid];
      if (prev == null || d.compareTo(prev) > 0) {
        earliestReadyEvidenceDate[tid] = d;
      }
    }

    for (final r in topicReviews) {
      if (r.outcome == 'Confident' && r.topic != null) {
        confidentReviewsByTopic[r.topic!] =
            (confidentReviewsByTopic[r.topic!] ?? 0) + 1;
      }
    }

    double totalPeriods = 0;
    double readyPeriods = 0;
    double schoolTaughtPeriods = 0;
    double classTaughtPeriods = 0;
    double catchUpDebtPeriods = 0;
    double revisedPeriods = 0;
    double caughtUpInWindowPeriods = 0;

    for (final t in scopedLeaves) {
      final p = topicPeriods[t.id] ?? 0;
      totalPeriods += p;

      final isReady =
          t.learning == 'Practicing' || t.learning == 'Confident';

      final cov = lessonIndex.coverageFor(t, preferences);
      String? earliestSchool;
      String? earliestClass;
      String? firstMissed;
      String? exactCaughtUpDate;
      var hasOpenMissed = false;
      var hasAttended = false;
      var hasCaughtUpMark = false;

      void inspectObs(StudyRecord obs, {required bool isSchool}) {
        final d = obs.date;
        if (d == null || d.compareTo(today) > 0) return;
        if (isSchool) {
          if (earliestSchool == null || d.compareTo(earliestSchool!) < 0) {
            earliestSchool = d;
          }
        } else {
          if (earliestClass == null || d.compareTo(earliestClass!) < 0) {
            earliestClass = d;
          }
        }
        if (obs.attendance == 'attended') {
          hasAttended = true;
          if (exactCaughtUpDate == null || d.compareTo(exactCaughtUpDate!) < 0) {
            exactCaughtUpDate = d;
          }
        }
        if (obs.attendance == 'missed' && obs.recoveryDismissedOn == null) {
          if (firstMissed == null || d.compareTo(firstMissed!) < 0) {
            firstMissed = d;
          }
          if (obs.caughtUpTopicIds.contains(t.id)) {
            hasCaughtUpMark = true;
            final rawMap = obs.data['caughtUpDates'];
            final recorded =
                rawMap is Map ? rawMap[t.id]?.toString() : null;
            if (recorded != null &&
                StudySchema.isValidDate(recorded) &&
                recorded.compareTo(today) <= 0) {
              if (exactCaughtUpDate == null ||
                  recorded.compareTo(exactCaughtUpDate!) < 0) {
                exactCaughtUpDate = recorded;
              }
            }
          } else {
            hasOpenMissed = true;
          }
        }
      }

      for (final obs in cov.school.observations) {
        inspectObs(obs, isSchool: true);
      }
      for (final obs in cov.tuition.observations) {
        inspectObs(obs, isSchool: false);
      }

      if (earliestSchool != null) {
        schoolDateByTopic[t.id] = earliestSchool!;
        schoolTaughtPeriods += p;
      }
      if (earliestClass != null) {
        classDateByTopic[t.id] = earliestClass!;
        classTaughtPeriods += p;
      }
      if (firstMissed != null) {
        firstMissedDateByTopic[t.id] = firstMissed!;
      }

      // Caught up immediately when marked caught up (school, class, or both),
      // attended (school, class, or both), OR Practicing/Confident.
      final isCaughtUp = isReady || hasAttended || hasCaughtUpMark;
      if (isCaughtUp) {
        readyNow.add(t.id);
        readyPeriods += p;
        // Resolve exact catch-up date; legacy `caughtUpTopicIds` without a
        // saved date resolve to `today` so the burndown visibly drops on today
        // instead of retroactively flattening past missed debt!
        final evDate = earliestReadyEvidenceDate[t.id];
        final resolvedDate = exactCaughtUpDate ?? evDate ?? today;
        caughtUpDateByTopic[t.id] = resolvedDate;
        if (firstMissed != null &&
            resolvedDate.compareTo(windowStart) >= 0 &&
            resolvedDate.compareTo(today) <= 0) {
          caughtUpInWindowPeriods += p;
        }
      } else if (hasOpenMissed) {
        openDebtNow.add(t.id);
        catchUpDebtPeriods += p;
      }
      if (target.revisionRounds > 0 &&
          (confidentReviewsByTopic[t.id] ?? 0) >= target.revisionRounds) {
        revisedPeriods += p;
      }
    }

    final requiredPeriods = totalPeriods * (target.coveragePercent / 100.0);
    final remainingPeriods = catchUpDebtPeriods;
    final daysLeft = math.max(1, ColomboTime.dayDistance(today, target.deadline));

    // Study hours per day from real independent-study sessions (split across
    // Colombo midnight and respecting exact `intervals[]`).
    final hoursByDay = <String, double>{};
    double observedHoursWindow = 0;
    final winStartMs = ColomboTime.startOfDayMs(windowStart);
    final winEndMs = ColomboTime.startOfDayMs(today) + 86400000;
    for (final s in sessions) {
      if (!matchesSubject(s.subject)) continue;
      if (s.classification != 'independent-study') continue;
      final sMs = DateTime.tryParse(s.started ?? '')?.millisecondsSinceEpoch;
      final eMs = DateTime.tryParse(s.ended ?? '')?.millisecondsSinceEpoch;
      if (sMs == null || eMs == null || eMs <= sMs) continue;
      final startDay = ColomboTime.dayKey(
        DateTime.fromMillisecondsSinceEpoch(sMs, isUtc: true),
      );
      final endDay = ColomboTime.dayKey(
        DateTime.fromMillisecondsSinceEpoch(eMs - 1, isUtc: true),
      );
      for (var d = startDay;
          d.compareTo(endDay) <= 0 && d.compareTo(today) <= 0;
          d = ColomboTime.shiftDay(d, 1)) {
        final ds = ColomboTime.startOfDayMs(d);
        final secs = AlCalculations.sessionSecondsInWindow(s, ds, ds + 86400000);
        if (secs > 0) {
          final h = secs / 3600.0;
          hoursByDay[d] = (hoursByDay[d] ?? 0) + h;
        }
      }
      final winSecs = AlCalculations.sessionSecondsInWindow(s, winStartMs, winEndMs);
      if (winSecs > 0) observedHoursWindow += winSecs / 3600.0;
    }
    final observedHoursPerDay = observedHoursWindow / math.max(1, historyDays);

    // Track historical transitions of `ready` state backwards from today
    final transitionsByDay = <String, double>{};
    double periodsGainedInWindow = 0;
    var transitionEvents = 0;
    for (final ev in learningEvidence) {
      if (!matchesSubject(ev.subject)) continue;
      final tid = ev.data['topicIdentity']?.toString();
      if (tid == null || !topicPeriods.containsKey(tid)) continue;
      final prevReady =
          ev.data['previous'] == 'Practicing' ||
          ev.data['previous'] == 'Confident';
      final nextReady =
          ev.data['resulting'] == 'Practicing' ||
          ev.data['resulting'] == 'Confident';
      if (prevReady == nextReady) continue;
      final dt = DateTime.tryParse(ev.created);
      if (dt == null) continue;
      final day = ColomboTime.dayKey(dt);
      if (day.compareTo(windowStart) < 0 || day.compareTo(today) > 0) continue;
      final delta = (nextReady ? 1 : -1) * (topicPeriods[tid] ?? 0);
      transitionsByDay[day] = (transitionsByDay[day] ?? 0) + delta;
      if (nextReady) {
        periodsGainedInWindow += topicPeriods[tid] ?? 0;
        transitionEvents++;
      }
    }

    // Calibrate hours-per-period from real activity when sufficient
    final measuredFromHistory =
        periodsGainedInWindow > 0 && observedHoursWindow >= 1.0 && transitionEvents >= 2;
    final hoursPerPeriodUsed = measuredFromHistory
        ? (observedHoursWindow / periodsGainedInWindow).clamp(0.15, 6.0)
        : target.learningHoursPerPeriod;

    final learningHoursLeft = remainingPeriods * hoursPerPeriodUsed;
    final revisionHoursLeft = math.max(0.0, requiredPeriods - revisedPeriods) *
        (target.revisionRounds > 0 ? target.revisionHoursPerPeriod : 0);
    final remainingHours =
        (learningHoursLeft + revisionHoursLeft) * (1 + target.bufferPercent / 100.0);

    // Observed pace in periods/day: include BOTH real readiness gains AND
    // caught-up missed periods in the window (falls back to hours / hpp).
    final effectiveGainedInWindow =
        math.max(periodsGainedInWindow, caughtUpInWindowPeriods);
    final observedPeriodsPerDay = effectiveGainedInWindow > 0
        ? (effectiveGainedInWindow / math.max(1, historyDays))
        : (observedHoursPerDay > 0
            ? (observedHoursPerDay / hoursPerPeriodUsed)
            : 0.0);
    final observedPeriodsPerWeek = observedPeriodsPerDay * 7.0;
    final requiredPeriodsPerWeek = (remainingPeriods * 7.0) / daysLeft;

    // Build unified X-axis: past (historyDays-1) days .. today .. forecast horizon
    final forecastHorizon = daysLeft.clamp(7, 180);
    final dates = <String>[];
    for (var i = -(historyDays - 1); i <= forecastHorizon; i++) {
      dates.add(ColomboTime.shiftDay(today, i));
    }
    final todayIndex = historyDays - 1;
    final deadlineIdxRaw = dates.indexOf(target.deadline);
    final deadlineIndex = deadlineIdxRaw >= 0 ? deadlineIdxRaw : null;

    // Reconstruct historical Ready periods walking backward from today's exact total
    final readyAtDay = List<double>.filled(todayIndex + 1, readyPeriods);
    var runningReady = readyPeriods;
    for (var i = todayIndex; i >= 0; i--) {
      readyAtDay[i] = runningReady.clamp(0.0, totalPeriods);
      runningReady -= (transitionsByDay[dates[i]] ?? 0);
    }

    // Build all chart series
    final n = dates.length;
    final burndownActual = List<double?>.filled(n, null);
    final burndownTargetLine = List<double?>.filled(n, null);
    final burndownObservedProjection = List<double?>.filled(n, null);
    final burndownScenarioProjection = List<double?>.filled(n, null);

    final coverageReadyLine = List<double?>.filled(n, null);
    final coverageSchoolLine = List<double?>.filled(n, null);
    final coverageClassLine = List<double?>.filled(n, null);
    final coverageTargetProjectedLine = List<double?>.filled(n, null);

    final dailyStudyHours = List<double?>.filled(n, null);
    final cumulativeStudyHours = List<double?>.filled(n, null);
    final cumulativeTargetHoursLine = List<double?>.filled(n, null);

    // Historical points (0..todayIndex) — single pre-indexed pass (no nested
    // lessonIndex.coverageFor calls!).
    var cumHours = 0.0;
    for (var i = 0; i <= todayIndex; i++) {
      final d = dates[i];
      var sch = 0.0;
      var cls = 0.0;
      var caughtAtDay = 0.0;
      var debtAtDay = 0.0;
      for (final t in scopedLeaves) {
        final p = topicPeriods[t.id] ?? 0;
        final sd = schoolDateByTopic[t.id];
        final cd = classDateByTopic[t.id];
        if (sd != null && sd.compareTo(d) <= 0) sch += p;
        if (cd != null && cd.compareTo(d) <= 0) cls += p;
        final cud = caughtUpDateByTopic[t.id];
        final wasCaughtUpByDay = cud != null && cud.compareTo(d) <= 0;
        if (wasCaughtUpByDay) caughtAtDay += p;
        final fmd = firstMissedDateByTopic[t.id];
        if (fmd != null && fmd.compareTo(d) <= 0 && !wasCaughtUpByDay) {
          debtAtDay += p;
        }
      }
      burndownActual[i] =
          i == todayIndex ? _round1(catchUpDebtPeriods) : _round1(debtAtDay);
      coverageReadyLine[i] = totalPeriods > 0
          ? _round1(((i == todayIndex ? readyPeriods : caughtAtDay) / totalPeriods) * 100)
          : 0;
      coverageSchoolLine[i] =
          totalPeriods > 0 ? _round1((sch / totalPeriods) * 100) : 0;
      coverageClassLine[i] =
          totalPeriods > 0 ? _round1((cls / totalPeriods) * 100) : 0;

      final dh = hoursByDay[d] ?? 0;
      cumHours += dh;
      dailyStudyHours[i] = _round1(dh);
      cumulativeStudyHours[i] = _round1(cumHours);
    }

    // Projection points (todayIndex..n-1)
    final dailyReqPeriods = remainingPeriods / daysLeft;
    final extraPeriodsPerDay =
        (extraDailyMinutes / 60.0) / math.max(0.15, hoursPerPeriodUsed);
    final scenarioPeriodsPerDay = observedPeriodsPerDay + extraPeriodsPerDay;
    final dailyReqHours = remainingHours / daysLeft;
    final todayCumHours = cumulativeStudyHours[todayIndex] ?? 0;

    String? observedEtaDate;
    String? scenarioEtaDate;
    if (remainingPeriods <= 0.001) {
      observedEtaDate = today;
      scenarioEtaDate = today;
    }

    for (var i = todayIndex; i < n; i++) {
      final ahead = i - todayIndex;
      final d = dates[i];

      // Linear target path to deadline
      final targetRem = math.max(0.0, remainingPeriods - ahead * dailyReqPeriods);
      burndownTargetLine[i] = _round1(targetRem);

      // Observed pace dotted projection
      if (observedPeriodsPerDay > 0) {
        final obsRem =
            math.max(0.0, remainingPeriods - ahead * observedPeriodsPerDay);
        burndownObservedProjection[i] = _round1(obsRem);
        if (observedEtaDate == null && obsRem <= 0.001) {
          observedEtaDate = d;
        }
      }

      // What-if (+extra minutes/day) dotted projection
      if (scenarioPeriodsPerDay > 0) {
        final scRem =
            math.max(0.0, remainingPeriods - ahead * scenarioPeriodsPerDay);
        burndownScenarioProjection[i] = _round1(scRem);
        if (scenarioEtaDate == null && scRem <= 0.001) {
          scenarioEtaDate = d;
        }
      }

      // Projected ready coverage (%)
      final projReady = math.min(
        totalPeriods,
        readyPeriods +
            ahead *
                (scenarioPeriodsPerDay > 0
                    ? scenarioPeriodsPerDay
                    : dailyReqPeriods),
      );
      coverageTargetProjectedLine[i] =
          totalPeriods > 0 ? _round1((projReady / totalPeriods) * 100) : 0;

      // Cumulative target hours path
      cumulativeTargetHoursLine[i] =
          _round1(todayCumHours + ahead * dailyReqHours);
    }

    // If ETA is beyond the chart horizon, calculate exact calendar date
    if (observedEtaDate == null && observedPeriodsPerDay > 0) {
      final daysNeeded = (remainingPeriods / observedPeriodsPerDay).ceil();
      observedEtaDate = ColomboTime.shiftDay(today, daysNeeded.clamp(1, 3650));
    }
    if (scenarioEtaDate == null && scenarioPeriodsPerDay > 0) {
      final daysNeeded = (remainingPeriods / scenarioPeriodsPerDay).ceil();
      scenarioEtaDate = ColomboTime.shiftDay(today, daysNeeded.clamp(1, 3650));
    }

    final feasibility = remainingPeriods <= 0.001
        ? 'Target complete'
        : target.deadline.compareTo(today) < 0
            ? 'Deadline passed'
            : observedPeriodsPerDay <= 0
                ? 'Start logging to project pace'
                : (observedEtaDate != null &&
                        observedEtaDate.compareTo(target.deadline) <= 0)
                    ? 'On track at current pace'
                    : (scenarioEtaDate != null &&
                            scenarioEtaDate.compareTo(target.deadline) <= 0 &&
                            extraDailyMinutes > 0)
                        ? 'On track with +${extraDailyMinutes}m/day'
                        : 'Behind pace — needs more daily time';

    // Per-subject breakdowns
    final breakdowns = <SubjectPeriodBreakdown>[];
    for (final entry in const [
      ('combined-maths', 'Combined Maths'),
      ('al-2028-subject-2', 'Physics'),
      ('al-2028-subject-3', 'Chemistry'),
    ]) {
      final subLeaves = scopedLeaves.where((t) {
        if (entry.$1 == 'combined-maths') {
          return t.subject == 'al-2028-subject-0' ||
              t.subject == 'al-2028-subject-1';
        }
        return t.subject == entry.$1;
      }).toList();
      if (subLeaves.isEmpty) continue;
      double tot = 0, rdy = 0, debt = 0;
      for (final t in subLeaves) {
        final p = topicPeriods[t.id] ?? 0;
        tot += p;
        if (readyNow.contains(t.id)) {
          rdy += p;
        } else if (openDebtNow.contains(t.id)) {
          debt += p;
        }
      }
      breakdowns.add(SubjectPeriodBreakdown(
        subjectId: entry.$1,
        label: entry.$2,
        totalPeriods: _round1(tot),
        readyPeriods: _round1(rdy),
        taughtDebtPeriods: _round1(debt),
        unlearnedPeriods: _round1(math.max(0.0, tot - rdy - debt)),
      ));
    }

    if (kDebugMode) {
      _logCatchUpTrace(
        today: today,
        scopedLeaves: scopedLeaves,
        topicIndex: topicIndex,
        lessonIndex: lessonIndex,
        readyNow: readyNow,
        openDebtNow: openDebtNow,
        totalPeriods: totalPeriods,
        readyPeriods: readyPeriods,
        catchUpDebtPeriods: catchUpDebtPeriods,
        schoolTaughtPeriods: schoolTaughtPeriods,
        classTaughtPeriods: classTaughtPeriods,
        burndownActual: burndownActual,
        coverageReadyLine: coverageReadyLine,
        coverageSchoolLine: coverageSchoolLine,
        coverageClassLine: coverageClassLine,
        todayIndex: todayIndex,
        breakdowns: breakdowns,
      );
    }

    return CatchUpAnalytics(
      today: today,
      target: target,
      totalPeriods: _round1(totalPeriods),
      requiredPeriods: _round1(requiredPeriods),
      readyPeriods: _round1(readyPeriods),
      schoolTaughtPeriods: _round1(schoolTaughtPeriods),
      classTaughtPeriods: _round1(classTaughtPeriods),
      catchUpDebtPeriods: _round1(catchUpDebtPeriods),
      revisedPeriods: _round1(revisedPeriods),
      remainingPeriods: _round1(remainingPeriods),
      remainingHours: _round1(remainingHours),
      daysLeft: daysLeft,
      observedPeriodsPerWeek: _round1(observedPeriodsPerWeek),
      observedHoursPerDay: _round1(observedHoursPerDay),
      requiredPeriodsPerWeek: _round1(requiredPeriodsPerWeek),
      measuredFromHistory: measuredFromHistory,
      hoursPerPeriodUsed: (hoursPerPeriodUsed * 100).roundToDouble() / 100,
      feasibility: feasibility,
      observedEtaDate: observedEtaDate,
      scenarioEtaDate: scenarioEtaDate,
      dates: dates,
      todayIndex: todayIndex,
      deadlineIndex: deadlineIndex,
      burndownActual: burndownActual,
      burndownTargetLine: burndownTargetLine,
      burndownObservedProjection: burndownObservedProjection,
      burndownScenarioProjection: burndownScenarioProjection,
      coverageReadyLine: coverageReadyLine,
      coverageSchoolLine: coverageSchoolLine,
      coverageClassLine: coverageClassLine,
      coverageTargetProjectedLine: coverageTargetProjectedLine,
      dailyStudyHours: dailyStudyHours,
      cumulativeStudyHours: cumulativeStudyHours,
      cumulativeTargetHoursLine: cumulativeTargetHoursLine,
      breakdowns: breakdowns,
      topicPeriods: topicPeriods,
    );
  }

  static String? _lastTraceSig;

  static void _logCatchUpTrace({
    required String today,
    required List<StudyRecord> scopedLeaves,
    required TopicIndex topicIndex,
    required LessonIndex lessonIndex,
    required Set<String> readyNow,
    required Set<String> openDebtNow,
    required double totalPeriods,
    required double readyPeriods,
    required double catchUpDebtPeriods,
    required double schoolTaughtPeriods,
    required double classTaughtPeriods,
    required List<double?> burndownActual,
    required List<double?> coverageReadyLine,
    required List<double?> coverageSchoolLine,
    required List<double?> coverageClassLine,
    required int todayIndex,
    required List<SubjectPeriodBreakdown> breakdowns,
  }) {
    if (!kDebugMode) return;
    final allLessons = <String, StudyRecord>{};
    for (final list in lessonIndex.bySubject.values) {
      for (final l in list) {
        allLessons[l.id] = l;
      }
    }
    var missedCount = 0;
    var attendedCount = 0;
    var caughtUpMarks = 0;
    var dismissedCount = 0;
    var nonLeafRefs = 0;
    var subjectMismatches = 0;
    for (final l in allLessons.values) {
      if (l.attendance == 'missed') missedCount++;
      if (l.attendance == 'attended') attendedCount++;
      if (l.recoveryDismissedOn != null) dismissedCount++;
      caughtUpMarks += l.caughtUpTopicIds.length;
      for (final tid in l.topicIds) {
        final t = topicIndex.byId[tid];
        if (t != null) {
          if (t.subject != l.subject) subjectMismatches++;
          if (!topicIndex.leafIds.contains(tid)) nonLeafRefs++;
        }
      }
    }
    final bdTail = burndownActual
        .sublist(math.max(0, todayIndex - 4), todayIndex + 1)
        .join(',');
    final covTail = coverageReadyLine
        .sublist(math.max(0, todayIndex - 4), todayIndex + 1)
        .join(',');
    final bk = breakdowns
        .map((b) => '${b.label}:${b.readyPeriods}/${b.totalPeriods}(d=${b.taughtDebtPeriods})')
        .join(' | ');
    final sig =
        '$today|${scopedLeaves.length}|${allLessons.length}|$missedCount|$attendedCount|$caughtUpMarks|$dismissedCount|$readyPeriods|$catchUpDebtPeriods|$bdTail|$covTail';
    if (sig == _lastTraceSig) return;
    _lastTraceSig = sig;
    final sampleOpen = openDebtNow
        .take(5)
        .map((id) => topicIndex.byId[id]?.title ?? id)
        .join(', ');
    debugPrint(
      '[CatchUpTrace] today=$today leaves=${scopedLeaves.length} '
      'lessons=${allLessons.length} (att=$attendedCount missed=$missedCount '
      'caughtUpMarks=$caughtUpMarks dismissed=$dismissedCount '
      'nonLeafRefs=$nonLeafRefs subjMismatch=$subjectMismatches)',
    );
    debugPrint(
      '[CatchUpTrace] periods: total=${_round1(totalPeriods)} '
      'caughtUp=${_round1(readyPeriods)} (${readyNow.length}t) '
      'debt=${_round1(catchUpDebtPeriods)} (${openDebtNow.length}t) '
      'school=${_round1(schoolTaughtPeriods)} class=${_round1(classTaughtPeriods)}',
    );
    debugPrint(
      '[CatchUpTrace] burndown(last5)=[$bdTail] covCaughtUp%(last5)=[$covTail] '
      'covSch%=${coverageSchoolLine[todayIndex]} covCls%=${coverageClassLine[todayIndex]}',
    );
    debugPrint('[CatchUpTrace] breakdown: $bk');
    if (sampleOpen.isNotEmpty) {
      debugPrint('[CatchUpTrace] openDebtSample: $sampleOpen');
    }
  }
}

/// Intraday cumulative study pace, projection, needed pace, and personal
/// reference lines (best day & average active day) for a single Colombo date.
class TodayPaceAnalytics {
  const TodayPaceAnalytics({
    required this.day,
    required this.isToday,
    required this.isFuture,
    required this.labels,
    required this.nowIndex,
    required this.actualHours,
    required this.projectedHours,
    required this.neededHours,
    required this.bestDayCurve,
    required this.avgDayCurve,
    required this.actualSoFarHours,
    required this.targetHours,
    required this.bestDayHours,
    required this.bestDayDate,
    required this.avgDayHours,
    required this.activeDayCount,
    required this.projectedEndHours,
    required this.currentPaceMinPerHr,
    required this.neededPaceMinPerHr,
    required this.windowStartMinute,
    required this.windowEndMinute,
    required this.statusLabel,
  });

  final String day;
  final bool isToday;
  final bool isFuture;
  final List<String> labels;
  final int nowIndex;
  final List<double?> actualHours;
  final List<double?> projectedHours;
  final List<double?> neededHours;
  final List<double?> bestDayCurve;
  final List<double?> avgDayCurve;
  final double actualSoFarHours;
  final double targetHours;
  final double? bestDayHours;
  final String? bestDayDate;
  final double? avgDayHours;
  final int activeDayCount;
  final double? projectedEndHours;
  final double? currentPaceMinPerHr;
  final double? neededPaceMinPerHr;
  final int windowStartMinute;
  final int windowEndMinute;
  final String statusLabel;
}

/// Multi-day Journal analytics for Planned vs Reality, Academic Time Breakdown,
/// streaks, focus purity, and target hit rate. All computed from real records.
class JournalRangeAnalytics {
  const JournalRangeAnalytics({
    required this.days,
    required this.plannedHours,
    required this.actualHours,
    required this.independentHours,
    required this.formalClassHours,
    required this.supervisedPaperHours,
    required this.totalPlannedHours,
    required this.totalActualHours,
    required this.adherencePct,
    required this.totalIndependentHours,
    required this.totalFormalClassHours,
    required this.totalSupervisedPaperHours,
    required this.totalAcademicHours,
    required this.currentStreakDays,
    required this.bestStreakDays,
    required this.focusPurityPct,
    required this.targetHitDays,
    required this.eligibleTargetDays,
  });

  final List<String> days;
  final List<double?> plannedHours;
  final List<double?> actualHours;
  final List<double> independentHours;
  final List<double> formalClassHours;
  final List<double> supervisedPaperHours;
  final double totalPlannedHours;
  final double totalActualHours;
  final double? adherencePct;
  final double totalIndependentHours;
  final double totalFormalClassHours;
  final double totalSupervisedPaperHours;
  final double totalAcademicHours;
  final int currentStreakDays;
  final int bestStreakDays;
  final double? focusPurityPct;
  final int targetHitDays;
  final int eligibleTargetDays;
}

class JournalAnalytics {
  static double _round2(double v) => (v * 100).roundToDouble() / 100;

  /// Pre-parsed independent-study session timestamps for fast, single-pass
  /// hour-by-hour curve sampling (avoids repeated DateTime.tryParse in loops).
  static List<_ParsedSession> _parseIndependent(List<StudyRecord> sessions) {
    final out = <_ParsedSession>[];
    for (final s in sessions) {
      if (s.classification != 'independent-study') continue;
      final started = DateTime.tryParse(s.started ?? '')?.millisecondsSinceEpoch;
      final ended = DateTime.tryParse(s.ended ?? '')?.millisecondsSinceEpoch;
      if (started == null || ended == null || ended <= started) continue;
      final rawIntervals = s.data['intervals'];
      List<({int start, int end})>? ivs;
      if (rawIntervals is List && rawIntervals.isNotEmpty) {
        final list = <({int start, int end})>[];
        for (final iv in rawIntervals) {
          if (iv is! Map) continue;
          final a = DateTime.tryParse(iv['start']?.toString() ?? '')
              ?.millisecondsSinceEpoch;
          final b = DateTime.tryParse(iv['end']?.toString() ?? '')
              ?.millisecondsSinceEpoch;
          if (a != null && b != null && b > a) {
            list.add((start: a, end: b));
          }
        }
        if (list.isNotEmpty) ivs = list;
      }
      final spanLen = ended - started;
      final density = ((s.seconds * 1000.0) / spanLen).clamp(0.0, 1.0);
      out.add(_ParsedSession(
        startedMs: started,
        endedMs: ended,
        density: density,
        intervals: ivs,
      ));
    }
    return out;
  }

  static double _parsedSecondsInWindow(
    List<_ParsedSession> sessions,
    int windowStartMs,
    int windowEndMs,
  ) {
    if (windowEndMs <= windowStartMs) return 0;
    var total = 0.0;
    for (final s in sessions) {
      if (s.endedMs <= windowStartMs || s.startedMs >= windowEndMs) continue;
      final ivs = s.intervals;
      if (ivs != null) {
        for (final iv in ivs) {
          final overlap =
              math.min(iv.end, windowEndMs) - math.max(iv.start, windowStartMs);
          if (overlap > 0) total += overlap / 1000.0;
        }
      } else {
        final overlap =
            math.min(s.endedMs, windowEndMs) - math.max(s.startedMs, windowStartMs);
        if (overlap > 0) total += (overlap * s.density) / 1000.0;
      }
    }
    return total;
  }

  /// Collects per-day independent study totals (seconds) up to [maxDay]
  /// (inclusive) across pre-parsed sessions.
  static Map<String, int> _dailyIndependentMapParsed(
    List<_ParsedSession> parsed, {
    String? maxDay,
  }) {
    final map = <String, double>{};
    for (final s in parsed) {
      final startDay = ColomboTime.dayKey(
        DateTime.fromMillisecondsSinceEpoch(s.startedMs, isUtc: true),
      );
      final endDay = ColomboTime.dayKey(
        DateTime.fromMillisecondsSinceEpoch(s.endedMs - 1, isUtc: true),
      );
      for (var d = startDay;
          d.compareTo(endDay) <= 0 && (maxDay == null || d.compareTo(maxDay) <= 0);
          d = ColomboTime.shiftDay(d, 1)) {
        final ds = ColomboTime.startOfDayMs(d);
        final secs = _parsedSecondsInWindow([s], ds, ds + 86400000);
        if (secs > 0) map[d] = (map[d] ?? 0) + secs;
      }
    }
    return map.map((k, v) => MapEntry(k, v.floor()));
  }

  static TodayPaceAnalytics computeTodayPace({
    required List<StudyRecord> sessions,
    required String day,
    required String today,
    required StudyRecord prefs,
    StudyRecord? plannerDay,
    int? nowMinutesOverride,
    int liveActiveSeconds = 0,
  }) {
    final isToday = day == today;
    final isFuture = day.compareTo(today) > 0;
    final nowMin = (nowMinutesOverride ?? ColomboTime.minutesNow()).clamp(0, 1440);
    final routineWindow = AlCalculations.studyWindowForDay(day, prefs);
    var winStart = plannerDay?.startMinute ?? routineWindow.start;
    var winEnd = (plannerDay?.data['endMinute'] as num?)?.toInt() ??
        routineWindow.end;
    if (winEnd <= winStart) {
      winStart = routineWindow.start;
      winEnd = routineWindow.end;
    }

    // Target hours: explicit PlannerDay budget overrides default daily target.
    final budgetMins = (plannerDay?.data['focusBudgetMinutes'] as num?)?.toInt();
    final targetMins = budgetMins ?? prefs.dailyTargetMinutes;
    final targetHours = math.max(0.0, targetMins / 60.0);

    // Pre-parse once & index by Colombo day (<= today so future dates never
    // distort Best Day, Average Day, or curves).
    final parsed = _parseIndependent(sessions);
    final byDay = <String, List<_ParsedSession>>{};
    final dailyRaw = <String, double>{};
    for (final s in parsed) {
      final sDay = ColomboTime.dayKey(
        DateTime.fromMillisecondsSinceEpoch(s.startedMs, isUtc: true),
      );
      final eDay = ColomboTime.dayKey(
        DateTime.fromMillisecondsSinceEpoch(s.endedMs - 1, isUtc: true),
      );
      for (var d = sDay;
          d.compareTo(eDay) <= 0 && d.compareTo(today) <= 0;
          d = ColomboTime.shiftDay(d, 1)) {
        final ds = ColomboTime.startOfDayMs(d);
        final secs = _parsedSecondsInWindow([s], ds, ds + 86400000);
        if (secs > 0) {
          (byDay[d] ??= []).add(s);
          dailyRaw[d] = (dailyRaw[d] ?? 0) + secs;
        }
      }
    }

    // Keep Best day invariant across day selection (always the true all-time
    // peak <= today so tapping your best day never hides it behind #2).
    // For Average day, exclude an incomplete `today` when completed active
    // days exist so every day compares against the same stable baseline.
    final allActiveDays = dailyRaw.entries
        .where((e) => e.value >= 1.0)
        .map((e) => e.key)
        .toList();
    final completedDays = allActiveDays.where((d) => d != today).toList();
    final comparisonDays =
        completedDays.isNotEmpty ? completedDays : allActiveDays;

    double? bestDayHours;
    String? bestDayDate;
    for (final d in allActiveDays) {
      final hrs = (dailyRaw[d] ?? 0) / 3600.0;
      if (bestDayHours == null ||
          hrs > bestDayHours ||
          (hrs == bestDayHours &&
              (bestDayDate == null || d.compareTo(bestDayDate) > 0))) {
        bestDayHours = hrs;
        bestDayDate = d;
      }
    }
    var activeSumSecs = 0.0;
    for (final d in comparisonDays) {
      activeSumSecs += dailyRaw[d] ?? 0;
    }
    final activeDayCount = comparisonDays.length;
    final avgDayHours = activeDayCount > 0
        ? _round2((activeSumSecs / activeDayCount) / 3600.0)
        : null;
    if (bestDayHours != null) bestDayHours = _round2(bestDayHours);

    // Expand window so sessions on BOTH [day] and [bestDayDate] start cleanly
    // from 0h instead of jumping mid-air at the routine window start.
    void expandForDay(String targetDay) {
      final dStart = ColomboTime.startOfDayMs(targetDay);
      final dEnd = dStart + 86400000;
      for (final s in (byDay[targetDay] ?? const <_ParsedSession>[])) {
        final sMin =
            ((math.max(s.startedMs, dStart) - dStart) ~/ 60000).clamp(0, 1440);
        final eMin =
            ((math.min(s.endedMs, dEnd) - dStart) ~/ 60000).clamp(0, 1440);
        if (sMin < winStart) winStart = sMin;
        if (eMin > winEnd) winEnd = eMin;
      }
    }

    expandForDay(day);
    if (bestDayDate != null && bestDayDate != day) expandForDay(bestDayDate);
    if (isToday) {
      if (nowMin < winStart) winStart = nowMin;
      if (nowMin > winEnd) winEnd = nowMin;
    }

    // Snap window to clean 30-min ticks and guarantee >= 2 ticks.
    winStart = (winStart ~/ 30) * 30;
    winEnd = (((winEnd + 29) ~/ 30) * 30).clamp(winStart + 60, 1440);
    if (winEnd > 1440) {
      winEnd = 1440;
      winStart = math.max(0, winEnd - 60);
    }

    final stepMins = (winEnd - winStart) > 720 ? 60 : 30;
    final ticks = <int>[];
    for (var m = winStart; m <= winEnd; m += stepMins) {
      ticks.add(m);
    }
    if (ticks.last != winEnd) ticks.add(winEnd);
    final labels = ticks
        .map((m) => m == 1440 ? '24:00' : ColomboTime.formatMinutesOfDay(m))
        .toList();

    // Closest tick to current time (or end of day for past dates).
    int nowIndex;
    if (isFuture) {
      nowIndex = 0;
    } else if (!isToday) {
      nowIndex = ticks.length - 1;
    } else {
      nowIndex = 0;
      var bestDist = 1 << 30;
      for (var i = 0; i < ticks.length; i++) {
        final d = (ticks[i] - nowMin).abs();
        if (d < bestDist) {
          bestDist = d;
          nowIndex = i;
        }
      }
    }

    // Build actual cumulative series + hour-fitted Best & Average curves.
    final actualHours = List<double?>.filled(ticks.length, null);
    final projectedHours = List<double?>.filled(ticks.length, null);
    final neededHours = List<double?>.filled(ticks.length, null);
    final bestDayCurve = List<double?>.filled(ticks.length, null);
    final avgDayCurve = List<double?>.filled(ticks.length, null);

    if (bestDayDate != null) {
      final bdStartMs = ColomboTime.startOfDayMs(bestDayDate);
      final bdSessions = byDay[bestDayDate] ?? const <_ParsedSession>[];
      for (var i = 0; i < ticks.length; i++) {
        bestDayCurve[i] = _round2(
          _parsedSecondsInWindow(
                bdSessions,
                bdStartMs,
                bdStartMs + ticks[i] * 60000,
              ) /
              3600.0,
        );
      }
    }

    if (comparisonDays.isNotEmpty) {
      final startMsByDay = {
        for (final d in comparisonDays) d: ColomboTime.startOfDayMs(d),
      };
      for (var i = 0; i < ticks.length; i++) {
        final offsetMs = ticks[i] * 60000;
        var sumSecs = 0.0;
        for (final d in comparisonDays) {
          final ds = startMsByDay[d]!;
          sumSecs += _parsedSecondsInWindow(
            byDay[d] ?? const <_ParsedSession>[],
            ds,
            ds + offsetMs,
          );
        }
        avgDayCurve[i] = _round2((sumSecs / comparisonDays.length) / 3600.0);
      }
    }

    final dayStartMs = ColomboTime.startOfDayMs(day);
    final dayEndMs = dayStartMs + 86400000;
    final daySessions = byDay[day] ?? const <_ParsedSession>[];

    double actualSoFarHours = 0;
    if (!isFuture) {
      final nowCutoffMs = isToday ? dayStartMs + nowMin * 60000 : dayEndMs;
      final liveExtraHrs = (isToday && liveActiveSeconds > 0)
          ? (liveActiveSeconds / 3600.0)
          : 0.0;
      actualSoFarHours = _round2(
        _parsedSecondsInWindow(daySessions, dayStartMs, nowCutoffMs) / 3600.0 +
            liveExtraHrs,
      );
      for (var i = 0; i <= nowIndex; i++) {
        final cutoffMs =
            i == nowIndex && isToday ? nowCutoffMs : dayStartMs + ticks[i] * 60000;
        final baseHrs =
            _parsedSecondsInWindow(daySessions, dayStartMs, cutoffMs) / 3600.0;
        actualHours[i] = _round2(
          (i == nowIndex && isToday) ? baseHrs + liveExtraHrs : baseHrs,
        );
      }
    }

    // Current-pace projection & needed-pace line (today only).
    double? currentPaceMinPerHr;
    double? neededPaceMinPerHr;
    double? projectedEndHours;
    String statusLabel;

    if (isFuture) {
      statusLabel = 'Upcoming day';
      if (targetHours > 0) {
        for (var i = 0; i < ticks.length; i++) {
          final frac = (ticks[i] - winStart) / math.max(1, winEnd - winStart);
          neededHours[i] = _round2(targetHours * frac);
        }
        neededPaceMinPerHr = _round2(
          (targetHours * 60) / math.max(1 / 60, (winEnd - winStart) / 60.0),
        );
      }
    } else if (!isToday) {
      if (targetHours > 0) {
        statusLabel = actualSoFarHours >= targetHours ? 'Target hit' : 'Completed';
      } else {
        statusLabel = actualSoFarHours > 0 ? 'Logged' : 'No study logged';
      }
    } else {
      final elapsedHrs = math.max(0, nowMin - winStart) / 60.0;
      final remainingHrs = math.max(0, winEnd - nowMin) / 60.0;

      if (elapsedHrs >= 10 / 60 && actualSoFarHours > 0) {
        final paceHrsPerHr = actualSoFarHours / elapsedHrs;
        currentPaceMinPerHr = _round2(paceHrsPerHr * 60);
        projectedEndHours =
            _round2(actualSoFarHours + paceHrsPerHr * remainingHrs);
        for (var i = nowIndex; i < ticks.length; i++) {
          final dtHrs = i == nowIndex ? 0.0 : (ticks[i] - nowMin) / 60.0;
          projectedHours[i] =
              _round2(math.max(actualSoFarHours, actualSoFarHours + paceHrsPerHr * math.max(0.0, dtHrs)));
        }
      }

      if (targetHours > 0) {
        if (actualSoFarHours >= targetHours) {
          neededPaceMinPerHr = 0;
          for (var i = nowIndex; i < ticks.length; i++) {
            neededHours[i] = _round2(targetHours);
          }
          statusLabel = 'Target hit';
        } else if (remainingHrs > 0) {
          final gapHrs = targetHours - actualSoFarHours;
          final neededHrsPerHr = gapHrs / remainingHrs;
          neededPaceMinPerHr = _round2(neededHrsPerHr * 60);
          for (var i = nowIndex; i < ticks.length; i++) {
            final dtHrs = i == nowIndex ? 0.0 : (ticks[i] - nowMin) / 60.0;
            final frac = (math.max(0.0, dtHrs) / remainingHrs).clamp(0.0, 1.0);
            neededHours[i] = _round2(actualSoFarHours + gapHrs * frac);
          }
          if (actualSoFarHours <= 0) {
            statusLabel = 'Not started yet';
          } else if (projectedEndHours != null &&
              projectedEndHours >= targetHours) {
            statusLabel = 'On pace';
          } else {
            statusLabel = 'Behind pace';
          }
        } else {
          neededPaceMinPerHr = null;
          statusLabel = 'Window ended';
        }
      } else {
        statusLabel = actualSoFarHours > 0 ? 'No target set' : 'Not started yet';
      }
    }

    return TodayPaceAnalytics(
      day: day,
      isToday: isToday,
      isFuture: isFuture,
      labels: labels,
      nowIndex: nowIndex,
      actualHours: actualHours,
      projectedHours: projectedHours,
      neededHours: neededHours,
      bestDayCurve: bestDayCurve,
      avgDayCurve: avgDayCurve,
      actualSoFarHours: actualSoFarHours,
      targetHours: _round2(targetHours),
      bestDayHours: bestDayHours,
      bestDayDate: bestDayDate,
      avgDayHours: avgDayHours,
      activeDayCount: activeDayCount,
      projectedEndHours: projectedEndHours,
      currentPaceMinPerHr: currentPaceMinPerHr,
      neededPaceMinPerHr: neededPaceMinPerHr,
      windowStartMinute: winStart,
      windowEndMinute: winEnd,
      statusLabel: statusLabel,
    );
  }

  static JournalRangeAnalytics computeRange({
    required List<String> days,
    required List<StudyRecord> sessions,
    required List<StudyRecord> tasks,
    required List<StudyRecord> plannerDays,
    required StudyRecord prefs,
    required String today,
    required bool Function(String? subjectId) matchesSubject,
  }) {
    final scopedSessions =
        sessions.where((s) => matchesSubject(s.subject)).toList();
    final scopedTasks = tasks.where((t) => matchesSubject(t.subject)).toList();
    final plannerByDate = {
      for (final p in plannerDays)
        if (p.date != null) p.date!: p,
    };

    final plannedHours = <double?>[];
    final actualHours = <double?>[];
    final independentHours = <double>[];
    final formalClassHours = <double>[];
    final supervisedPaperHours = <double>[];

    var totalPlanned = 0.0;
    var totalInd = 0.0;
    var totalCls = 0.0;
    var totalPap = 0.0;
    var targetHits = 0;
    var eligibleTargets = 0;

    for (final d in days) {
      var pMins = 0;
      for (final t in scopedTasks) {
        if (t.date != d) continue;
        final mins = t.slotMinutes ?? t.minutes ?? 0;
        if (mins > 0) pMins += mins;
      }
      final pHrs = _round2(pMins / 60.0);
      final indHrs = _round2(
        AlCalculations.secondsForDay(scopedSessions, d,
                classification: 'independent-study') /
            3600.0,
      );
      final clsHrs = _round2(
        AlCalculations.secondsForDay(scopedSessions, d,
                classification: 'formal-class') /
            3600.0,
      );
      final papHrs = _round2(
        AlCalculations.secondsForDay(scopedSessions, d,
                classification: 'supervised-paper') /
            3600.0,
      );

      plannedHours.add(pHrs);
      actualHours.add(d.compareTo(today) > 0 ? null : indHrs);
      independentHours.add(indHrs);
      formalClassHours.add(clsHrs);
      supervisedPaperHours.add(papHrs);

      totalPlanned += pHrs;
      totalInd += indHrs;
      totalCls += clsHrs;
      totalPap += papHrs;

      if (d.compareTo(today) <= 0) {
        final dayType = AlCalculations.routineDayType(d, prefs);
        if (dayType != 'rest') {
          final pd = plannerByDate[d];
          final budget = (pd?.data['focusBudgetMinutes'] as num?)?.toInt();
          final targetMins = budget ?? prefs.dailyTargetMinutes;
          if (targetMins > 0) {
            eligibleTargets++;
            if (indHrs * 60 + 0.01 >= targetMins) targetHits++;
          }
        }
      }
    }

    // Focus purity across timed (non-Manual) independent sessions overlapping
    // the active range (handles sessions crossing Colombo midnight cleanly).
    final rangeStartMs = days.isEmpty ? 0 : ColomboTime.startOfDayMs(days.first);
    final rangeEndMs = days.isEmpty
        ? 0
        : ColomboTime.startOfDayMs(
              days.last.compareTo(today) > 0 ? today : days.last,
            ) +
            86400000;
    var activeSecs = 0.0;
    var pausedSecs = 0.0;
    for (final s in scopedSessions) {
      if (s.classification != 'independent-study' || s.mode == 'Manual') {
        continue;
      }
      final startedMs = DateTime.tryParse(s.started ?? '')?.millisecondsSinceEpoch;
      final endedMs = DateTime.tryParse(s.ended ?? '')?.millisecondsSinceEpoch;
      if (startedMs == null || endedMs == null || endedMs <= startedMs) continue;
      if (endedMs <= rangeStartMs || startedMs >= rangeEndMs) continue;
      final clippedActive =
          AlCalculations.sessionSecondsInWindow(s, rangeStartMs, rangeEndMs);
      if (clippedActive <= 0) continue;
      final spanLen = endedMs - startedMs;
      final overlap =
          math.min(endedMs, rangeEndMs) - math.max(startedMs, rangeStartMs);
      activeSecs += clippedActive;
      pausedSecs += math.max(0, s.paused) * (overlap / spanLen);
    }
    final focusPurityPct = (activeSecs + pausedSecs) > 0
        ? _round2((100.0 * activeSecs) / (activeSecs + pausedSecs))
        : null;

    // All-time current & best study streaks (capped at <= today).
    final parsedAll = _parseIndependent(scopedSessions);
    final dailyMap = _dailyIndependentMapParsed(parsedAll, maxDay: today);
    var currentStreak = 0;
    var cursor = (dailyMap[today] ?? 0) > 0 ? today : ColomboTime.shiftDay(today, -1);
    while ((dailyMap[cursor] ?? 0) > 0) {
      currentStreak++;
      cursor = ColomboTime.shiftDay(cursor, -1);
    }
    var bestStreak = 0;
    final activeDays = dailyMap.entries
        .where((e) => e.value > 0)
        .map((e) => e.key)
        .toList()
      ..sort();
    var run = 0;
    String? prev;
    for (final d in activeDays) {
      if (prev != null && ColomboTime.dayDistance(prev, d) == 1) {
        run++;
      } else {
        run = 1;
      }
      if (run > bestStreak) bestStreak = run;
      prev = d;
    }

    final totalAcademic = _round2(totalInd + totalCls + totalPap);
    final adherencePct = totalPlanned > 0
        ? _round2((100.0 * totalInd) / totalPlanned)
        : null;

    return JournalRangeAnalytics(
      days: days,
      plannedHours: plannedHours,
      actualHours: actualHours,
      independentHours: independentHours,
      formalClassHours: formalClassHours,
      supervisedPaperHours: supervisedPaperHours,
      totalPlannedHours: _round2(totalPlanned),
      totalActualHours: _round2(totalInd),
      adherencePct: adherencePct,
      totalIndependentHours: _round2(totalInd),
      totalFormalClassHours: _round2(totalCls),
      totalSupervisedPaperHours: _round2(totalPap),
      totalAcademicHours: totalAcademic,
      currentStreakDays: currentStreak,
      bestStreakDays: bestStreak,
      focusPurityPct: focusPurityPct,
      targetHitDays: targetHits,
      eligibleTargetDays: eligibleTargets,
    );
  }
}

class _ParsedSession {
  const _ParsedSession({
    required this.startedMs,
    required this.endedMs,
    required this.density,
    this.intervals,
  });

  final int startedMs;
  final int endedMs;
  final double density;
  final List<({int start, int end})>? intervals;
}
