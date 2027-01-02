import type { ImpactLink } from '@/lib/api';

/** The server's id for the one function being looked at. */
export const ROOT = 'root';

/** Code in the middle: what is being changed. */
export interface ChangedCode {
  id: string;
  name: string;
  file: string;
  line?: number;
  opens?: boolean;
}

/** Code that depends on it. */
export interface AffectedCode {
  id: string;
  symbolName: string;
  filePath: string;
  hopDepth: number;
  isTest: boolean;
  line?: number | null;
  opens?: boolean;
}

export interface PlacedNode {
  id: string;
  name: string;
  file: string;
  /** 0 for the middle, then steps away from it. */
  hop: number;
  isTest: boolean;
  /** How many others in the graph depend on this one. */
  dependents: number;
  size: number;
  x: number;
  y: number;
  z: number;
}

export interface Layout {
  nodes: PlacedNode[];
  links: ImpactLink[];
  /** Distance from the middle for 1, 2 and 3 steps. 0 where there is nothing. */
  rings: [number, number, number];
  /** How far the changed code itself spreads. */
  core: number;
}

/** Shells are squashed into a disc, so that steps read as rings. */
const FLAT = 0.74;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** The same text always gives the same number from 0 to 1, so a graph looks the same every time. */
function seed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

const hopOf = (node: AffectedCode) => Math.min(3, Math.max(1, node.hopDepth));

/**
 * Places every node on the shell of its own step. Within a shell, code from one file stays together,
 * and each node stays on the side of what it was reached through.
 */
export function layoutImpact(changed: readonly ChangedCode[], affected: readonly AffectedCode[], links: readonly ImpactLink[]): Layout {
  // Several changes share the middle, as a small cluster.
  const core = changed.length > 1 ? 5 * Math.cbrt(changed.length) + 2 : 0;
  const count = [0, 0, 0];
  for (const n of affected) count[hopOf(n) - 1]! += 1;
  const rings: [number, number, number] = [0, 0, 0];
  let edge = 0;
  count.forEach((n, i) => {
    if (n === 0) return;
    edge = Math.max(edge + (edge ? 17 : 25 + core), 4.9 * Math.sqrt(n));
    rings[i] = edge;
  });

  const inbound = new Map<string, number>();
  const inward = new Map<string, string[]>();
  for (const { from, to } of links) {
    inbound.set(to, (inbound.get(to) ?? 0) + 1);
    inward.set(from, [...(inward.get(from) ?? []), to]);
  }

  // Every file gets its own direction, biggest first.
  const files = new Map<string, number>();
  for (const n of affected) files.set(n.filePath, (files.get(n.filePath) ?? 0) + 1);
  const anchors = new Map(
    [...files].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([file], i) => {
      const y = files.size === 1 ? 0 : 1 - (2 * (i + 0.5)) / files.size;
      const r = Math.sqrt(1 - y * y);
      return [file, [Math.cos(i * GOLDEN) * r, y, Math.sin(i * GOLDEN) * r]] as const;
    }),
  );

  const roots: PlacedNode[] = changed.map(({ id, name, file }, i) => {
    const y = changed.length === 1 ? 0 : 1 - (2 * (i + 0.5)) / changed.length;
    const r = Math.sqrt(1 - y * y) * core;
    const dependents = inbound.get(id) ?? 0;
    return {
      id, name, file, hop: 0, isTest: false, dependents, size: changed.length === 1 ? 4 : 2.3 + Math.min(1.2, Math.sqrt(dependents) * 0.25),
      x: Math.cos(i * GOLDEN) * r, y: y * core * FLAT, z: Math.sin(i * GOLDEN) * r,
    };
  });
  const sides = new Map(core ? roots.map((n) => [n.id, unit([n.x, n.y, n.z])]) : []);

  type Point = { node: AffectedCode; hop: number; d: [number, number, number] };
  const placed = new Map<string, Point>();
  const points = [...affected].sort((a, b) => a.hopDepth - b.hopDepth).map((node): Point => {
    const anchor = anchors.get(node.filePath)!;
    const parents = (inward.get(node.id) ?? []).map((id) => placed.get(id)?.d ?? sides.get(id)).filter((d) => d !== undefined);
    const d = anchor.map((v, axis) =>
      v * (parents.length ? 0.35 : 1) + parents.reduce((sum, p) => sum + p[axis]!, 0) / (parents.length || 1)
      + (seed(`${node.id}${axis}`) - 0.5) * 0.7) as Point['d'];
    const point = { node, hop: hopOf(node), d: unit(d) };
    placed.set(node.id, point);
    return point;
  });

  // Push apart what shares a shell, and pull towards what it depends on.
  for (let round = 0; round < 140; round++) {
    const cool = 1 - round / 140;
    for (const a of points) {
      const push: [number, number, number] = [0, 0, 0];
      for (const b of points) {
        if (a === b || Math.abs(a.hop - b.hop) > 1) continue;
        const dx = a.d[0] - b.d[0], dy = a.d[1] - b.d[1], dz = a.d[2] - b.d[2];
        const near = dx * dx + dy * dy + dz * dz + 0.002;
        const force = (a.hop === b.hop ? 1 : 0.3) / near / Math.max(8, count[b.hop - 1]!);
        push[0] += dx * force; push[1] += dy * force; push[2] += dz * force;
      }
      for (const id of inward.get(a.node.id) ?? []) {
        const d = placed.get(id)?.d ?? sides.get(id);
        if (d) for (let i = 0; i < 3; i++) push[i]! += (d[i]! - a.d[i]!) * 0.5;
      }
      a.d = unit([a.d[0] + push[0] * 0.12 * cool, a.d[1] + push[1] * 0.12 * cool, a.d[2] + push[2] * 0.12 * cool]);
    }
  }

  const nodes: PlacedNode[] = points.map(({ node, hop, d }) => {
    const r = rings[hop - 1]! * (0.94 + seed(node.id) * 0.12);
    const dependents = inbound.get(node.id) ?? 0;
    return {
      id: node.id, name: node.symbolName, file: node.filePath, hop, isTest: node.isTest, dependents,
      size: [1.9, 1.6, 1.35][hop - 1]! + Math.min(1.5, Math.sqrt(dependents) * 0.4),
      x: d[0] * r, y: d[1] * r * FLAT, z: d[2] * r,
    };
  });
  return {
    nodes: [...roots, ...nodes],
    links: [...links],
    rings,
    core,
  };
}

function unit([x, y, z]: [number, number, number]): [number, number, number] {
  const n = Math.hypot(x, y, z) || 1;
  return [x / n, y / n, z / n];
}

/** The shortest way from a node to the change behind it, starting at the change. */
export function pathTo(id: string, { nodes, links }: Layout): string[] {
  const hop = new Map(nodes.map((n) => [n.id, n.hop]));
  const path = [id];
  while ((hop.get(path[0]!) ?? 0) > 0) {
    const at = path[0]!;
    const next = links
      .filter((l) => l.from === at && (hop.get(l.to) ?? 9) < hop.get(at)!)
      .sort((a, b) => Number(b.certain) - Number(a.certain) || hop.get(a.to)! - hop.get(b.to)!)[0];
    if (!next) break;
    path.unshift(next.to);
  }
  return path;
}

/** Everything a change reaches, itself included. */
export function reachOf(id: string, { links }: Layout): Set<string> {
  const reached = new Set([id]);
  for (const at of reached) for (const link of links) if (link.to === at) reached.add(link.from);
  return reached;
}
