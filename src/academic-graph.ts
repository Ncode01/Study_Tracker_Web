import type { TopicIndex } from "./al";
import { learningOf } from "./al";
import type { Item } from "./domain";
import {
  curriculumVersion,
  journeyCatalog,
  journeySlug,
  type JourneyNode,
} from "./journey-catalog";
import relationships from "./journey-dependencies.txt?raw";

export type Relationship = {
  id: string;
  prerequisite: string;
  dependent: string;
  kind: "required" | "helpful" | "related";
  why: string;
  provenance: "inferred" | "workspace";
  source?: string;
};

const byCatalogId = new Map(journeyCatalog.map((node) => [node.id, node]));
const catalogChildren = new Map<string, JourneyNode[]>();
for (const node of journeyCatalog) append(catalogChildren, node.parent, node);
export const defaultRelationships: Relationship[] = relationships
  .trim()
  .split(/\r?\n/)
  .filter((line) => line.trim().length > 0)
  .map((line) => {
    const [pair, why, source] = line.split(" | ");
    const [prerequisite, symbol, dependent] = pair.split(" ");
    const a = byCatalogId.get(prerequisite);
    const b = byCatalogId.get(dependent);
    if (a?.kind !== "concept" || b?.kind !== "concept" || !why ||
        ![">", "+", "~"].includes(symbol))
      throw Error(`Invalid Journey relationship: ${pair}`);
    return {
      id: `${prerequisite}:${dependent}`,
      prerequisite,
      dependent,
      why,
      kind:
        symbol === ">" ? "required" : symbol === "+" ? "helpful" : "related",
      provenance: "inferred",
      source: source || b.source,
    };
  });

function append<T>(index: Map<string, T[]>, key: string, value: T) {
  const existing = index.get(key);
  if (existing) existing.push(value);
  else index.set(key, [value]);
}

function unitOf(node: JourneyNode) {
  let current = node;
  while (current.kind !== "unit") {
    const parent = byCatalogId.get(current.parent);
    if (!parent) return undefined;
    current = parent;
  }
  return current;
}

const aliases: Record<string, string[]> = {
  "chemistry/unit-4": ["Gaseous state", "State of matter: Gaseous state"],
  "chemistry/unit-6": ["s-, p-, d-block chemistry"],
  "chemistry/unit-7": ["Foundations of organic chemistry"],
  "chemistry/3.2/mole-and-avogadro-constant": ["Moles", "Mole concept"],
  "chemistry/3.2/concentration-units": ["Concentration"],
  "chemistry/3.3/mole-ratios-and-limiting-reactants": ["Stoichiometry"],
  "chemistry/4.2/ideal-gas-equation": ["Ideal gas law"],
  "physics/unit-5": ["Gravitational fields"],
  "physics/unit-6": ["Electrostatics", "Electrostatic field"],
  "physics/unit-7": ["Magnetic fields"],
  "physics/1.2/si-base-quantities": ["SI units"],
  "physics/1.4/vernier-caliper": ["Vernier calipers"],
  "pure/unit-derivatives": ["Derivatives"],
};
const labels = (node: JourneyNode) =>
  [node.title, ...(aliases[node.id] ?? [])].map(journeySlug);

export const readyForStudy = (topic?: Item<"topic">) =>
  !!topic &&
  (learningOf(topic) === "Practicing" || learningOf(topic) === "Confident");

export type GraphPath = { id: string; edges: Relationship[]; helpfulAlternative?: Relationship[] };
type TraversalScope = "same-subject" | "all-subjects";
type TraversalOptions = {
  direct?: boolean;
  scope: TraversalScope;
};

export class AcademicGraph {
  readonly nodes = new Map(byCatalogId);
  readonly children = new Map(catalogChildren);
  readonly topicByNode = new Map<string, Item<"topic">>();
  readonly nodeByTopic = new Map<string, string>();
  readonly incoming = new Map<string, Relationship[]>();
  readonly outgoing = new Map<string, Relationship[]>();
  readonly ambiguous = new Set<string>();
  private readonly descendants = new Map<string, JourneyNode[]>();

