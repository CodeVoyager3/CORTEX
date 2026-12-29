export interface ReviewIssue {
  filePath: string;
  lineNumber: number;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical' | string;
}

export interface ArchitectureRule {
  name?: string;
  from: string;
  disallowImport: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  message?: string;
}

export interface CortexRcConfig {
  rules?: ArchitectureRule[];
}

export interface RuleCheckChunk {
  filePath: string;
  startLine: number;
  imports: string[];
  resolvedImports?: string[];
}

export function parseCortexRc(rawJson: string): CortexRcConfig {
  try {
    const parsed = JSON.parse(rawJson) as CortexRcConfig;
    if (!parsed || !Array.isArray(parsed.rules)) return { rules: [] };
    return {
      rules: parsed.rules.filter(
        (r) => typeof r?.from === 'string' && typeof r?.disallowImport === 'string',
      ),
    };
  } catch {
    return { rules: [] };
  }
}

/**
 * Deterministically checks architectural import boundaries defined in `.cortexrc.json`
 * against parsed code.
 */
export function evaluateArchitectureRules(
  config: CortexRcConfig,
  chunks: RuleCheckChunk[],
): ReviewIssue[] {
  const rules = config.rules ?? [];
  if (rules.length === 0 || chunks.length === 0) return [];

  const issues: ReviewIssue[] = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    const normalizedFile = chunk.filePath.replace(/\\/g, '/');
    const allImports = [...chunk.imports, ...(chunk.resolvedImports ?? [])];

    for (const rule of rules) {
      if (!normalizedFile.includes(rule.from)) continue;

      const violated = allImports.some((imp) =>
        imp.replace(/\\/g, '/').includes(rule.disallowImport),
      );
      if (!violated) continue;

      const key = `${normalizedFile}::${rule.name ?? rule.disallowImport}`;
      if (seen.has(key)) continue;
      seen.add(key);

      issues.push({
        filePath: chunk.filePath,
        lineNumber: Math.max(1, chunk.startLine),
        severity: rule.severity ?? 'high',
        description:
          rule.message ??
          `Architectural rule violation (${rule.name ?? 'boundary'}): "${rule.from}" must not import "${rule.disallowImport}".`,
      });
    }
  }

  return issues;
}
