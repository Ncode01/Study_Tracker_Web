import physics from "./journey-physics.txt?raw";
import chemistry from "./journey-chemistry.txt?raw";
import pure from "./journey-pure.txt?raw";
import applied from "./journey-applied.txt?raw";
import { defaultSubjects } from "./domain";

export const curriculumVersion = "nie-al-2017";
const mathsSource = "https://nie.lk/pdffiles/tg/eALSyl%20ComMaths.pdf";
const sources = [
  { code: "pure", color: "Maths", source: mathsSource, text: pure },
  { code: "applied", color: "Maths", source: mathsSource, text: applied },
  {
    code: "physics",
    color: "Physics",
    source: "https://nie.lk/pdffiles/tg/AL_Syl%20Physics2017.pdf",
    text: physics,
  },
  {
    code: "chemistry",
    color: "Chemistry",
    source: "https://nie.lk/pdffiles/tg/eALSyl%20Chemistry.pdf",
    text: chemistry,
  },
] as const;
export const journeySubjects = defaultSubjects().map((subject, index) => ({
  ...subject,
  ...sources[index],
}));

export type JourneyNode = {
  id: string;
  parent: string;
  subject: string;
  title: string;
  kind: "unit" | "lesson" | "subtopic" | "concept" | "workspace";
  reference?: string;
  source?: string;
  objective?: string;
  formula?: string;
  sinhala?: string;
  sinhalaSource?: string;
  foundation?: string;
  term?: string;
  researchStatus?: "unresolved" | "reviewed";
  prerequisiteResearchStatus?: "unresolved" | "reviewed";
  provenance?: string;
  sourceReference?: string;
  practicalCompetency?: string;
};

export const journeySlug = (title: string) =>
  title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const gasDetails: Record<string, [string, string?]> = {
  "pressure-measurement-and-units": [
    "Convert measured pressure to the units used by the gas constant.",
    "1 kPa = 1000 Pa",
  ],
  "absolute-temperature": [
    "Use Kelvin for proportional relationships involving gas temperature.",
    "T/K = t/°C + 273.15",
  ],
  "boyle-s-law": [
    "Predict pressure changes from volume changes in an isothermal fixed sample.",
    "P₁V₁ = P₂V₂",
  ],
  "charles-s-law": [
    "Predict how changing absolute temperature affects volume at fixed pressure.",
    "V₁/T₁ = V₂/T₂",
  ],
  "avogadro-s-law": [
    "Compare gas volumes at fixed temperature and pressure using their amounts.",
    "V/n = constant at fixed P and T",
  ],
  "pressure-temperature-relationship": [
    "Predict pressure changes in a rigid container as it is heated.",
    "P₁/T₁ = P₂/T₂",
  ],
  "combined-gas-relationship": [
    "Relate two states of a fixed gas sample when pressure, volume and temperature change.",
    "P₁V₁/T₁ = P₂V₂/T₂",
  ],
  "ideal-gas-equation": [
    "Solve for the state or amount of an ideal gas using consistent units.",
    "PV = nRT",
  ],
  "gas-density-and-molar-mass": [
    "Calculate molar mass from the density and state of an ideal gas.",
    "ρ = PM/RT",
  ],
  "gas-stoichiometry": [
    "Use mole ratios from a balanced reaction to predict gas volume at stated conditions.",
  ],
  "dalton-s-law": [
    "Calculate the total pressure and component pressures of an ideal gas mixture.",
    "P = Σpᵢ, pᵢ = xᵢP",
  ],
  "compressibility-factor": [
    "Use the compressibility factor to identify departures from ideal behaviour.",
    "Z = PV/(nRT)",
  ],
};
const conceptDetails: Record<
  string,
  { objective: string; formula?: string; sourceReference: string; practicalCompetency?: string }