  constructor(topics: TopicIndex) {
    const workspace = [...topics.byId.values()].filter(
      (topic) => topic.track === "al-2028",
    );
    const keys = new Map<string, Item<"topic">[]>();
    const titles = new Map<string, Item<"topic">[]>();
    for (const topic of workspace) {
      if (topic.curriculumKey) append(keys, topic.curriculumKey, topic);
      append(titles, topic.subject + "/" + journeySlug(topic.title), topic);
    }
    for (const node of journeyCatalog) {
      const explicit = keys.get(curriculumVersion + "/" + node.id) ?? [];
      const unit = unitOf(node);
      const unitTopic = unit && this.topicByNode.get(unit.id);
      const names = labels(node);
      const candidates = explicit.length
        ? explicit
        : node.kind === "unit" || (node.kind === "concept" && unitTopic)
          ? names
              .flatMap((name) => titles.get(node.subject + "/" + name) ?? [])
              .filter(
                (topic) =>
                  !topic.curriculumKey?.startsWith(curriculumVersion + "/") &&
                  (node.kind === "unit"
                    ? !topics
                        .breadcrumb(topic.id)
                        .slice(0, -1)
                        .some((parent) => !/grade|term/i.test(parent.title))
                    : topics.leafIds.has(topic.id) &&
                      topics
                        .breadcrumb(topic.id)
                        .some((parent) => parent.id === unitTopic?.id)),
              )
          : [];
      const matches = [...new Set(candidates)].filter(
        (topic) => topic.subject === node.subject,
      );
      const topic = matches[0];
      if (matches.length > 1 || (topic && this.nodeByTopic.has(topic.id))) {
        this.ambiguous.add(node.id);
        continue;
      }
      if (topic && !topic.archived) this.link(node.id, topic);
    }
    const unmapped = workspace
      .filter(
        (topic) =>
          !topic.archived &&
          topics.under(topic.id).length &&
          !this.nodeByTopic.has(topic.id),
      )
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    for (const topic of unmapped) this.link("topic/" + topic.id, topic);
    for (const topic of unmapped) {
      const id = "topic/" + topic.id;
      const parent = this.nodeByTopic.get(topic.parent ?? "") ?? topic.subject;
      const node: JourneyNode = {
        id,
        parent,
        subject: topic.subject,
        title: topic.title,
        kind: "workspace",
      };
      this.nodes.set(id, node);
      this.children.set(parent, [...(this.children.get(parent) ?? []), node]);
    }
    for (const topic of workspace) {
      const dependent = this.nodeByTopic.get(topic.id);
      if (!dependent) continue;
      for (const prerequisiteTopic of topic.prerequisiteIds ?? []) {
        const prerequisite = this.nodeByTopic.get(prerequisiteTopic);
        if (
          prerequisite &&
          this.topicByNode.get(prerequisite)?.track === topic.track
        )
          this.add({
            id: `${prerequisite}:${dependent}`,
            prerequisite,
            dependent,
            kind: "required",
            provenance: "workspace",
            why: "Saved prerequisite in Studies.",
          });
      }
    }
    for (const edge of defaultRelationships) this.add(edge);
  }

  private link(id: string, topic: Item<"topic">) {
    this.topicByNode.set(id, topic);
    this.nodeByTopic.set(topic.id, id);
  }

  private add(edge: Relationship) {
    if (
      edge.dependent === edge.prerequisite ||
      this.incoming.get(edge.dependent)?.some((entry) => entry.id === edge.id)
    )
      return;
    const cycle =
      edge.kind === "required" &&
      this.walk(edge.dependent, "down", ["required"], { scope: "all-subjects" }).some(
        (path) => path.id === edge.prerequisite,
      );
    const resolved = cycle
      ? {
          ...edge,
          kind: "related" as const,
          why:
            edge.why +
            " Shown as related because a saved prerequisite conflicts with this direction.",
        }
      : edge;
    append(this.incoming, resolved.dependent, resolved);
    append(this.outgoing, resolved.prerequisite, resolved);
  }

