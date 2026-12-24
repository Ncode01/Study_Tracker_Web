import physics from "./journey-physics.txt?raw";
import chemistry from "./journey-chemistry.txt?raw";
import pure from "./journey-pure.txt?raw";
import applied from "./journey-applied.txt?raw";
import term2Notes from "./journey-term2-notes.txt?raw";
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
  conditions?: string;
  sinhala?: string;
  sinhalaSource?: string;
  foundation?: string;
  foundationSource?: string;
  foundationReference?: string;
  term?: string;
  researchStatus?: "unresolved" | "reviewed";
  prerequisiteResearchStatus?: "unresolved" | "reviewed" | "foundational";
  translationStatus?: "verified" | "unresolved";
  readinessScope?: "term-1" | "term-2";
  provenance?: string;
  sourceReference?: string;
  supplementarySource?: string;
  practicalCompetency?: string;
  scopeNote?: string;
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
  {
    objective?: string;
    formula?: string;
    sourceReference?: string;
    practicalCompetency?: string;
    source?: string;
    supplementarySource?: string;
    scopeNote?: string;
  }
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
    sourceReference: "Physics practical handbook, experiment 3, PDF p. 23",
    source: "https://nie.lk/pdffiles/other/eALOM%20PysicsPracBook.pdf#page=23",
    practicalCompetency: "Measure a small thickness or curvature and report instrument uncertainty.",
  },
  "physics/1.4/travelling-microscope": {
    objective: "Use a travelling microscope to measure a small displacement or dimension.",
    sourceReference: "Physics practical handbook, experiment 4, PDF p. 25",
    source: "https://nie.lk/pdffiles/other/eALOM%20PysicsPracBook.pdf#page=25",
    practicalCompetency: "Record microscope readings with least count and uncertainty.",
  },
  "physics/2.6/centripetal-force": {
    objective: "Relate net radial force to the centripetal acceleration of an object in circular motion.",
    formula: "Fᵣ = mv²/r",
    sourceReference: "Physics 2017, competency 2.6, printed pp. 9–10",
  },
  "applied/2.12–2.17/centre-of-gravity-stability": {
    objective: "Relate centre-of-gravity position to stability of a body.",
    sourceReference: "Combined Mathematics syllabus, competency 2.15–2.16, PDF pp. 59–60",
  },
  "physics/2.7/density-and-relative-density": {
    objective: "Compare density and relative density for fluid statics applications.",
    sourceReference: "Physics teacher guide, competency 2.7, PDF p. 31",
    source: "https://nie.lk/pdffiles/tg/eGr12TG%20Physics.pdf#page=31",
  },
  "physics/2.7/hydrometer": {
    objective: "Interpret a hydrometer reading as a relative-density measurement.",
    sourceReference: "Physics teacher guide, competency 2.7, PDF p. 31",
    source: "https://nie.lk/pdffiles/tg/eGr12TG%20Physics.pdf#page=31",
    practicalCompetency: "Read a hydrometer scale to compare liquid relative density.",
  },
  "physics/2.7/archimedes-principle": {
    objective: "Relate buoyant force to displaced fluid and flotation.",
    sourceReference: "Physics teacher guide, competency 2.7, PDF p. 31",
    source: "https://nie.lk/pdffiles/tg/eGr12TG%20Physics.pdf#page=31",
  },
  "physics/4.1/thermistor-and-thermocouple": {
    objective: "Compare thermometric properties used to measure temperature.",
    sourceReference: "Physics 2017, competency 4.1, printed p. 19",
  },
  "physics/4.5/calorimetry-of-mixtures": {
    objective: "Compare heat exchanged by substances mixed at different initial temperatures.",
    sourceReference: "Physics practical handbook, experiment 25, printed p. 59",
    practicalCompetency: "Measure temperature change in a calorimetry experiment; separate from calculating energy balance in mixture problems.",
  },
  "chemistry/1.1/atomic-number-and-mass-number": {
    objective: "Determine proton and nucleon counts from atomic and mass numbers.",
    sourceReference: "Chemistry syllabus, competency 1.1, printed p. 1",
  },
  "chemistry/1.3/bohr-quantization": {
    objective: "Relate quantized atomic energy levels to hydrogen spectral transitions.",
    sourceReference: "Chemistry syllabus, competency 1.3, printed p. 3",
  },
  "chemistry/1.4/aufbau-exceptions": {
    objective: "Explain selected ground-state configuration exceptions against filling rules.",
    sourceReference: "Chemistry syllabus, competency 1.4, printed p. 4",
  },
  "chemistry/1.4/neutral-ground-state-atomic-configurations-z-1-54": {
    objective: "Write neutral ground-state atomic configurations for Z = 1–54; ionic configurations are covered by the separate ion topic.",
    sourceReference: "Chemistry syllabus, competency 1.4, printed p. 4",
  },
  "chemistry/3.2/half-equation-balancing": {
    objective: "Balance redox equations by separating oxidation and reduction half-equations.",
    sourceReference: "Chemistry syllabus, competency 3.2, printed p. 11",
  },
  "chemistry/3.2/oxidation-number-balancing": {
    objective: "Balance redox equations by matching oxidation-number changes.",
    sourceReference: "Chemistry syllabus, competency 3.2, printed p. 11",
  },
  "chemistry/2.1/ionic-lattice-structure": {
    objective: "Describe ionic lattice structure; quantitative lattice-enthalpy calculations are treated in Unit 5.",
    sourceReference: "Chemistry syllabus, competency 2.1, printed p. 5",
  },
  "chemistry/2.2/electron-domain-and-molecular-geometry": {
    objective: "Predict electron-domain and molecular geometry for central atoms with two to six domains.",
    sourceReference: "Chemistry syllabus, competency 2.2; practical handbook, experiment 2, printed p. 15",
    source: "https://nie.lk/pdffiles/other/eALOM%20Chemistry%20Practical%20Handbook.pdf#page=23",
    practicalCompetency: "Use models to distinguish electron-domain geometry from molecular shape.",
  },
  "chemistry/4.2/molar-volume": {
    objective: "Relate gas amount and volume at stated temperature and pressure.",
    formula: "Vₘ = RT/P",
    sourceReference: "Chemistry syllabus, competency 4.2, printed p. 13 (PDF p. 21)",
  },
  "chemistry/5.2/enthalpy-of-neutralization": {
    objective: "Determine the enthalpy change for an acid-base neutralization from calorimetry.",
    sourceReference: "Chemistry syllabus, competency 5.2; practical handbook, experiment 7, printed p. 31",
    source: "https://nie.lk/pdffiles/other/eALOM%20Chemistry%20Practical%20Handbook.pdf#page=39",
    practicalCompetency: "Measure temperature change and calculate molar neutralization enthalpy.",
  },
  "pure/9.1–9.4/exact-values-at-standard-angles": {
    objective: "Evaluate all six trigonometric functions at standard angles wherever each function is defined.",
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
  "pure/2.1–2.2/inverse-functions": {
    objective: "Determine inverse functions; a one-to-one function has an inverse on its image, and an inverse on the full codomain requires surjectivity.",
    sourceReference: "Combined Mathematics syllabus, competency 2.1–2.2, PDF pp. 20–21",
  },
  "pure/14.1–14.8/inverse-trigonometric-derivatives": {
    objective: "Differentiate inverse trigonometric functions on their principal domains and ranges.",
    sourceReference: "Combined Mathematics syllabus, competency 14.1–14.8, PDF pp. 31–32",
  },
  "pure/22.1–22.3/non-integer-powers-and-convergence": {
    objective: "Explore non-integer binomial powers and convergence conditions.",
    sourceReference: "Combined Mathematics syllabus, competency 22.1–22.3; detailed scope requires confirmation",
    scopeNote: "Extension/unverified: the detailed syllabus clearly supports positive-integer expansion; the non-integer convergence scope remains unconfirmed.",
  },
  "applied/2.4–2.7/force-couple-reduction": {
    objective: "Replace a force system by an equivalent force and couple about a chosen point.",
    sourceReference: "Combined Mathematics syllabus, competency 2.4–2.7, PDF pp. 56–57",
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
    objective: "Compare projectile ranges for complementary and selected launch angles at a fixed speed, with equal launch and landing levels and no air resistance.",
    sourceReference: "Combined Mathematics syllabus, competency 3.7, PDF pp. 65–66",
  },
  "physics/3.1/shm-characteristic-equation-and-graphs": {
    objective: "Relate acceleration to displacement in simple harmonic motion and interpret characteristic motion graphs.",
    formula: "a = −ω²x",
    sourceReference: "Physics 2017, competency 3.1, printed pp. 11–12",
  },
  "physics/3.6/sonic-boom": {
    objective: "Explain the shock-wave effect when a source moves faster than sound.",
    sourceReference: "Physics 2017, competency 3.6, printed p. 15",
  },
  "physics/4.8/isothermal-and-adiabatic-processes": {
    objective: "Distinguish idealized thermal processes using their constraints and pressure-volume paths.",
    sourceReference: "Physics 2017, competency 4.8, printed p. 23",
  },
  "physics/8.8/ac-peak-and-rms-values": {
    objective: "Relate peak and root-mean-square values for sinusoidal alternating current and voltage.",
    sourceReference: "Physics 2017, competency 8.8, printed pp. 36–38",
  },
  "physics/10.2/poiseuille-equation-and-validity": {
    objective: "Apply Poiseuille's relation within its stated laminar-flow assumptions.",
    formula: "Q = πr⁴ΔP/(8ηL)",
    sourceReference: "Physics 2017, competency 10.2, printed pp. 43–44",
  },
  "chemistry/12.1/kp-and-kc-relationship": {
    objective: "Relate gaseous equilibrium constants using the change in gaseous stoichiometric amount.",
    formula: "Kₚ = K꜀(RT)^Δn",
    sourceReference: "Chemistry syllabus, competency 12.1, printed pp. 51–52",
  },
  "chemistry/12.3/henderson-relation-for-monoprotic-buffers": {
    objective: "Estimate buffer pH or pOH for a monoprotic weak-acid or weak-base conjugate pair.",
    formula: "pH = pKₐ + log₁₀([A⁻]/[HA]); pOH = pKᵦ + log₁₀([BH⁺]/[B])",
    sourceReference: "Chemistry syllabus, competency 12.3, printed p. 54",
    scopeNote: "Monoprotic weak-acid and weak-base conjugate pairs only; do not infer polyprotic or quadratic buffer calculations.",
  },
  "chemistry/13.4/aqueous-and-molten-electrode-product-prediction": {
    objective: "Predict cathode and anode products while accounting for aqueous or molten electrolyte and active or inert electrodes.",
    sourceReference: "Chemistry syllabus, competency 13.4, printed p. 63",
  },
  "chemistry/14.3/titanium-dioxide-manufacture": {
    objective: "Describe the curriculum's titanium dioxide production scope and its industrial context.",
    sourceReference: "Chemistry syllabus, competency 14.3, printed p. 65",
    scopeNote: "This specific syllabus item is titanium dioxide manufacture. The pre-existing broader titanium-production catalog title is retained for ID stability.",
  },
  "chemistry/14.3/titanium-production": {
    objective: "Identify titanium resources and applications within the syllabus's mineral-resources scope.",
    sourceReference: "Chemistry syllabus, competency 14.3, printed p. 65",
    scopeNote: "The syllabus also names titanium dioxide manufacture. The existing broader concept key is retained for ID stability; production methods are not inferred from this summary label.",
  },
  "chemistry/11.3/arrhenius-relationship": {
    objective: "Review the relationship of temperature and rate where supported by course material.",
    sourceReference: "Chemistry syllabus, competency 11.3; exact detailed-scope placement unconfirmed",
    scopeNote: "Extension/unresolved: the reviewed detailed syllabus did not establish Arrhenius as a required competency.",
  },
  "chemistry/13.1/specific-and-molar-conductivity": {
    objective: "Interpret molar conductivity as conductivity normalized by amount concentration.",
    sourceReference: "Chemistry syllabus, competency 13.1; exact detailed-scope placement unconfirmed",
    scopeNote: "Extension/unresolved: the reviewed detailed syllabus did not establish molar conductivity as a required competency.",
  },
  "pure/23.1–23.6/complex-roots": {
    objective: "Explore roots of polynomial equations over the complex numbers.",
    sourceReference: "Combined Mathematics syllabus, competency 23.1–23.6; exact scope unconfirmed",
    scopeNote: "Extension/unresolved: the detailed-syllabus source review did not confirm complex roots as a required competency.",
  },
  "chemistry/11.3/first-order-half-life-graph": {
    objective: "Interpret half-life from a first-order concentration-time graph; no half-life formula is required by this competency.",
    sourceReference: "Chemistry syllabus, competency 11.3, printed pp. 48–49",
  },
  "applied/3.9–3.10/tractive-force-and-power": {
    objective: "Use W = Fs cos θ for constant force and P = Fv when force is parallel to velocity.",
    formula: "P = Fv; W = Fs cos θ",
    sourceReference: "Combined Mathematics syllabus, competencies 3.9–3.10, PDF pp. 68–69",
  },
  "applied/3.14–3.16/angular-acceleration-and-tangential-acceleration": {
    objective: "Relate angular acceleration to tangential acceleration at a radius.",
    formula: "aₜ = rα",
    sourceReference: "Combined Mathematics syllabus, competencies 3.14–3.16, PDF pp. 70–71",
  },
  "applied/3.17–3.19/shm-differential-equation-and-solutions": {
    objective: "Connect the SHM differential equation with displacement, velocity and acceleration solutions.",
    formula: "x″ = −ω²x; v² = ω²(A² − x²)",
    sourceReference: "Combined Mathematics syllabus, competencies 3.17–3.19, PDF p. 72",
  },
  "pure/23.7/modulus-loci-and-regions": {
    objective: "Represent complex-number conditions on modulus as loci or regions in the Argand plane.",
    sourceReference: "Combined Mathematics final detailed syllabus, competency 23.7, PDF p. 44; supplementary Grade 13 teacher guide, PDF p. 83",
    source: "https://nie.lk/pdffiles/tg/eALSyl%20ComMaths.pdf#page=44",
    supplementarySource: "https://nie.lk/pdffiles/tg/egr13tg%20commathamatic.pdf#page=83",
  },
  "pure/23.7/argument-loci-and-regions": {
    objective: "Represent complex-number argument conditions as loci or regions in the Argand plane.",
    sourceReference: "Combined Mathematics final detailed syllabus, competency 23.7, PDF p. 44; supplementary Grade 13 teacher guide, PDF p. 83",
    source: "https://nie.lk/pdffiles/tg/eALSyl%20ComMaths.pdf#page=44",
    supplementarySource: "https://nie.lk/pdffiles/tg/egr13tg%20commathamatic.pdf#page=83",
  },
  "pure/23.7/equidistance-locus": {
    objective: "Identify an equidistance condition as a geometric locus in the complex plane.",
    sourceReference: "Combined Mathematics final detailed syllabus, competency 23.7, PDF p. 44; supplementary Grade 13 teacher guide, PDF p. 83",
    source: "https://nie.lk/pdffiles/tg/eALSyl%20ComMaths.pdf#page=44",
    supplementarySource: "https://nie.lk/pdffiles/tg/egr13tg%20commathamatic.pdf#page=83",
  },
  "pure/23.7/cartesian-equations-of-complex-loci": {
    objective: "Translate complex-locus conditions into Cartesian equations or inequalities.",
    sourceReference: "Combined Mathematics final detailed syllabus, competency 23.7, PDF p. 44; supplementary Grade 13 teacher guide, PDF p. 83",
    source: "https://nie.lk/pdffiles/tg/eALSyl%20ComMaths.pdf#page=44",
    supplementarySource: "https://nie.lk/pdffiles/tg/egr13tg%20commathamatic.pdf#page=83",
  },
  "applied/5.1–5.9/z-score": {
    objective: "Standardize a value relative to its mean and standard deviation.",
    sourceReference: "Combined Mathematics detailed syllabus, competency 5.4, PDF p. 77 (printed p. 65)",
  },
  "applied/5.1–5.9/pearson-measures-of-skewness": {
    objective: "Interpret a Pearson measure of distribution skewness.",
    sourceReference: "Combined Mathematics detailed syllabus, competency 5.5, PDF p. 77 (printed p. 65)",
  },
  "physics/3.9/spherical-mirrors": {
    scopeNote: "Supplementary/unresolved: spherical mirrors were not verified in the reviewed detailed 2017 Physics scope; the pre-existing catalog key is preserved.",
  },
  "physics/4.5/electrical-heating-practical": {
    scopeNote: "Supplementary/unresolved: this practical appears in the earlier catalog but is not listed in the reviewed 2017 Physics practical handbook.",
  },
};
type PracticalReference = {
  id: string;
  experiment: string;
  printedPage: number;
  title: string;
};
const practicalReferences: PracticalReference[] = [
  ["physics/1.4/vernier-caliper", "1", 1, "vernier caliper"],
  ["physics/1.4/micrometer-screw-gauge", "2", 6, "micrometer screw gauge"],
  ["physics/1.4/spherometer", "3", 9, "spherometer"],
  ["physics/1.4/travelling-microscope", "4", 11, "travelling microscope"],
  ["physics/2.2/force-parallelogram-practical", "5", 14, "parallelogram of forces"],
  ["physics/2.4/principle-of-moments-practical", "6", 16, "principle of moments"],
  ["physics/2.7/u-tube-density-practical", "7", 18, "density with a U tube"],
  ["physics/2.7/hare-apparatus-density-practical", "8", 20, "density with Hare apparatus"],
  ["physics/2.7/weighted-test-tube-density-practical", "9", 22, "fluid density using a weighted test tube"],
  ["physics/3.1/pendulum-period-practical", "10", 24, "pendulum period"],
  ["physics/3.1/mass-spring-period-practical", "11", 26, "mass-spring period"],
  ["physics/3.4/sonometer-practical", "12", 28, "sonometer"],
  ["physics/3.4/sonometer-length-frequency-practical", "13", 30, "sonometer length and frequency"],
  ["physics/3.5/resonance-tube-practical", "14", 32, "resonance tube"],
  ["physics/3.5/multiple-frequency-resonance-practical", "15", 34, "multiple-frequency resonance"],
  ["physics/3.9/refractive-index-microscope-practical", "16", 36, "refractive index with a microscope"],
  ["physics/3.9/prism-minimum-deviation-practical", "17", 38, "prism minimum deviation"],
  ["physics/3.9/prism-critical-angle-practical", "18", 40, "prism critical angle"],
  ["physics/3.9/spectrometer-prism-angle-practical", "19", 42, "spectrometer prism angle"],
  ["physics/3.9/spectrometer-refractive-index-practical", "20", 45, "spectrometer refractive index"],
  ["physics/3.9/lens-focal-length-practical", "21.1", 47, "convex lens focal length"],
  ["physics/3.9/concave-lens-focal-length-practical", "21.2", 51, "concave lens focal length"],
  ["physics/4.3/atmospheric-pressure-quill-tube-practical", "22", 53, "atmospheric pressure with a quill tube"],
  ["physics/4.3/constant-pressure-gas-practical", "23", 55, "constant-pressure gas relationship"],
  ["physics/4.3/constant-volume-gas-practical", "24", 57, "constant-volume gas relationship"],
  ["physics/4.5/calorimetry-of-mixtures", "25", 59, "calorimetry of mixtures"],
  ["physics/4.5/liquid-heat-capacity-cooling-practical", "26", 61, "liquid heat capacity by cooling"],
  ["physics/4.6/ice-fusion-latent-heat-practical", "27", 64, "latent heat of fusion of ice"],
  ["physics/4.6/water-vaporization-latent-heat-practical", "28", 66, "latent heat of water vaporization"],
  ["physics/4.7/relative-humidity-calorimeter-practical", "29", 68, "relative humidity by calorimetry"],
  ["physics/4.9/searle-thermal-conductivity-practical", "30", 70, "thermal conductivity with Searle apparatus"],
  ["physics/8.3/dry-cell-emf-and-internal-resistance-practical", "31", 73, "dry-cell emf and internal resistance"],
  ["physics/8.6/metre-bridge-practical", "32", 75, "temperature coefficient of resistance with a metre bridge"],
  ["physics/8.7/comparing-electromotive-forces", "33", 77, "comparison of electromotive forces"],
  ["physics/8.7/measuring-internal-resistance", "34", 79, "measurement of internal resistance"],
  ["physics/9.1/diode-forward-i-v-practical", "35", 81, "diode forward current-voltage characteristics"],
  ["physics/9.2/transistor-transfer-curve-practical", "36", 83, "transistor transfer curve"],
  ["physics/9.4/logic-gate-truth-table-practical", "37", 85, "logic-gate truth tables"],
  ["physics/10.1/young-modulus-practical", "38", 87, "Young modulus"],
  ["physics/10.2/capillary-flow-viscosity-practical", "39", 90, "viscosity by capillary flow"],
  ["physics/10.3/microscope-slide-surface-tension-practical", "40", 92, "surface tension with microscope slides"],
  ["physics/10.3/capillary-rise-surface-tension-practical", "41", 94, "surface tension by capillary rise"],
  ["physics/10.3/jaeger-surface-tension-practical", "42", 96, "surface tension with Jaeger apparatus"],
  ["chemistry/1.1/cathode-rays", "1", 10, "cathode rays"],
  ["chemistry/2.2/electron-domain-and-molecular-geometry", "2", 15, "electron-domain and molecular geometry"],
  ["chemistry/3.2/glassware-and-balance-handling", "3", 17, "glassware and balance handling"],
  ["chemistry/3.3/standard-solution-practical", "4", 21, "standard solution preparation"],
  ["chemistry/4.2/molar-volume-of-oxygen-practical", "5", 23, "molar volume of oxygen"],
  ["chemistry/4.2/relative-atomic-mass-of-magnesium-practical", "6", 27, "relative atomic mass of magnesium"],
  ["chemistry/5.2/enthalpy-of-neutralization", "7", 31, "enthalpy of neutralization"],
  ["chemistry/5.2/hess-law-calorimetry-practical", "8", 35, "Hess law calorimetry"],
  ["chemistry/6.1/comparison-of-s-block-metal-reactivity-practical", "9", 42, "reactivity of s-block metals"],
  ["chemistry/6.1/flame-tests-practical", "10", 44, "flame tests"],
  ["chemistry/6.2/anion-identification-practical", "11", 46, "anion identification"],
  ["chemistry/6.2/nitrogen-in-air-practical", "12", 49, "nitrogen in air"],
  ["chemistry/6.2/halide-identification-practical", "13", 51, "halide identification"],
  ["chemistry/6.2/thiosulfate-standardization-practical", "14", 54, "thiosulfate standardization"],
  ["chemistry/6.2/ammonia-and-ammonium-identification-practical", "15", 57, "ammonia and ammonium identification"],
  ["chemistry/6.3/salt-solubility-comparison-practical", "16", 59, "salt solubility comparison"],
  ["chemistry/6.3/thermal-stability-comparison-practical", "17", 61, "thermal stability comparison"],
  ["chemistry/6.4/aqueous-complex-ion-colours-practical", "18", 63, "aqueous complex ion colours"],
  ["chemistry/6.5/iron-ii-redox-titration-practical", "19", 65, "iron(II) redox titration"],
  ["chemistry/6.5/permanganate-standardization-practical", "20", 67, "permanganate standardization"],
  ["chemistry/6.6/complex-colour-changes-practical", "21", 69, "complex ion colour changes"],
  ["chemistry/6.6/manganese-oxidation-states-practical", "22", 71, "manganese oxidation states"],
  ["chemistry/6.6/qualitative-cation-tests", "23", 73, "qualitative cation tests"],
  ["chemistry/8.2/alkene-and-alkyne-identification-practical", "24", 75, "alkene and alkyne identification"],
  ["chemistry/9.1/alcohol-identification-practical", "25", 80, "alcohol identification"],
  ["chemistry/9.3/phenol-identification", "26", 81, "phenol identification"],
  ["chemistry/9.4/carbonyl-identification-practical", "27", 83, "carbonyl identification"],
  ["chemistry/9.5/carboxylic-acid-properties-practical", "28", 86, "carboxylic acid properties"],
  ["chemistry/10.3/aniline-identification-practical", "29", 88, "aniline identification"],
  ["chemistry/11.3/magnesium-concentration-rate-practical", "30", 90, "magnesium concentration and rate"],
  ["chemistry/11.3/thiosulfate-concentration-rate-practical", "31", 95, "thiosulfate concentration and rate"],
  ["chemistry/11.5/iron-iii-iodide-reaction-order-practical", "32", 98, "iron(III) iodide reaction order"],
  ["chemistry/12.1/iron-iii-thiocyanate-equilibrium-practical", "33", 102, "iron(III) thiocyanate equilibrium"],
  ["chemistry/12.1/temperature-and-gas-equilibrium-practical", "34", 105, "temperature and gas equilibrium"],
  ["chemistry/12.2/salt-solution-ph-practical", "35", 109, "salt solution pH"],
  ["chemistry/12.2/carbonate-titration-practical", "36", 111, "carbonate titration"],
  ["chemistry/12.4/calcium-hydroxide-solubility-product-practical", "37", 114, "calcium hydroxide solubility product"],
  ["chemistry/12.7/partition-coefficient-measurement-practical", "38", 117, "partition coefficient measurement"],
  ["chemistry/13.3/electrochemical-series-practical", "39", 120, "electrochemical series"],
  ["chemistry/13.3/silver-silver-chloride-reference-electrode-practical", "40", 122, "silver-silver chloride reference electrode"],
  ["chemistry/14.1/soap-preparation-practical", "41", 126, "soap preparation"],
  ["chemistry/14.5/essential-oil-steam-distillation-practical", "42", 130, "essential oil steam distillation"],
  ["chemistry/14.5/biodiesel-preparation-practical", "43", 133, "biodiesel preparation"],
  ["chemistry/14.5/vinegar-acidity-practical", "44", 135, "vinegar acidity"],
  ["chemistry/14.7/winkler-dissolved-oxygen-practical", "45", 138, "dissolved oxygen by Winkler method"],
].map(([id, experiment, printedPage, title]) => ({
  id: String(id),
  experiment: String(experiment),
  printedPage: Number(printedPage),
  title: String(title),
}));
export const journeyPracticalReferences = practicalReferences;
const practicalById = new Map(
  practicalReferences.map((entry) => [entry.id, entry]),
);
const gasSinhalaSource =
  "https://nie.lk/pdffiles/other/sGr12OM%20CheResoBookU45.pdf#page=8";