> = {
  "physics/1.2/significant-figures": {
    objective: "Report measured quantities with precision consistent with their significant figures.",
    sourceReference: "Physics 2017, competency 1.2, printed p. 2",
  },
  "physics/1.3/deriving-expressions-by-dimensions": {
    objective: "Use dimensions to test homogeneity and infer a possible expression form.",
    sourceReference: "Physics 2017, competency 1.3, printed p. 2",
  },
  "physics/1.4/spherometer": {
    objective: "Use a spherometer with its least count and corrected reading to measure small dimensions.",
    sourceReference: "Physics practical handbook, experiment 3, printed p. 9",
    practicalCompetency: "Measure a small thickness or curvature and report instrument uncertainty.",
  },
  "physics/1.4/travelling-microscope": {
    objective: "Use a travelling microscope to measure a small displacement or dimension.",
    sourceReference: "Physics practical handbook, experiment 4, printed p. 11",
    practicalCompetency: "Record microscope readings with least count and uncertainty.",
  },
  "physics/2.6/centripetal-force": {
    objective: "Relate net radial force to the centripetal acceleration of an object in circular motion.",
    formula: "Fᵣ = mv²/r",
    sourceReference: "Physics 2017, competency 2.6, printed pp. 9–10",
  },
  "physics/4.1/thermistor-and-thermocouple": {
    objective: "Compare thermometric properties used to measure temperature.",
    sourceReference: "Physics 2017, competency 4.1, printed p. 19",
  },
  "chemistry/1.1/atomic-number-and-mass-number": {
    objective: "Determine proton and nucleon counts from atomic and mass numbers.",
    sourceReference: "Chemistry syllabus, competency 1.1, printed p. 1",
  },
  "chemistry/1.2/bohr-quantization": {
    objective: "Relate quantized atomic energy levels to hydrogen spectral transitions.",
    sourceReference: "Chemistry syllabus, competency 1.2, printed pp. 2–3",
  },
  "chemistry/2.2/electron-domain-and-molecular-geometry": {
    objective: "Predict electron-domain and molecular geometry for central atoms with two to six domains.",
    sourceReference: "Chemistry syllabus, competency 2.2; practical handbook, experiment 4, printed p. 21",
    practicalCompetency: "Use models to distinguish electron-domain geometry from molecular shape.",
  },
  "chemistry/4.2/ideal-gas-molar-volume-relationship": {
    objective: "Relate gas amount and volume at stated temperature and pressure.",
    formula: "Vₘ = RT/P",
    sourceReference: "Chemistry syllabus, competency 4.2, printed p. 10",
  },
  "chemistry/5.2/enthalpy-of-neutralization": {
    objective: "Determine the enthalpy change for an acid-base neutralization from calorimetry.",
    sourceReference: "Chemistry syllabus, competency 5.2; practical handbook, experiment 8, printed p. 35",
    practicalCompetency: "Measure temperature change and calculate molar neutralization enthalpy.",
  },
  "pure/9.1–9.4/exact-values-at-standard-angles": {
    objective: "Evaluate sine and cosine at standard angles using the unit circle.",
    sourceReference: "Combined Mathematics syllabus, competency 9.1–9.4, PDF pp. 25–26",
  },
  "pure/13.1–13.8/sandwich-theorem": {
    objective: "Bound a function between two functions to establish a limit.",
    sourceReference: "Combined Mathematics syllabus, competency 13.1–13.8, PDF pp. 29–30",
  },
  "pure/16.1–16.9/volume-of-revolution": {
    objective: "Use integration to calculate volumes generated by rotation.",
    sourceReference: "Combined Mathematics syllabus, competency 16.1–16.9, PDF pp. 35–36",
  },
  "applied/1.1–1.4/scalar-product-and-perpendicular-condition": {
    objective: "Use the scalar product to find angles and test perpendicularity.",
    formula: "a · b = |a||b| cos θ",
    sourceReference: "Combined Mathematics syllabus, competency 1.1–1.4, PDF pp. 50–52",
  },
  "applied/2.8/cotangent-rule": {
    objective: "Apply the cotangent rule to equilibrium of three concurrent forces.",
    sourceReference: "Combined Mathematics syllabus, competency 2.8, PDF p. 58",
  },
  "applied/3.7/complementary-and-optimum-launch-angles": {
    objective: "Compare projectile ranges for complementary and selected launch angles.",
    sourceReference: "Combined Mathematics syllabus, competency 3.7, PDF pp. 65–66",
  },
};
const gasSinhalaSource =
  "https://nie.lk/pdffiles/other/sGr12OM%20CheResoBookU45.pdf#page=8";
