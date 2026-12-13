import { TopicIndex } from "./al";
import { defaultSubjects, type Item } from "./domain";

type Outline = readonly (string | readonly [string, Outline])[];
const outlines: Record<string, Outline> = {
  pure: [
    "Real numbers",
    "Functions",
    [
      "Trigonometry",
      [
        ["Angular measurement", ["Degrees/radians", "Arc length"]],
        ["Circular functions", ["Unit circle", "Graphs", "Periodicity"]],
        "Sine and cosine rules",
        [
          "Trigonometric identities",
          [
            "Basic identities",
            "Compound angles",
            "Double angles",
            "Triple angles",
            "Half angles",
            "Product-to-sum",
            "Sum-to-product",
            "Identity proofs",
          ],
        ],
        ["Trigonometric equations", ["Basic equations", "General solutions"]],
        "Inverse trigonometric functions",
        "Further sine/cosine rule practice",
      ],
    ],
    "Cartesian coordinates and straight lines",
    "Polynomials",
    "Rational functions",
    "Indices and logarithms",
    ["Inequalities", ["Basic properties", "Solving inequalities"]],
    "Quadratics",
    "Limits",
    "Differentiation",
    "Applications of derivatives",
    "Further straight lines",
    "Integration",
    "Circles",
    "Permutations and combinations",
    "Mathematical induction",
    "Series",
    "Binomial expansion",
    "Complex numbers",
    "Matrices",
  ],
  applied: [
    [
      "Vectors",
      [
        "Magnitude and direction",
        "Components",
        "Addition/subtraction",
        "Position vectors",
        "Vector methods",
      ],
    ],
    ["Concurrent coplanar forces", ["Resultant", "Components", "Equilibrium"]],
    ["Coplanar forces on a rigid body", ["Moments", "Couples", "Equilibrium"]],
    "Straight-line motion",
    "Projectiles",
    "Equilibrium of three coplanar forces",
    "Friction",
    "Relative motion",
    "Newton's laws",
    "Jointed rods",
    "Frameworks",
    "Impulse and collisions",
    "Work, power and energy",
    "Circular motion",
    "Probability",
    "Simple harmonic motion",
    "Centre of mass",
    "Further probability",
    "Statistics",
  ],
  physics: [
    [
      "Measurement",
      [
        "SI units",
        "Dimensions",
        "Measuring instruments",
        "Vernier calipers",
        "Micrometer screw gauge",
        "Uncertainty/errors",
      ],
    ],
    [
      "Mechanics",
      [
        "Displacement and velocity",
        "Acceleration",
        "Motion graphs",
        "Equations of motion",
        "Relative motion",
        "Projectiles",
        "Newton's laws",
        "Forces",
        "Equilibrium",
        "Moments",
        "Work/energy/power",
        "Momentum",
        "Circular motion",
      ],
    ],
    "Oscillations and waves",
    "Thermal physics",
    "Gravitational fields",
    "Electrostatics",
    "Magnetic fields",
    "Current electricity",
    "Electronics",
    "Mechanical properties of matter",
    "Matter and radiation",
  ],
  chemistry: [
    [
      "Atomic structure",
      [
        "Atomic particles",
        "Isotopes",
        "Electronic configuration",
        "Quantum numbers",
        "Periodic trends",
      ],
    ],
    [
      "Structure and bonding",
      [
        "Lewis structures",
        "Ionic/covalent bonds",
        "Molecular geometry",
        "Polarity",
        "Intermolecular forces",
      ],
    ],
    [
      "Chemical calculations",
      ["Moles", "Particles", "Molar mass", "Stoichiometry", "Concentration"],
    ],
    "Gaseous state",
    "Energetics",
    "s-, p-, d-block chemistry",
    "Foundations of organic chemistry",
    "Hydrocarbons and halohydrocarbons",
    "Oxygen-containing organic compounds",
    "Nitrogen-containing organic compounds",
    "Chemical kinetics",
    "Equilibrium",
    "Electrochemistry",
    "Industrial chemistry and environmental pollution",
  ],
};
export const curriculumSources = [
  [
    "NIE Combined Mathematics",
    "https://www.nie.lk/pdffiles/tg/eAL_Syl%20ComMaths.pdf",
  ],
  ["NIE Physics", "https://www.nie.lk/pdffiles/tg/AL_Syl%20Physics.pdf"],
  ["NIE Chemistry", "https://www.nie.lk/pdffiles/tg/AL_Syl%20Chemistry.pdf"],
  [
    "Combined Mathematics outline",
    "https://www.thaksalawa.com/exams/al/subjects/combined-mathematics/",
  ],
  ["Physics outline", "https://www.thaksalawa.com/exams/al/subjects/physics/"],
  [
    "Chemistry outline",
    "https://www.thaksalawa.com/exams/al/subjects/chemistry/",
  ],
  [
    "Ministry education reform timeline",
    "https://edureformfact.moe.gov.lk/facts/under-the-new-education-reforms-in-which-years-will-the-gce-ordinary-level-and-advanced-level-examinations-be-held-for-the-first-time-and-wh",
  ],
] as const;
const normalized = (title: string) =>
  title.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
export function starterPreview(
  subject: string,
  topics: TopicIndex,
  created: string,
) {
  const code =
    Object.keys(outlines)[
      defaultSubjects().findIndex((entry) => entry.id === subject)
    ];
  const fresh: Item<"topic">[] = [],
    skipped: string[] = [];
  const walk = (outline: Outline, parent?: string, path: number[] = []) => {
    outline.forEach((entry, order) => {
      const [title, children] = typeof entry === "string" ? [entry, []] : entry;
      const index = [...path, order];
      const id = "al-template-v1-" + code + "-" + index.join("-");
      const matches = (topics.children.get(parent ?? subject) ?? []).filter(
        (topic) => normalized(topic.title) === normalized(title),
      );
      const existing = topics.byId.get(id) ?? matches[0];
      if (
        matches.length > 1 ||
        existing?.archived ||
        (existing && existing.subject !== subject)
      ) {
        skipped.push(title);
        return;
      }
      if (!existing)
        fresh.push({
          kind: "topic",
          track: "al-2028",
          subject,
          parent,
          title,
          order,
          created,
          id,
          curriculumKey: id,
          status: "Not started",
          mastery: "Untested",
          difficulty: "Medium",
        });
      walk(children, existing?.id ?? id, index);
    });
  };
  walk(outlines[code] ?? []);
  return { fresh, skipped };
}