const gasSinhala: Record<string, string> = {
  "chemistry/unit-4": "පදාර්ථයේ වායුමය අවස්ථාව",
  "chemistry/4.2/scope-gas-laws": "වායු නියම",
  "chemistry/4.2/boyle-s-law": "බොයිල් නියමය",
  "chemistry/4.2/charles-s-law": "චාල්ස් නියමය",
  "chemistry/4.2/molar-volume": "මවුලික පරිමාව",
  "chemistry/4.2/ideal-gas-equation": "පරිපූර්ණ වායු සමීකරණය",
  "chemistry/4.2/combined-gas-relationship": "සංයුක්ත වායු සමීකරණය",
  "chemistry/4.4/dalton-s-law": "ඩෝල්ටන්ගේ ආංශික පීඩන නියමය",
};
const chemistrySinhala =
  "https://nie.lk/pdffiles/Chemistry%20Resource%20Books/Grade%2012-%20Chemistry%20Resource%20Book-%20General%20%26%20Inorganic%20Chemistry%20%28Unit%201%2C%202%2C%203%20%26%206%29-%20Sinhala.pdf";
const energeticsSinhala =
  "https://nie.lk/pdffiles/Chemistry%20Resource%20Books/Grade%2012-%20Chemistry%20Resource%20Book-%20Physical%20Chemistry-%20Part%20I%20%28Unit%204%20%26%205%29-%20Sinhala.pdf";