const sinhala: Record<string, string> = {
  "chemistry/unit-4": "පදාර්ථයේ වායුමය අවස්ථාව",
  "chemistry/4.2/scope-gas-laws": "වායු නියම",
  "chemistry/4.2/boyle-s-law": "බොයිල් නියමය",
  "chemistry/4.2/charles-s-law": "චාල්ස් නියමය",
  "chemistry/4.2/molar-volume": "මවුලික පරිමාව",
  "chemistry/4.2/ideal-gas-equation": "පරිපූර්ණ වායු සමීකරණය",
  "chemistry/4.2/combined-gas-relationship": "සංයුක්ත වායු සමීකරණය",
  "chemistry/4.4/dalton-s-law": "ඩෝල්ටන්ගේ ආංශික පීඩන නියමය",
};
const foundations: Record<string, string> = {
  "pure/1.1–1.2/classifying-real-numbers":
    "O/L arithmetic and fraction notation.",
  "physics/1.2/si-base-quantities": "O/L measurement and unit conventions.",
  "chemistry/1.1/subatomic-particles": "O/L atomic structure vocabulary.",
  "applied/1.1–1.4/magnitude-and-direction":
    "O/L geometry and directed line segments.",
};
const scienceTerms = {
  physics: ["2.5", "3.5", "4.9", "7.6", "10.2", "11.6"],
  chemistry: ["3.3", "6.6", "10.3", "12.2", "13.4", "14.8"],
};
const mathTerms = {
  pure: [12, 15, 17, 19, 23, 26],
  applied: [2, 4, 9, 14, 17, 19],
};

function lessonTerm(
  code: keyof typeof scienceTerms | keyof typeof mathTerms,
  ref: string,
  unit: number,
) {
  const index =
    code === "physics" || code === "chemistry"
      ? scienceTerms[code].findIndex(
          (last) => ref.localeCompare(last, "en", { numeric: true }) <= 0,
        )
      : mathTerms[code].findIndex((last) => unit <= last);
  return index < 0
    ? undefined
    : `Grade ${index < 3 ? 12 : 13} · Term ${(index % 3) + 1} (NIE suggested)`;
}

const catalog: JourneyNode[] = [];
for (const subject of journeySubjects) {
  let unit = "";
  let unitNumber = 0;
  for (const line of subject.text.trim().split(/\r?\n/)) {
    const space = line.indexOf(" ");
    const key = line.slice(0, space);
    const body = line.slice(space + 1);
    const common = { subject: subject.id, source: subject.source };
    if (key.startsWith("@")) {
      unit = `${subject.code}/unit-${key.slice(1)}`;
      unitNumber++;
      catalog.push({
        ...common,
        id: unit,
        parent: subject.id,
        title: body,
        kind: "unit",
        reference: /^@\d+$/.test(key) ? key.slice(1) : undefined,
      });
      continue;
    }
    const id = `${subject.code}/${key}`;
    const sections = body.split(";");
    const title = sections[0].split(":")[0];
    const term = lessonTerm(subject.code, key, unitNumber);
    catalog.push({
      ...common,
      id,
      parent: unit,
      title,
      kind: "lesson",
      reference: key,
      term,
    });
    for (const section of sections.length > 1 ? sections.slice(1) : sections) {
      const [group, concepts] = section.split(":");
      if (!concepts)
        throw Error(`Empty Journey syllabus group: ${id}/${group}`);
      const subtopic = `${id}/scope-${journeySlug(group)}`;
      catalog.push({
        ...common,
        id: subtopic,
        parent: id,
        title: group,
        kind: "subtopic",
        term,
      });
      for (const concept of concepts.split("|")) {
        const slug = journeySlug(concept);
        const conceptId = `${id}/${slug}`;
        const detail = conceptDetails[conceptId];
        const [gasObjective, gasFormula] =
          subject.code === "chemistry" && key.startsWith("4.")
            ? (gasDetails[slug] ?? [])
            : [];
        const objective = detail?.objective ?? gasObjective;
        const formula = detail?.formula ?? gasFormula;
        catalog.push({
          ...common,
          id: conceptId,
          parent: subtopic,
          title: concept,
          kind: "concept",
          term,
          reference: key,
          foundation: foundations[conceptId],
          objective,
          formula,
          researchStatus: "unresolved",
          prerequisiteResearchStatus: "unresolved",
          provenance: "Official syllabus scope; concept breakdown is editorial.",
          sourceReference: detail?.sourceReference ?? `NIE competency ${key}`,
          practicalCompetency: detail?.practicalCompetency,
        });
      }
    }
  }
}
export const journeyCatalog: readonly JourneyNode[] = catalog.map((node) =>
  sinhala[node.id]
    ? { ...node, sinhala: sinhala[node.id], sinhalaSource: gasSinhalaSource }
    : node,
);
