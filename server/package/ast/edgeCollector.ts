import { MODULE_SYMBOL } from './languages';
import { normalizePath } from './imports';
import { reachableFrom } from './nativeImpact';
import type { CodeChunk } from './parser';
import type { ResolvedSymbolEdge } from './tsEdges';

export interface ParsedFile {
  path: string;
  chunks: CodeChunk[];
  resolvedImports: string[];
}

export interface Target {
  file: string;
  symbol: string;
  line: number;
  /** What kind of chunk it is: `function`, `declaration`, `field` and so on. */
  type: string;
}

/** A place where a name is used. Positions are zero-based. */
export interface Use {
  name: string;
  line: number;
  character: number;
  /** The function or class the use sits in, or `<module>`. */
  from: string;
  kind: 'use' | 'import' | 'base';
}

/** `x.save()` with an unknown `x` is only worth mentioning when few things it could mean exist. */
const MAX_POSSIBLE_TARGETS = 3;
const MAX_OVERRIDES = 20;

const keyOf = (t: { file: string; symbol: string }) => `${t.file}\0${t.symbol}`;

/**
 * Turns answers to "where is this defined?" into edges, for any language with classes.
 *
 * - `call` and `import` edges are certain.
 * - `maybe` edges are what only running the code would tell: a call that could reach an
 *   overriding method, or a function whose exact target couldn't be worked out.
 */
export class EdgeCollector {
  private readonly targets = new Map<string, Target>();
  private readonly byLine = new Map<string, Target>();
  private readonly matchable = new Map<string, Map<string, Target>>();
  /** One thing with several places, such as a C++ prototype and its definition. */
  private readonly groups = new Map<string, Set<Target>>();
  private readonly edges = new Map<string, ResolvedSymbolEdge>();
  private readonly parents: Array<{ child: Target; base: Target }> = [];
  private readonly calls: Array<{ file: string; use: Use; target: Target }> = [];
  private readonly unknown: Array<{ file: string; use: Use; types: ReadonlySet<string> }> = [];
  /** Methods made to be replaced: abstract or virtual. */
  private readonly open = new Set<Target>();
  readonly names = new Set<string>();

  constructor(
    private readonly files: readonly ParsedFile[],
    /** Between a class and its member: `.` or `::`. */
    private readonly separator: string,
    rules: {
      /** Whether something unresolved with this name may be matched to it. */
      matchable(chunk: CodeChunk): boolean;
      /** Whether a method is meant to be filled in by other classes. */
      isOpen(chunk: CodeChunk): boolean;
    },
  ) {
    for (const { path, chunks } of files) {
      for (const chunk of chunks) {
        if (!chunk.symbol || !chunk.nameLine) continue;
        const found = { file: path, symbol: chunk.symbol, line: chunk.startLine, type: chunk.type };
        const target = this.targets.get(keyOf(found)) ?? found;
        this.targets.set(keyOf(found), target);
        this.byLine.set(`${path}:${chunk.nameLine}:${chunk.name}`, target);
        this.names.add(chunk.name);
        if (rules.isOpen(chunk)) this.open.add(target);
        if (!rules.matchable(chunk)) continue;
        if (!this.matchable.has(chunk.name)) this.matchable.set(chunk.name, new Map());
        this.matchable.get(chunk.name)!.set(keyOf(target), target);
      }
    }
  }

  target(file: string, symbol: string): Target | undefined {
    return this.targets.get(keyOf({ file, symbol }));
  }

  /** What is defined under `name` at one of these places. Lines are zero-based. */
  targetsAt(name: string, places: ReadonlyArray<{ file: string; line: number }>): Target[] {
    const found = new Set<Target>();
    for (const { file, line } of places) {
      const target = this.byLine.get(`${file}:${line + 1}:${name}`);
      if (target) found.add(target);
    }
    return [...found];
  }

  /** Records that two places are the same thing. */
  unite(a: Target, b: Target): void {
    const from = this.groupOf(a);
    const into = this.groupOf(b);
    if (from === into) return;
    for (const member of from) {
      into.add(member);
      this.groups.set(keyOf(member), into);
    }
  }

  private groupOf(target: Target): Set<Target> {
    const key = keyOf(target);
    let group = this.groups.get(key);
    if (!group) this.groups.set(key, (group = new Set([target])));
    return group;
  }

  /**
   * Where edges to a target point. A header and its source file count as one place (reviews look
   * at both), so only the definition is kept.
   */
  private placesOf(target: Target): Target[] {
    const group = this.groupOf(target);
    if (group.size === 1) return [target];
    const places = new Map<string, Target>();
    for (const member of group) {
      const key = `${normalizePath(member.file)}\0${member.symbol}`;
      const kept = places.get(key);
      if (!kept || (kept.type === 'declaration' && member.type !== 'declaration')) places.set(key, member);
    }
    return [...places.values()];
  }