const physicsSinhala = "https://online.fliphtml5.com/fpvjb/cwhd/";
const physicsSinhalaGuide = "https://nie.lk/pdffiles/tg/sGr12TG%20Physics.pdf";
const sinhala: Record<string, [label: string, source: string]> = {
  "physics/unit-1": ["මිනුම", physicsSinhala],
  "physics/unit-2": ["යාන්ත්‍ර විද්‍යාව", physicsSinhala],
  "physics/unit-3": ["දෝලන හා තරංග", "https://online.fliphtml5.com/fpvjb/dqka/"],
  "physics/1.1/scientific-method": ["විද්‍යාත්මක ක්‍රමවේදය", physicsSinhalaGuide + "#page=11"],
  "physics/1.4/vernier-caliper": ["වර්නියර් කැලිපරය", physicsSinhalaGuide + "#page=17"],
  "physics/1.4/micrometer-screw-gauge": ["මයික්‍රෝමීටර් ඉස්කුරුප්පු ආමානය", physicsSinhalaGuide + "#page=17"],
  "physics/1.4/spherometer": ["ගෝලමානය", physicsSinhalaGuide + "#page=17"],
  "physics/2.1": ["චලිතය", physicsSinhalaGuide + "#page=19"],
  "physics/2.1/displacement-and-velocity": ["විස්ථාපනය හා ප්‍රවේගය", physicsSinhalaGuide + "#page=19"],
  "physics/2.1/acceleration": ["ත්වරණය", physicsSinhalaGuide + "#page=19"],
  "physics/2.1/relative-velocity": ["සාපේක්ෂ ප්‍රවේගය", physicsSinhalaGuide + "#page=19"],
  "physics/2.6": ["භ්‍රමණ චලිතය", physicsSinhalaGuide + "#page=27"],
  "physics/2.6/angular-momentum": ["කෝණික ගම්‍යතාව", physicsSinhalaGuide + "#page=27"],
  "physics/2.6/centripetal-acceleration": ["කේන්ද්‍රාභිසාරී ත්වරණය", physicsSinhalaGuide + "#page=27"],
  "physics/2.8": ["තරල ගති විද්‍යාව", physicsSinhalaGuide + "#page=33"],
  "physics/2.8/bernoulli-s-equation": ["බ’නුලි සමීකරණය", physicsSinhalaGuide + "#page=33"],
  "physics/3.1/simple-harmonic-motion": ["සරල අනුවර්තී චලිතය", physicsSinhalaGuide + "#page=34"],
  "chemistry/unit-1": ["පරමාණුක ව්‍යුහය", chemistrySinhala + "#page=1"],
  "chemistry/unit-2": ["ව්‍යුහය සහ බන්ධනය", chemistrySinhala + "#page=1"],
  "chemistry/unit-3": ["රසායනික ගණනය", chemistrySinhala + "#page=99"],
  "chemistry/unit-5": ["ශක්ති විද්‍යාව", energeticsSinhala + "#page=35"],
  "chemistry/unit-6": ["s, p හා d ගොනුවල මූලද්‍රව්‍ය රසායනය", chemistrySinhala + "#page=139"],
  "chemistry/1.1/cathode-rays": ["කැතෝඩ කිරණ", "https://nie.lk/pdffiles/other/sGr12OM%20CheResoBookU123.pdf#page=14"],
  "chemistry/1.1/relative-atomic-mass": ["සාපේක්ෂ පරමාණුක ස්කන්ධය", "https://nie.lk/pdffiles/other/sGr12OM%20CheResoBookU123.pdf#page=9"],
  "chemistry/1.2/electromagnetic-radiation": ["විද්‍යුත්-චුම්බක විකිරණ", "https://nie.lk/pdffiles/other/sGr12OM%20CheResoBookU123.pdf#page=9"],
  "chemistry/1.4/quantum-numbers": ["ක්වොන්ටම් අංක", "https://nie.lk/pdffiles/other/sGr12OM%20CheResoBookU123.pdf#page=9"],
  "chemistry/1.5/electronegativity": ["විද්‍යුත්-සෘණතාව", chemistrySinhala + "#page=50"],
  "chemistry/2.1/covalent-and-coordinate-bonds": ["සහසංයුජ බන්ධනය", chemistrySinhala + "#page=54"],
  "chemistry/3.1": ["ඔක්සිකරණ අංකය", chemistrySinhala + "#page=99"],
  "chemistry/3.2/mole-and-avogadro-constant": ["මවුල හා ඇවගාඩ්‍රෝ නියතය", chemistrySinhala + "#page=99"],
  "chemistry/3.2/molar-mass": ["මවුලික ස්කන්ධය", chemistrySinhala + "#page=99"],
  "chemistry/3.3/dilution": ["තනුකකරණය", chemistrySinhala + "#page=128"],
  "chemistry/5.1/enthalpy": ["එන්තැල්පිය", energeticsSinhala + "#page=36"],
  "chemistry/5.2/hess-cycles": ["හෙස් නියමය", energeticsSinhala + "#page=35"],
  "chemistry/5.3/born-haber-cycles": ["බෝන්-හේබර් චක්‍රය", energeticsSinhala + "#page=55"],
  "chemistry/5.3/lattice-enthalpy": ["දැලිස් එන්තැල්පිය", energeticsSinhala + "#page=35"],
  "chemistry/5.4/gibbs-energy": ["ගිබ්ස් නිදහස් ශක්තිය", energeticsSinhala + "#page=36"],
};
const foundations: Record<string, string> = {
  "pure/1.1–1.2/classifying-real-numbers":
    "O/L arithmetic and fraction notation.",
  "physics/1.2/si-base-quantities": "O/L measurement and unit conventions.",
  "chemistry/1.1/subatomic-particles": "O/L atomic structure vocabulary.",
  "applied/1.1–1.4/magnitude-and-direction":
    "O/L geometry and directed line segments.",
  "physics/1.5/vector-addition": "O/L geometry with directed lengths and angles.",
  "physics/1.5/vector-resolution": "O/L right-triangle trigonometry.",
  "physics/2.2/moments": "O/L right-triangle trigonometry for a perpendicular arm.",
  "chemistry/4.2/pressure-measurement-and-units":
    "O/L gas and liquid pressure measurement and pressure units.",
  "chemistry/3.2/mole-and-avogadro-constant":
    "O/L mole and molar-mass calculations.",
  "chemistry/4.2/avogadro-s-law":
    "O/L mole and molar-mass calculations.",
  "chemistry/2.1/lewis-structures":
    "O/L valence-electron counting and simple Lewis structures.",
  "chemistry/4.2/gas-stoichiometry":
    "O/L inspection balancing of chemical equations.",
};
const foundationDetails: Record<string, { source: string; reference: string }> = {
  "applied/1.1–1.4/magnitude-and-direction": {
    source: "https://nie.lk/pdffiles/tg/e10tim109.pdf#page=139",
    reference: "Grade 10 Mathematics teacher guide, geometry and directed lengths, PDF p. 139",
  },
  "physics/1.5/vector-addition": {
    source: "https://nie.lk/pdffiles/tg/e10tim109.pdf#page=139",
    reference: "Grade 10 Mathematics teacher guide, geometry and directed lengths, PDF p. 139",
  },
  "physics/1.5/vector-resolution": {
    source: "https://nie.lk/pdffiles/tg/s11tim168.pdf#page=133",
    reference: "Grade 11 Mathematics teacher guide, competency 13.1, printed p. 120",
  },
  "physics/2.2/moments": {
    source: "https://nie.lk/pdffiles/tg/s11tim168.pdf#page=133",
    reference: "Grade 11 Mathematics teacher guide, competency 13.1, printed p. 120",
  },
  "chemistry/4.2/pressure-measurement-and-units": {
    source: "https://nie.lk/pdffiles/tg/e10tim110.pdf",
    reference: "Grade 10 Science teacher guide, competency 3.7, printed pp. 39–40",
  },
  "chemistry/3.2/mole-and-avogadro-constant": {
    source: "https://nie.lk/pdffiles/tg/e10tim110.pdf",
    reference: "Grade 10 Science teacher guide, competency 2.2, printed pp. 16–18",
  },
  "chemistry/4.2/avogadro-s-law": {
    source: "https://nie.lk/pdffiles/tg/e10tim110.pdf",
    reference: "Grade 10 Science teacher guide, competency 2.2, printed pp. 16–18",
  },
  "chemistry/2.1/lewis-structures": {
    source: "https://nie.lk/pdffiles/tg/e10tim110.pdf",
    reference: "Grade 10 Science teacher guide, competency 2.3, printed pp. 18–20",
  },
  "chemistry/4.2/gas-stoichiometry": {
    source: "https://nie.lk/pdffiles/tg/e10tim110.pdf",
    reference: "Grade 10 Science teacher guide, competency 2.4, printed p. 20 onward",
  },
};
const scienceTerms = {
  physics: ["2.5", "3.5", "4.9", "7.6", "10.2", "11.6"],
  chemistry: ["3.3", "6.6", "10.3", "12.2", "13.4", "14.8"],
};
const mathTerms = {
  pure: [12, 15, 17, 19, 23, 26],
  applied: [2, 4, 9, 14, 17, 19],
};

