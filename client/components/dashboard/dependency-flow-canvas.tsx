'use client';

import { useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
  MarkerType,
  Position,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { BlastRadiusInfo } from '@/lib/api';

interface DependencyFlowCanvasProps {
  rootEntity: string;
  callers: string[];
  dependencies: string[];
  blastRadius?: BlastRadiusInfo;
  showBlastRadius?: boolean;
  onSelectSymbol: (symbol: string) => void;
}

function isTestNode(label: string): boolean {
  return /(\.test\.|\.spec\.|__tests__|\/tests?\/|tests?$)/i.test(label);
}

/** Parses `"symbolName (path/to/file.ts)"` or `"path/to/file.ts"` cleanly. */
function parseNodeRef(raw: string): { symbol: string; displayTitle: string; sub?: string; clickable: boolean } {
  const match = raw.match(/^([^\s(]+)\s+\(([^)]+)\)$/);
  if (match && match[1]) {
    return { symbol: match[1], displayTitle: match[1], sub: match[2], clickable: true };
  }
  const looksLikeFile = raw.includes('/') && !raw.includes(' ');
  if (looksLikeFile) {
    const lastSlash = raw.lastIndexOf('/');
    const fileName = raw.slice(lastSlash + 1);
    const dir = raw.slice(0, lastSlash);
    return {
      symbol: raw,
      displayTitle: fileName || raw,
      sub: dir || undefined,
      clickable: false,
    };
  }
  return {
    symbol: raw,
    displayTitle: raw,
    clickable: true,
  };
}

export function DependencyFlowCanvas({
  rootEntity,
  callers,
  dependencies,
  blastRadius,
  showBlastRadius = false,
  onSelectSymbol,
}: DependencyFlowCanvasProps) {
  const { nodes, edges } = useMemo(() => {
    const builtNodes: Node[] = [];
    const builtEdges: Edge[] = [];

    if (showBlastRadius && blastRadius && blastRadius.nodes.length > 0) {
      const hop1 = blastRadius.nodes.filter((n) => n.hopDepth <= 1);
      const hop2 = blastRadius.nodes.filter((n) => n.hopDepth === 2);
      const hop3 = blastRadius.nodes.filter((n) => n.hopDepth >= 3);
      const columns = [hop1, hop2, hop3];
      const maxRows = Math.max(1, hop1.length, hop2.length, hop3.length);
      const centerY = Math.max(110, ((Math.min(maxRows, 10) - 1) * 78) / 2);

      builtNodes.push({
        id: 'root',
        position: { x: 20, y: centerY },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: { label: rootEntity },
        style: {
          background: 'rgba(249, 115, 22, 0.16)',
          border: '1.5px solid #f97316',
          borderRadius: 12,
          padding: '10px 14px',
          fontFamily: 'var(--font-geist-mono), monospace',
          fontSize: 12,
          fontWeight: 700,
          color: 'var(--foreground)',
          boxShadow: '0 8px 24px rgba(249,115,22,0.18)',
        },
      });

      const hopColors: Record<number, { bg: string; border: string; stroke: string }> = {
        1: { bg: 'rgba(249, 115, 22, 0.10)', border: 'rgba(249, 115, 22, 0.55)', stroke: '#f97316' },
        2: { bg: 'rgba(59, 130, 246, 0.10)', border: 'rgba(59, 130, 246, 0.55)', stroke: '#3b82f6' },
        3: { bg: 'rgba(168, 85, 247, 0.10)', border: 'rgba(168, 85, 247, 0.55)', stroke: '#a855f7' },
      };

      const nodeIdBySymbol = new Map<string, string>();
      nodeIdBySymbol.set(rootEntity, 'root');

      // Register node IDs per column first so Hop-2/Hop-3 edges resolve true parent symbols via `viaSymbol`
      const columnNodeIds: string[][] = columns.map((col, colIdx) => {
        const hop = colIdx + 1;
        return col.slice(0, 10).map((item, rowIdx) => {
          const id = `blast-${hop}-${rowIdx}`;
          if (!nodeIdBySymbol.has(item.symbolName)) {
            nodeIdBySymbol.set(item.symbolName, id);
          }
          return id;
        });
      });

      columns.forEach((col, colIdx) => {
        const hop = colIdx + 1;
        const x = 280 + colIdx * 280;
        col.slice(0, 10).forEach((item, rowIdx) => {
          const id = columnNodeIds[colIdx]![rowIdx]!;
          const palette = item.isTest
            ? { bg: 'rgba(16, 185, 129, 0.14)', border: 'rgba(16, 185, 129, 0.65)', stroke: '#10b981' }
            : hopColors[hop] ?? hopColors[1]!;

          builtNodes.push({
            id,
            position: { x, y: rowIdx * 82 + 20 },
            sourcePosition: Position.Right,
            targetPosition: Position.Left,
            data: {
              symbol: item.symbolName,
              label: (
                <div className="text-left leading-tight overflow-hidden" title={`${item.symbolName} (${item.filePath})`}>
                  <div className="font-semibold truncate max-w-[205px]">{item.symbolName}</div>
                  <div className="text-[10px] opacity-70 truncate max-w-[205px] mt-0.5">
                    {item.isTest ? 'TEST · ' : `Hop ${hop} · `}
                    {item.filePath}
                  </div>
                </div>
              ),
            },
            style: {
              background: palette.bg,
              border: `1.2px solid ${palette.border}`,
              borderRadius: 10,
              padding: '8px 11px',
              fontFamily: 'var(--font-geist-mono), monospace',
              fontSize: 11,
              color: 'var(--foreground)',
              cursor: 'pointer',
              width: 230,
              overflow: 'hidden',
            },
          });

          const sourceId =
            (item.viaSymbol ? nodeIdBySymbol.get(item.viaSymbol) : undefined) ?? 'root';
          builtEdges.push({
            id: `e-${sourceId}-${id}`,
            source: sourceId,
            target: id,
            animated: hop === 1,
            style: { stroke: palette.stroke, strokeWidth: 1.5 },
            markerEnd: { type: MarkerType.ArrowClosed, color: palette.stroke },
          });
        });
      });

      return { nodes: builtNodes, edges: builtEdges };
    }

    const maxSide = Math.max(callers.length, dependencies.length, 1);
    const centerY = Math.max(120, ((Math.min(maxSide, 12) - 1) * 84) / 2);

    builtNodes.push({
      id: 'root',
      position: { x: 320, y: centerY },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      data: {
        label: (
          <div className="truncate max-w-[200px]" title={rootEntity}>
            {rootEntity}
          </div>
        ),
      },
      style: {
        background: 'rgba(249, 115, 22, 0.16)',
        border: '1.5px solid #f97316',
        borderRadius: 12,
        padding: '10px 16px',
        fontFamily: 'var(--font-geist-mono), monospace',
        fontSize: 12,
        fontWeight: 700,
        color: 'var(--foreground)',
        boxShadow: '0 8px 24px rgba(249,115,22,0.18)',
        maxWidth: 235,
        overflow: 'hidden',
      },
    });

    callers.slice(0, 12).forEach((rawCaller, idx) => {
      const parsed = parseNodeRef(rawCaller);
      const id = `caller-${idx}`;
      const isTest = isTestNode(rawCaller);
      builtNodes.push({
        id,
        position: { x: 20, y: idx * 84 + 20 },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: {
          symbol: parsed.clickable ? parsed.symbol : undefined,
          label: (
            <div className="text-left leading-tight overflow-hidden" title={rawCaller}>
              <div className="font-semibold truncate">{parsed.displayTitle}</div>
              {parsed.sub && (
                <div className="text-[10px] opacity-65 truncate mt-0.5">{parsed.sub}</div>
              )}
            </div>
          ),
        },
        style: {
          background: isTest ? 'rgba(16, 185, 129, 0.12)' : 'var(--card)',
          border: isTest ? '1px solid rgba(16, 185, 129, 0.55)' : '1px solid var(--border)',
          borderRadius: 10,
          padding: '8px 12px',
          fontFamily: 'var(--font-geist-mono), monospace',
          fontSize: 11,
          color: 'var(--foreground)',
          cursor: parsed.clickable ? 'pointer' : 'default',
          width: 235,
          overflow: 'hidden',
        },
      });
      builtEdges.push({
        id: `e-${id}-root`,
        source: id,
        target: 'root',
        animated: true,
        style: { stroke: isTest ? '#10b981' : '#fb923c', strokeWidth: 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color: isTest ? '#10b981' : '#fb923c' },
      });
    });

    dependencies.slice(0, 16).forEach((dep, idx) => {
      const parsed = parseNodeRef(dep);
      const id = `dep-${idx}`;
      const isTest = isTestNode(dep);
      builtNodes.push({
        id,
        position: { x: 640, y: idx * 84 + 20 },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: {
          symbol: parsed.clickable ? parsed.symbol : undefined,
          label: (
            <div className="text-left leading-tight overflow-hidden" title={dep}>
              <div className="font-semibold truncate">{parsed.displayTitle}</div>
              {parsed.sub && (
                <div className="text-[10px] opacity-65 truncate mt-0.5">{parsed.sub}</div>
              )}
            </div>
          ),
        },
        style: {
          background: isTest ? 'rgba(16, 185, 129, 0.12)' : 'var(--card)',
          border: isTest ? '1px solid rgba(16, 185, 129, 0.5)' : '1px solid var(--border)',
          borderRadius: 10,
          padding: '8px 12px',
          fontFamily: 'var(--font-geist-mono), monospace',
          fontSize: 11,
          color: 'var(--foreground)',
          cursor: parsed.clickable ? 'pointer' : 'default',
          width: 245,
          overflow: 'hidden',
        },
      });
      builtEdges.push({
        id: `e-root-${id}`,
        source: 'root',
        target: id,
        style: { stroke: isTest ? '#10b981' : '#f97316', strokeWidth: 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color: isTest ? '#10b981' : '#f97316' },
      });
    });

    return { nodes: builtNodes, edges: builtEdges };
  }, [rootEntity, callers, dependencies, blastRadius, showBlastRadius]);

  return (
    <div className="relative h-[440px] w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 overflow-hidden">
      {showBlastRadius && blastRadius && blastRadius.nodes.length > 0 && (
        <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white/90 dark:bg-neutral-900/90 backdrop-blur px-2.5 py-1 text-[10px] font-mono">
          <span className="flex items-center gap-1 text-orange-500">
            <span className="w-2 h-2 rounded-full bg-orange-500" /> Hop 1
          </span>
          <span className="flex items-center gap-1 text-blue-500">
            <span className="w-2 h-2 rounded-full bg-blue-500" /> Hop 2
          </span>
          <span className="flex items-center gap-1 text-purple-500">
            <span className="w-2 h-2 rounded-full bg-purple-500" /> Hop 3
          </span>
          <span className="flex items-center gap-1 text-emerald-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500" /> Test
          </span>
        </div>
      )}
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        onNodeClick={(_event, node) => {
          const sym = (node.data as { symbol?: string })?.symbol;
          if (sym) onSelectSymbol(sym);
        }}
      >
        <Background gap={20} size={1} />
        <Controls />
        <MiniMap zoomable pannable />
      </ReactFlow>
    </div>
  );
}