  connect(file: string, use: Pick<Use, 'from' | 'line'>, to: Target, kind: ResolvedSymbolEdge['kind']): void {
    const strength = { call: 0, import: 1, implements: 2, maybe: 3 } as const;
    for (const member of this.placesOf(to)) {
      if (file === member.file && use.from === member.symbol) continue;
      // Changing a field changes its class, whose own functions are part of the same file.
      if (file === member.file && member.type === 'field') continue;
      const key = `${file}\0${use.from}\0${keyOf(member)}`;
      const existing = this.edges.get(key);
      if (existing && strength[existing.kind] <= strength[kind]) continue;
      this.edges.set(key, {
        fromFile: file, fromSymbol: use.from, fromLine: use.line + 1,
        toFile: member.file, toSymbol: member.symbol, toLine: member.line, kind,
      });
    }
  }

  /** Call once every `unite` is done. */
  addUse(file: string, use: Use, targets: readonly Target[]): void {
    for (const target of targets) {
      const child = use.kind === 'base' ? this.target(file, use.from) : undefined;
      if (child) this.parents.push({ child, base: target });
      this.connect(file, use, target, use.kind === 'import' ? 'import' : 'call');
      if (use.kind === 'use') this.calls.push({ file, use, target });
    }
  }

  /** `types`: the kinds of thing it could be. */
  addUnknown(file: string, use: Use, types: ReadonlySet<string>): void {
    this.unknown.push({ file, use, types });
  }

  finish(): ResolvedSymbolEdge[] {
    this.addOverrides();
    this.addPossible();

    // A file that uses something doesn't also need to be listed for importing it.
    const used = new Set<string>();
    const pair = (e: ResolvedSymbolEdge) => `${e.fromFile}\0${e.toFile}\0${e.toSymbol}`;
    for (const e of this.edges.values()) if (e.kind === 'call') used.add(pair(e));
    const result = [...this.edges.values()].filter((e) => e.kind !== 'import' || !used.has(pair(e)));

    // Importing a file runs its top-level code.
    const pathsOf = new Map<string, string[]>();
    for (const { path } of this.files) {
      const key = normalizePath(path);
      pathsOf.set(key, [...(pathsOf.get(key) ?? []), path]);
    }
    for (const { path, resolvedImports } of this.files) {
      for (const key of resolvedImports) {
        for (const target of pathsOf.get(key) ?? []) {
          result.push({
            fromFile: path, fromSymbol: MODULE_SYMBOL, fromLine: 1,
            toFile: target, toSymbol: MODULE_SYMBOL, toLine: 1, kind: 'import',
          });
        }
      }
    }
    return result;
  }

  /** Calling Animal.speak may run Dog.speak, and changing an abstract Animal.speak breaks Dog.speak. */
  private addOverrides(): void {
    const children = new Map<Set<Target>, Target[]>();
    for (const { child, base } of this.parents) {
      const group = this.groupOf(base);
      const list = children.get(group);
      if (list) list.push(child);
      else children.set(group, [child]);
    }
    if (children.size === 0) return;

    const overridesOf = (target: Target): Target[] => {
      const at = target.symbol.lastIndexOf(this.separator);
      if (at === -1) return [];
      const method = target.symbol.slice(at + this.separator.length);
      if (/^__\w+__$/.test(method)) return [];
      const found = new Set<Target>();
      const queue: Set<Target>[] = [];
      for (const member of this.groupOf(target)) {
        const owner = this.target(member.file, member.symbol.slice(0, member.symbol.lastIndexOf(this.separator)));
        if (owner && !queue.includes(this.groupOf(owner))) queue.push(this.groupOf(owner));
      }
      const seen = new Set(queue);
      for (const group of queue) {
        for (const child of children.get(group) ?? []) {
          const next = this.groupOf(child);
          if (seen.has(next)) continue;
          seen.add(next);
          queue.push(next);
          const override = this.target(child.file, child.symbol + this.separator + method);
          if (override) found.add(override);
        }
      }
      return found.size <= MAX_OVERRIDES ? [...found] : [];
    };

    for (const target of this.open) {
      for (const override of overridesOf(target)) {
        this.connect(override.file, { from: override.symbol, line: override.line - 1 }, target, 'implements');
      }
    }

    const cache = new Map<Target, Target[]>();
    for (const { file, use, target } of this.calls) {
      if (!cache.has(target)) cache.set(target, overridesOf(target));
      for (const override of cache.get(target)!) this.connect(file, use, override, 'maybe');
    }
  }

  /** A call that couldn't be followed: anything with that name the file could have got hold of. */
  private addPossible(): void {
    const importsOf = new Map<string, string[]>();
    for (const { path, resolvedImports } of this.files) {
      const key = normalizePath(path);
      importsOf.set(key, [...(importsOf.get(key) ?? []), ...resolvedImports]);
    }
    const visible = new Map<string, Set<string>>();
    for (const { file, use, types } of this.unknown) {
      const candidates = [...(this.matchable.get(use.name)?.values() ?? [])].filter((t) => types.has(t.type));
      const groups = new Set(candidates.map((t) => this.groupOf(t)));
      if (groups.size === 0 || groups.size > MAX_POSSIBLE_TARGETS) continue;
      if (!visible.has(file)) {
        visible.set(file, reachableFrom(normalizePath(file), (key) => importsOf.get(key) ?? []));
      }
      const seen = visible.get(file)!;
      for (const group of groups) {
        const members = [...group];
        if (members.some((t) => seen.has(normalizePath(t.file)))) this.connect(file, use, members[0]!, 'maybe');
      }
    }
  }
}
