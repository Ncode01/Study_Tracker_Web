import { describe, expect, it } from "vitest";
import { LessonIndex, TopicIndex } from "../src/al";
import { academicGraph, defaultRelationships } from "../src/academic-graph";
import { defaultSubjects, itemSchema, type Item } from "../src/domain";
import {
  journeyCatalog,
  journeyPracticalReferences,
  journeySlug,
  journeySubjects,
} from "../src/journey-catalog";
import {
  journeyTaskForStart,
  topicDraft,
  unresolvedMissedTopics,
} from "../src/journey-evidence";

const gas = "chemistry/4.2/ideal-gas-equation";
const mole = "chemistry/3.2/mole-and-avogadro-constant";
const density = "chemistry/4.2/gas-density-and-molar-mass";
const byId = new Map(journeyCatalog.map((node) => [node.id, node]));
const validDate = "2026-12-23T00:00:00.000Z";
const draft = (id: string) => topicDraft(byId.get(id)!, validDate);
const legacyTopic = (
  id: string,
  title: string,
  parent?: string,
): Item<"topic"> => ({
  ...draft(gas),
  id,
  title,
  parent,
  curriculumKey: undefined,
});

describe("Academic Journey catalog", () => {
  it("has four complete top-level routes with distinct keys and valid tracking records", () => {
    expect(byId.size).toBe(journeyCatalog.length);
    expect(
      journeySubjects.map(
        (subject) =>
          journeyCatalog.filter(
            (node) => node.subject === subject.id && node.kind === "unit",
          ).length,
      ),
    ).toEqual([26, 19, 11, 14]);
    const ids = new Set(defaultSubjects().map((subject) => subject.id));
    for (const node of journeyCatalog) {
      expect(byId.has(node.parent) || ids.has(node.parent)).toBe(true);
      if (node.kind === "concept") {
        const topic = itemSchema.parse(draft(node.id));
        expect(ids.has(topic.id)).toBe(false);
        ids.add(topic.id);
      }
    }
    expect(new Set(defaultRelationships.map((edge) => edge.id)).size).toBe(
      defaultRelationships.length,
    );
    const graph = academicGraph(new TopicIndex([]));
    const concepts = journeyCatalog.filter((node) => node.kind === "concept");
    expect(concepts.every((node) => ["unresolved", "reviewed"].includes(node.researchStatus ?? "")))
      .toBe(true);
    expect(concepts.every((node) => ["unresolved", "reviewed", "foundational"].includes(node.prerequisiteResearchStatus ?? "")))
      .toBe(true);
    expect(byId.get("physics/1.2/significant-figures")?.researchStatus).toBe("unresolved");
    expect(byId.get("chemistry/1.4/neutral-ground-state-atomic-configurations-z-1-54")?.prerequisiteResearchStatus)
      .toBe("unresolved");
    expect(concepts.every((node) => node.reference && node.source)).toBe(true);
    expect(byId.get("physics/1.4/spherometer")?.practicalCompetency).toMatch(/measure/i);
    expect(byId.get("physics/2.7/hydrometer")?.source)
      .toContain("eGr12TG%20Physics.pdf#page=31");
    expect(byId.get("chemistry/2.2/electron-domain-and-molecular-geometry")?.source)
      .toContain("Chemistry%20Practical%20Handbook.pdf#page=23");
    expect(byId.get("chemistry/2.2/electron-domain-and-molecular-geometry")?.sourceReference)
      .toContain("experiment 2, printed p. 15");
    expect(byId.get("applied/1.1–1.4/scalar-product-and-perpendicular-condition")?.formula)
      .toBe("a · b = |a||b| cos θ");
    expect(byId.get("pure/9.1–9.4/exact-values-at-standard-angles")?.objective)
      .toContain("all six trigonometric functions");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "physics/4.3/ideal-gas-equation" &&
      edge.dependent === "physics/4.3/dalton-law-for-gas-mixtures",
    )?.kind).toBe("helpful");
    expect(byId.get("applied/2.12–2.17/centre-of-gravity-stability")?.term)
      .toContain("Grade 13 · Term 2");
    expect(byId.has("chemistry/4.2/ideal-gas-molar-volume-relationship")).toBe(false);
    expect(byId.has("chemistry/4.3/dalton-law-for-gas-mixtures")).toBe(false);
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "chemistry/2.2/orbital-hybridization" &&
      edge.dependent === "chemistry/2.2/sigma-and-pi-overlap",
    )?.kind).toBe("helpful");
    expect(
      [...graph.incoming.values()]
        .flat()
        .filter((edge) => edge.kind === "required"),
    ).toHaveLength(
      defaultRelationships.filter((edge) => edge.kind === "required").length,
    );
  });

  it("records verified external foundations without changing prerequisite research status", () => {
    const expected: Record<string, [string, string]> = {
      "chemistry/4.2/pressure-measurement-and-units": ["e10tim110.pdf", "competency 3.7"],
      "chemistry/3.2/mole-and-avogadro-constant": ["e10tim110.pdf", "competency 2.2"],
      "chemistry/4.2/avogadro-s-law": ["e10tim110.pdf", "competency 2.2"],
      "chemistry/2.1/lewis-structures": ["e10tim110.pdf", "competency 2.3"],
      "chemistry/4.2/gas-stoichiometry": ["e10tim110.pdf", "competency 2.4"],
      "physics/1.5/vector-addition": ["e10tim109.pdf", "PDF p. 139"],
      "applied/1.1–1.4/magnitude-and-direction": ["e10tim109.pdf", "PDF p. 139"],
      "physics/1.5/vector-resolution": ["s11tim168.pdf#page=133", "printed p. 120"],
      "physics/2.2/moments": ["s11tim168.pdf#page=133", "printed p. 120"],
    };
    for (const [id, [source, reference]] of Object.entries(expected)) {
      const node = byId.get(id);
      expect(node?.foundation).toBeTruthy();
      expect(node?.foundationSource).toContain(source);
      expect(node?.foundationReference).toContain(reference);
      const reviewed = ["physics/1.5/vector-addition", "physics/1.5/vector-resolution", "physics/2.2/moments"];
      expect(node?.prerequisiteResearchStatus).toBe(reviewed.includes(id) ? "reviewed" : "unresolved");
    }
    const unsourced = byId.get("physics/1.2/si-base-quantities");
    expect(unsourced?.foundation).toBeTruthy();
    expect(unsourced?.foundationSource).toBeUndefined();
    expect(unsourced?.prerequisiteResearchStatus).toBe("unresolved");
  });

  it("finds a shortest downstream path and places prerequisites before dependents", () => {
    const graph = academicGraph(new TopicIndex([]));
    const affected = graph
      .walk(mole, "down", ["required"])
      .find((path) => path.id === density);
    expect(affected?.edges).toHaveLength(2);
    expect(affected?.edges.at(-1)?.dependent).toBe(density);
    const order = graph.recovery([density]);
    expect(order).toContain(gas);
    expect(order.indexOf(mole)).toBeLessThan(order.indexOf(gas));
    expect(graph.readiness(gas).unverified.map((path) => path.id)).toContain(
      mole,
    );
  });

  it("keeps later-syllabus additions, practical source pages and unresolved scope explicit", () => {
    const concepts = journeyCatalog.filter((node) => node.kind === "concept");
    expect(concepts).toHaveLength(989);
    expect(journeyPracticalReferences).toHaveLength(88);
    expect(journeyPracticalReferences.every((entry) =>
      byId.get(entry.id)?.practicalCompetency &&
      byId.get(entry.id)?.sourceReference?.includes(`experiment ${entry.experiment}`),
    )).toBe(true);
    expect(byId.get("physics/3.9/concave-lens-focal-length-practical")?.source)
      .toContain("eALOM%20PysicsPracBook.pdf#page=65");
    const physicsExperiments = journeyPracticalReferences
      .filter((entry) => entry.id.startsWith("physics/"))
      .map((entry) => entry.experiment);
    expect(physicsExperiments).toEqual([
      ...Array.from({ length: 20 }, (_, index) => String(index + 1)),
      "21.1", "21.2",
      ...Array.from({ length: 21 }, (_, index) => String(index + 22)),
    ]);
    const chemistryExperiments = journeyPracticalReferences
      .filter((entry) => entry.id.startsWith("chemistry/"))
      .map((entry) => entry.experiment);
    expect(chemistryExperiments).toEqual(
      Array.from({ length: 45 }, (_, index) => String(index + 1)),
    );
    expect(byId.get("physics/1.4/spherometer")?.sourceReference)
      .toContain("experiment 3");
    expect(byId.get("physics/1.4/travelling-microscope")?.sourceReference)
      .toContain("experiment 4");
    expect(byId.get("chemistry/12.7/partition-coefficient-measurement-practical")?.sourceReference)
      .toContain("experiment 38, printed p. 117");
    expect(byId.get("chemistry/12.7/partition-coefficient-measurement-practical")?.source)
      .toContain("Chemistry%20Practical%20Handbook.pdf#page=125");
    expect(byId.get("chemistry/10.3/aniline-identification-practical")?.source)
      .toContain("Chemistry%20Practical%20Handbook.pdf#page=96");
    expect(byId.get("chemistry/14.7/winkler-dissolved-oxygen-practical")?.source)
      .toContain("Chemistry%20Practical%20Handbook.pdf#page=146");
    expect(byId.get("pure/23.7/modulus-loci-and-regions")?.source)
      .toContain("eALSyl%20ComMaths.pdf#page=44");
    expect(byId.get("pure/23.7/modulus-loci-and-regions")?.supplementarySource)
      .toContain("egr13tg%20commathamatic.pdf#page=83");
    expect([
      "modulus-loci-and-regions",
      "argument-loci-and-regions",
      "equidistance-locus",
      "cartesian-equations-of-complex-loci",
    ].every((id) => byId.get(`pure/23.7/${id}`)?.sourceReference?.includes("PDF p. 44") &&
      byId.get(`pure/23.7/${id}`)?.sourceReference?.includes("PDF p. 83")))
      .toBe(true);
    expect(byId.get("pure/23.1–23.6/complex-roots")?.scopeNote)
      .toMatch(/Extension\/unresolved/i);
    expect(byId.get("applied/5.1–5.9/z-score")?.sourceReference)
      .toContain("competency 5.4, PDF p. 77 (printed p. 65)");
    expect(byId.get("applied/5.1–5.9/pearson-measures-of-skewness")?.sourceReference)
      .toContain("competency 5.5, PDF p. 77 (printed p. 65)");
    expect(byId.get("applied/5.1–5.9/z-score")?.scopeNote).toBeUndefined();
    expect(byId.get("applied/5.1–5.9/pearson-measures-of-skewness")?.scopeNote)
      .toBeUndefined();
    expect(byId.get("chemistry/13.1/specific-and-molar-conductivity")?.scopeNote)
      .toMatch(/Extension\/unresolved/i);
    for (const [prerequisite, dependent] of [
      ["chemistry/8.6/substitution-and-elimination", "chemistry/8.7/one-step-substitution"],
      ["chemistry/8.7/carbocation-stability", "chemistry/8.7/two-step-substitution"],
      ["chemistry/12.4/solubility-product", "chemistry/12.4/common-ion-effect"],
    ]) {
      expect(defaultRelationships.find((edge) =>
        edge.prerequisite === prerequisite && edge.dependent === dependent,
      )?.kind).toBe("helpful");
    }
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "pure/25.1–25.4/inverse-of-a-two-by-two-matrix" &&
      edge.dependent === "pure/25.1–25.4/linear-systems-using-matrices",
    )?.why).toContain("nonsingular 2×2 system");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "applied/3.9–3.10/work-of-a-force" &&
      edge.dependent === "applied/3.9–3.10/tractive-force-and-power",
    )?.why).toContain("constant force");
  });

  it("keeps parent evidence on the original topic and reports ambiguous title matches", () => {
    const unit = legacyTopic("legacy-unit", "Gaseous state");
    const first = legacyTopic("first-gas", "Ideal gas equation", unit.id);
    const second = legacyTopic("second-gas", "Ideal gas law", unit.id);
    const topics = new TopicIndex([
      { ...unit, learning: "Confident" },
      first,
      second,
    ]);
    const graph = academicGraph(topics);
    expect(graph.nodeByTopic.get(unit.id)).toBe("chemistry/unit-4");
    expect(graph.nodeByTopic.get(first.id)).toBe("topic/first-gas");
    expect(graph.ambiguous.has(gas)).toBe(true);
    expect(graph.topicByNode.has(gas)).toBe(false);
    expect(graph.topicByNode.get("chemistry/unit-4")?.learning).toBe(
      "Confident",
    );
  });

  it("preserves a saved reverse edge and keeps the mandatory graph acyclic", () => {
    const tracked = draft(gas);
    const existing = { ...draft(mole), prerequisiteIds: [tracked.id] };
    const graph = academicGraph(new TopicIndex([tracked, existing]));
    expect(graph.incoming.get(mole)?.[0]?.provenance).toBe("workspace");
    expect(
      graph.incoming.get(gas)?.find((edge) => edge.prerequisite === mole)?.kind,
    ).toBe("related");
    expect(
      graph.walk(gas, "up", ["required"]).map((path) => path.id),
    ).not.toContain(mole);
    expect(draft(mole).id).toBe("journey-" + journeySlug(mole));
  });

  it("keeps the reviewed required curriculum edges duplicate-free and acyclic", () => {
    const required = defaultRelationships.filter((edge) => edge.kind === "required");
    const incoming = new Map<string, number>(
      journeyCatalog.filter((node) => node.kind === "concept").map((node) => [node.id, 0]),
    );
    const outgoing = new Map<string, string[]>();
    for (const edge of required) {
      incoming.set(edge.dependent, (incoming.get(edge.dependent) ?? 0) + 1);
      outgoing.set(edge.prerequisite, [...(outgoing.get(edge.prerequisite) ?? []), edge.dependent]);
    }
    const queue = [...incoming].filter(([, degree]) => degree === 0).map(([id]) => id);
    let visited = 0;
    for (let index = 0; index < queue.length; index++) {
      const id = queue[index]!;
      visited++;
      for (const next of outgoing.get(id) ?? []) {
        const degree = incoming.get(next)! - 1;
        incoming.set(next, degree);
        if (degree === 0) queue.push(next);
      }
    }
    expect(visited).toBe(journeyCatalog.filter((node) => node.kind === "concept").length);
    const pairs = new Set<string>();
    const allPairs = new Set(defaultRelationships.map((edge) => `${edge.prerequisite}\0${edge.dependent}`));
    for (const edge of defaultRelationships) {
      const pair = `${edge.prerequisite}\0${edge.dependent}`;
      expect(edge.prerequisite).not.toBe(edge.dependent);
      expect(pairs.has(pair)).toBe(false);
      expect(allPairs.has(`${edge.dependent}\0${edge.prerequisite}`)).toBe(false);
      pairs.add(pair);
    }
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "physics/2.6/tangential-and-angular-kinematics" &&
      edge.dependent === "physics/2.6/centripetal-acceleration",
    )?.kind).toBe("helpful");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "applied/2.1–2.3/resultant-of-concurrent-forces" &&
      edge.dependent === "applied/2.1–2.3/graphical-resultant",
    )?.kind).toBe("helpful");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "pure/9.1–9.4/periodicity" &&
      edge.dependent === "pure/9.5/general-solutions",
    )?.source).toContain("eALSyl%20ComMaths.pdf");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "pure/9.5/general-solutions" &&
      edge.dependent === "pure/9.5/solutions-on-a-restricted-interval",
    )?.kind).toBe("helpful");
    expect(defaultRelationships).toHaveLength(878);
    expect(required).toHaveLength(471);
    expect(defaultRelationships.filter((edge) => edge.kind === "helpful")).toHaveLength(402);
    expect(defaultRelationships.filter((edge) => edge.kind === "related")).toHaveLength(5);
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "applied/3.7/time-of-flight" &&
      edge.dependent === "applied/3.7/range-and-maximum-height",
    )?.kind).toBe("helpful");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "pure/4.1–4.3/polynomial-division" &&
      edge.dependent === "pure/4.1–4.3/remainder-theorem",
    )?.kind).toBe("helpful");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "pure/4.1–4.3/polynomial-division" &&
      edge.dependent === "pure/5.1/proper-and-improper-rational-functions",
    )?.kind).toBe("helpful");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "pure/2.1–2.2/domain-and-range" &&
      edge.dependent === "pure/13.1–13.8/one-sided-limits",
    )?.kind).toBe("helpful");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "chemistry/3.2/mole-and-avogadro-constant" &&
      edge.dependent === "chemistry/3.2/concentration-units",
    )?.kind).toBe("helpful");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "physics/8.1/ohm-s-law" &&
      edge.dependent === "physics/8.3/terminal-voltage",
    )?.kind).toBe("helpful");
    const strength = (prerequisite: string, dependent: string) =>
      defaultRelationships.find((edge) =>
        edge.prerequisite === prerequisite && edge.dependent === dependent,
      )?.kind;
    expect(strength("physics/3.9/snell-s-law", "physics/3.9/total-internal-reflection"))
      .toBe("helpful");
    expect(strength("applied/3.9–3.10/work-energy-principle", "applied/3.14–3.16/vertical-circles"))
      .toBe("helpful");
    expect(strength("applied/3.8/newton-s-three-laws", "applied/3.14–3.16/horizontal-circles-and-conical-pendulums"))
      .toBe("helpful");
    expect(strength("applied/3.14–3.16/angular-speed-and-radial-acceleration", "applied/3.14–3.16/horizontal-circles-and-conical-pendulums"))
      .toBe("helpful");
    expect(strength("applied/3.17–3.19/horizontal-and-vertical-elastic-oscillations", "applied/3.17–3.19/combined-oscillation-and-free-fall"))
      .toBe("helpful");
    expect(strength("chemistry/11.1/average-and-instantaneous-rate", "chemistry/11.1/stoichiometrically-normalized-reaction-rate"))
      .toBe("helpful");
    expect(strength("chemistry/12.1/equilibrium-constant-and-reaction-quotient", "chemistry/12.1/kp-and-kc-relationship"))
      .toBe("helpful");
    expect(strength("chemistry/12.1/dynamic-equilibrium", "chemistry/12.1/equilibrium-constant-and-reaction-quotient"))
      .toBe("helpful");
    expect(strength("chemistry/12.2/water-ion-product-and-ph", "chemistry/12.2/conjugate-acid-base-constant-relationship"))
      .toBe("helpful");
    expect(strength("physics/4.1/temperature-scales", "physics/4.3/volume-temperature-relationship"))
      .toBe("helpful");
    expect(strength("physics/2.7/density-and-relative-density", "physics/2.7/weighted-test-tube-density-practical"))
      .toBe("helpful");
    expect(strength("applied/4.1–4.2/sample-spaces", "applied/4.1–4.2/classical-and-frequency-probability-models"))
      .toBe("helpful");
    expect(strength("pure/23.1–23.6/conjugation", "pure/23.1–23.6/properties-of-complex-modulus-and-conjugate"))
      .toBe("helpful");
    expect(strength("pure/23.1–23.6/modulus-and-argument", "pure/23.1–23.6/principal-argument"))
      .toBe("helpful");
    expect(strength("chemistry/13.2/electrode-potentials", "chemistry/13.3/electrochemical-series-and-metal-extraction"))
      .toBe("helpful");
    expect(strength("physics/8.8/ac-peak-and-rms-values", "physics/8.8/average-power-in-resistive-ac"))
      .toBe("helpful");
    expect(strength("physics/9.1/intrinsic-and-doped-semiconductors", "physics/9.1/pn-junction"))
      .toBe("helpful");
    expect(strength("physics/9.4/boolean-expressions", "physics/9.4/logic-circuit-design"))
      .toBe("helpful");
    expect(strength("chemistry/7.3/iupac-parent-chains", "chemistry/7.3/substituents-and-locants"))
      .toBe("required");
    expect(strength("physics/8.8/alternating-current", "physics/8.8/ac-peak-and-rms-values"))
      .toBe("required");
    expect(strength("applied/5.1–5.9/frequency-distributions", "applied/5.1–5.9/histograms-and-cumulative-frequency"))
      .toBe("required");
    expect(strength("pure/9.1–9.4/unit-circle-definitions", "pure/9.1–9.4/graphs-of-sine-cosine-and-tangent"))
      .toBe("helpful");
    expect(strength("physics/1.5/vector-addition", "physics/1.5/parallelogram-and-polygon-laws"))
      .toBe("helpful");
    expect(strength("physics/2.2/resultant-forces", "physics/2.2/force-parallelogram-practical"))
      .toBe("helpful");
    expect(strength("physics/4.6/melting-and-boiling", "physics/4.6/cooling-curves"))
      .toBe("helpful");
    expect(strength("physics/4.9/thermal-conductivity", "physics/4.9/conduction-rate-and-rod-temperature-profiles"))
      .toBe("helpful");
    expect(strength("pure/12.1–12.3/restricted-domains", "pure/12.1–12.3/graphs-of-inverse-trigonometric-functions"))
      .toBe("required");
    expect(strength("chemistry/12.5/phase-and-vapour-pressure", "chemistry/12.5/boiling-under-changed-pressure"))
      .toBe("required");
    expect(strength("physics/1.4/least-count", "physics/1.4/vernier-caliper"))
      .toBe("required");
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "physics/2.8/continuity-equation" &&
      edge.dependent === "physics/2.8/bernoulli-s-equation",
    )?.source).toContain("AL_Syl%20Physics2017.pdf#page=18");
    for (const id of [
      "applied/2.10/reaction-forces",
      "pure/14.1–14.8/exponential-and-logarithmic-derivatives",
      "chemistry/12.1/kp-and-kc-relationship",
      "physics/4.7/dew-point",
      "applied/5.1–5.9/comparing-distributions",
      "chemistry/12.7/partition-coefficient-measurement-practical",
      "physics/4.9/searle-thermal-conductivity-practical",
    ]) {
      expect(byId.get(id)?.prerequisiteResearchStatus).toBe("unresolved");
    }
    expect(defaultRelationships.find((edge) =>
      edge.prerequisite === "applied/2.1–2.3/equilibrium-at-a-point" &&
      edge.dependent === "applied/2.8/triangle-of-forces",
    )?.source).toContain("eALSyl%20ComMaths.pdf");
    expect(byId.get("physics/2.6/centripetal-acceleration")?.prerequisiteResearchStatus)
      .toBe("unresolved");
    expect(byId.get("chemistry/4.2/combined-gas-relationship")?.prerequisiteResearchStatus)
      .toBe("reviewed");
    expect(byId.get("pure/12.1–12.3/graphs-of-inverse-trigonometric-functions")?.prerequisiteResearchStatus)
      .toBe("reviewed");
  });

  it("assigns a sourced objective and disposition to every concept through Term 2", () => {
    const scope = journeyCatalog.filter(({ readinessScope }) => readinessScope);
    expect(scope).toHaveLength(371);
    expect(scope.every((node) => node.kind === "concept" && node.objective && node.reference &&
      node.source && node.prerequisiteResearchStatus)).toBe(true);
    expect(byId.get("pure/11.1–11.2/sine-rule")?.readinessScope).toBe("term-1");
    expect(byId.get("pure/11.1–11.2/proof-of-the-sine-rule")?.readinessScope).toBe("term-2");
    expect(byId.get("applied/3.1–3.3/straight-line-relative-displacement-and-velocity")?.readinessScope).toBe("term-2");
    expect(byId.get("applied/3.4–3.6/relative-displacement-and-velocity")?.readinessScope).toBeUndefined();
    expect(byId.get("pure/14.1–14.8/derivative-from-first-principles")?.readinessScope).toBeUndefined();
    expect(byId.get("physics/3.6/moving-source")?.readinessScope).toBeUndefined();
    expect(byId.get("chemistry/7.1/carbon-hybridization")?.readinessScope).toBeUndefined();
  });

  it("keeps cross-subject links available while readiness and recovery stay in the target route", () => {
    const pure = draft("pure/9.1–9.4/unit-circle-definitions");
    const science = { ...draft(gas), prerequisiteIds: [pure.id] };
    const graph = academicGraph(new TopicIndex([pure, science]));
    const pureNode = graph.nodeByTopic.get(pure.id)!;
    expect(graph.walk(gas, "up", ["required"]).map(({ id }) => id)).toContain(pureNode);
    expect(graph.readiness(gas).missing.map(({ id }) => id)).not.toContain(pureNode);
    expect(graph.recovery([density, gas])).not.toContain(pureNode);
    const order = graph.recovery([density, gas]);
    expect(order).toContain(mole);
    expect(order).toContain(gas);
    expect(order.indexOf(mole)).toBeLessThan(order.indexOf(gas));
    expect(graph.connections(gas, "up", { scope: "same-subject" }, true)
      .every(({ edges }) => edges.every(({ prerequisite }) => prerequisite.startsWith("chemistry/")))).toBe(true);
  });

  it("does not bind Journey Focus to a recovery task as ordinary learning", () => {
    const tracked = draft(gas);
    const recovery: Item<"task"> = {
      ...tracked,
      kind: "task",
      id: "recovery-task",
      title: "Catch up",
      work: { kind: "recovery", id: "missed-lesson" },
    };
    const ordinary: Item<"task"> = {
      ...recovery,
      id: "ordinary-task",
      work: undefined,
      purpose: "Learning",
    };
    const retest: Item<"task"> = {
      ...ordinary,
      id: "retest-task",
      retestOf: "assessment-1",
    };
    expect(journeyTaskForStart([recovery, retest, ordinary], "Learning", tracked)?.id)
      .toBe("ordinary-task");
    expect(journeyTaskForStart([recovery], "Learning", tracked)).toBeUndefined();
  });

  it("uses canonical missed recovery completion while keeping attendance history", () => {
    const tracked = draft(gas);
    const graph = academicGraph(new TopicIndex([tracked]));
    const lesson: Item<"lesson"> = {
      ...tracked,
      kind: "lesson",
      id: "missed-lesson",
      title: "Missed class",
      source: "school",
      date: "2026-12-20",
      attendance: "missed",
      topicIds: [tracked.id],
      recoveryMinutes: 30,
      caughtUpTopicIds: [],
    };
    const lessons = new LessonIndex([lesson]);
    expect(unresolvedMissedTopics([lesson], graph, lessons, "2026-12-23"))
      .toContain(gas);
    const recovered: Item<"session"> = {
      ...tracked,
      kind: "session",
      id: "recovered-session",
      subject: tracked.subject,
      topic: tracked.id,
      ended: "2026-12-23T09:00:00.000Z",
      seconds: 900,
      work: { kind: "recovery", id: lesson.id },
      recoveredTopicIds: [tracked.id],
    };
    expect(unresolvedMissedTopics([lesson, recovered], graph, lessons, "2026-12-23"))
      .not.toContain(gas);
    expect(lesson.attendance).toBe("missed");
  });
});