  path(id: string) {
    const path: JourneyNode[] = [];
    let node = this.nodes.get(id);
    while (node && path.length < 15) {
      path.unshift(node);
      node = this.nodes.get(node.parent);
    }
    return path;
  }

  under(id: string): JourneyNode[] {
    const cached = this.descendants.get(id);
    if (cached) return cached;
    const children = this.children.get(id) ?? [];
    const nodes = children.flatMap((node) => [node, ...this.under(node.id)]);
    this.descendants.set(id, nodes);
    return nodes;
  }

  walk(
    id: string,
    direction: "up" | "down",
    kinds: readonly Relationship["kind"][],
    { direct, scope }: TraversalOptions = { scope: "all-subjects" },
  ): GraphPath[] {
    const visited = new Set([id]);
    const queue: GraphPath[] = [{ id, edges: [] }];
    const index = direction === "up" ? this.incoming : this.outgoing;
    for (const cursor of queue) {
      if (direct && cursor.edges.length) break;
      for (const edge of index.get(cursor.id) ?? []) {
        if (!kinds.includes(edge.kind) || !this.inScope(edge, scope)) continue;
        const next = direction === "up" ? edge.prerequisite : edge.dependent;
        if (visited.has(next)) continue;
        visited.add(next);
        queue.push({ id: next, edges: [...cursor.edges, edge] });
      }
    }
    return queue.slice(1);
  }

  private inScope(edge: Relationship, scope: TraversalScope) {
    return scope === "all-subjects" ||
      this.nodes.get(edge.prerequisite)?.subject === this.nodes.get(edge.dependent)?.subject;
  }

  connections(id: string, direction: "up" | "down", options: TraversalOptions, helpful: boolean) {
    const required = this.walk(id, direction, ["required"], options);
    if (!helpful) return required;
    const requiredIds = new Set(required.map((path) => path.id));
    const supplemental = this.walk(id, direction, ["required", "helpful"], options)
      .filter((path) => path.edges.some((edge) => edge.kind === "helpful"));
    const alternatives = new Map(supplemental.map((path) => [path.id, path.edges]));
    return [
      ...required.map((path) => ({ ...path, helpfulAlternative: alternatives.get(path.id) })),
      ...supplemental.filter((path) => !requiredIds.has(path.id)),
    ];
  }

  readiness(id: string) {
    const required = this.walk(id, "up", ["required"], { scope: "same-subject" });
    const helpful = this.walk(id, "up", ["helpful"], { direct: true, scope: "same-subject" });
    return {
      unresolvedResearch: [id, ...required.map((path) => path.id)].filter(
        (key) => this.nodes.get(key)?.prerequisiteResearchStatus === "unresolved",
      ),
      ready: required.filter((path) =>
        readyForStudy(this.topicByNode.get(path.id)),
      ),
      missing: required.filter((path) => {
        const topic = this.topicByNode.get(path.id);
        return topic && !readyForStudy(topic);
      }),
      unverified: required.filter((path) => !this.topicByNode.has(path.id)),
      helpful: helpful.filter(
        (path) => !readyForStudy(this.topicByNode.get(path.id)),
      ),
    };
  }

  recovery(targets: string[], scope: TraversalScope = "same-subject") {
    const ordered: string[] = [];
    const visited = new Set<string>();
    function visit(graph: AcademicGraph, id: string) {
      for (const edge of graph.incoming.get(id) ?? []) {
        if (edge.kind !== "required" || !graph.inScope(edge, scope) || visited.has(edge.prerequisite))
          continue;
        visited.add(edge.prerequisite);
        visit(graph, edge.prerequisite);
        if (!readyForStudy(graph.topicByNode.get(edge.prerequisite)))
          ordered.push(edge.prerequisite);
      }
    }
    for (const target of targets) visit(this, target);
    return ordered;
  }
}

const cache = new WeakMap<TopicIndex, AcademicGraph>();
export function academicGraph(topics: TopicIndex) {
  const existing = cache.get(topics);
  if (existing) return existing;
  const graph = new AcademicGraph(topics);
  cache.set(topics, graph);
  return graph;
}