type TermNote = Pick<JourneyNode, "objective" | "formula" | "conditions" | "prerequisiteResearchStatus">;
const termNotes = new Map<string, TermNote>();
for (const line of term2Notes.trim().split(/\r?\n/)) {
  if (!line || line.startsWith("#")) continue;
  const [id, objective, formula, conditions, reviewed] = line.split(" | ");
  if (!id || !objective || termNotes.has(id) ||
      (reviewed !== "reviewed" && reviewed !== "foundational" && reviewed !== "unresolved"))
    throw Error(`Invalid term research note: ${id}`);
  termNotes.set(id, { objective, formula: formula || undefined, conditions: conditions || undefined, prerequisiteResearchStatus: reviewed });
}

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
    const common = {
      subject: subject.id,
      source:
        subject.code === "physics" && key === "2.7"
          ? "https://nie.lk/pdffiles/tg/eGr12TG%20Physics.pdf#page=31"
          : subject.source,
    };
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
    const term = key === "11.1–11.2" && subject.code === "pure"
      ? "Grade 12 · Terms 1–2 (NIE suggested)"
      : lessonTerm(subject.code, key, unitNumber);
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
        const note = termNotes.get(conceptId);
        const triangleReference = subject.code === "pure" && key === "11.1–11.2"
          ? slug === "sine-rule" || slug === "cosine-rule" ? "11.1" : "11.2"
          : undefined;
        const conceptTerm = triangleReference
          ? `Grade 12 · Term ${triangleReference === "11.1" ? 1 : 2} (NIE suggested)`
          : term;
        const readinessScope = conceptTerm?.startsWith("Grade 12 · Term 1")
          ? "term-1"
          : conceptTerm?.startsWith("Grade 12 · Term 2") ? "term-2" : undefined;
        const foundationDetail = foundationDetails[conceptId];
        const practical = practicalById.get(conceptId);
        const practicalSource = practical
          ? subject.code === "physics"
            ? `https://nie.lk/pdffiles/other/eALOM%20PysicsPracBook.pdf#page=${practical.printedPage + 14}`
            : `https://nie.lk/pdffiles/other/eALOM%20Chemistry%20Practical%20Handbook.pdf#page=${practical.printedPage + 8}`
          : undefined;
        const [gasObjective, gasFormula] =
          subject.code === "chemistry" && key.startsWith("4.")
            ? (gasDetails[slug] ?? [])
            : [];
        const reference = triangleReference ?? key;
        const objective = detail?.objective ?? note?.objective ?? gasObjective;
        const formula = detail?.formula ?? note?.formula ?? gasFormula;
        catalog.push({
          ...common,
          id: conceptId,
          parent: subtopic,
          title: concept,
          kind: "concept",
          term: conceptTerm,
          readinessScope,
          reference,
          foundation: foundations[conceptId],
          foundationSource: foundationDetail?.source,
          foundationReference: foundationDetail?.reference,
          objective,
          formula,
          conditions: note?.conditions,
          researchStatus: "unresolved",
          prerequisiteResearchStatus: note?.prerequisiteResearchStatus ?? "unresolved",
          provenance: "Official syllabus scope; concept breakdown is editorial.",
          sourceReference:
            detail?.sourceReference ??
            (practical
              ? `${subject.color} practical handbook, experiment ${practical.experiment}, printed p. ${practical.printedPage}`
              : `NIE competency ${reference}`),
          supplementarySource: detail?.supplementarySource,
          practicalCompetency:
            detail?.practicalCompetency ??
            (practical
              ? `Recognize and interpret the ${practical.title} practical competency. Catalog inclusion does not record practical completion.`
              : undefined),
          scopeNote: detail?.scopeNote,
          source: detail?.source ?? practicalSource ?? common.source,
        });
      }
    }
  }
}
for (const id of termNotes.keys()) {
  if (!catalog.some((node) => node.id === id && node.readinessScope))
    throw Error(`Term research note has no in-scope concept: ${id}`);
}
const translatedUnits = new Set(["physics/unit-1", "physics/unit-2", "physics/unit-3",
  "chemistry/unit-1", "chemistry/unit-2", "chemistry/unit-3", "chemistry/unit-4", "chemistry/unit-5", "chemistry/unit-6"]);
export const journeyCatalog: readonly JourneyNode[] = catalog.map((node) => {
  const gasLabel = gasSinhala[node.id];
  const [label, source] = sinhala[node.id] ?? (gasLabel ? [gasLabel, gasSinhalaSource] : []);
  if (label) return { ...node, sinhala: label, sinhalaSource: source, translationStatus: "verified" };
  if (translatedUnits.has(node.id) || ((node.id.startsWith("physics/") || node.id.startsWith("chemistry/")) &&
    (node.readinessScope || node.term?.startsWith("Grade 12 · Term 1") || node.term?.startsWith("Grade 12 · Term 2"))))
    return { ...node, translationStatus: "unresolved" };
  return node;
});
