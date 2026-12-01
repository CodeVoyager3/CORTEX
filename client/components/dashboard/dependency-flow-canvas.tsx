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

interface DependencyFlowCanvasProps {
  rootEntity: string;
  callers: string[];
  dependencies: string[];
  onSelectSymbol: (symbol: string) => void;
}

function isTestNode(label: string): boolean {
  return /(\.test\.|\.spec\.|__tests__|\/tests?\/|tests?$)/i.test(label);
}

export function DependencyFlowCanvas({
  rootEntity,
  callers,
  dependencies,
  onSelectSymbol,
}: DependencyFlowCanvasProps) {
  const { nodes, edges } = useMemo(() => {
    const builtNodes: Node[] = [];
    const builtEdges: Edge[] = [];

    const maxSide = Math.max(callers.length, dependencies.length, 1);
    const centerY = Math.max(120, ((maxSide - 1) * 84) / 2);

    builtNodes.push({
      id: 'root',
      position: { x: 320, y: centerY },
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      data: { label: rootEntity },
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
      },
    });

    callers.slice(0, 12).forEach((rawCaller, idx) => {
      const sym = rawCaller.split(' ')[0] ?? rawCaller;
      const id = `caller-${idx}`;
      builtNodes.push({
        id,
        position: { x: 20, y: idx * 84 + 20 },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: { label: rawCaller, symbol: sym },
        style: {
          background: 'var(--card)',
          border: '1px solid var(--border)',
          borderRadius: 10,
          padding: '8px 12px',
          fontFamily: 'var(--font-geist-mono), monospace',
          fontSize: 11,
          color: 'var(--foreground)',
          cursor: 'pointer',
          maxWidth: 230,
        },
      });
      builtEdges.push({
        id: `e-${id}-root`,
        source: id,
        target: 'root',
        animated: true,
        style: { stroke: '#fb923c', strokeWidth: 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#fb923c' },
      });
    });

    dependencies.slice(0, 16).forEach((dep, idx) => {
      const id = `dep-${idx}`;
      const isTest = isTestNode(dep);
      builtNodes.push({
        id,
        position: { x: 640, y: idx * 84 + 20 },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: { label: dep, symbol: dep },
        style: {
          background: isTest ? 'rgba(16, 185, 129, 0.12)' : 'var(--card)',
          border: isTest ? '1px solid rgba(16, 185, 129, 0.5)' : '1px solid var(--border)',
          borderRadius: 10,
          padding: '8px 12px',
          fontFamily: 'var(--font-geist-mono), monospace',
          fontSize: 11,
          color: 'var(--foreground)',
          cursor: 'pointer',
          maxWidth: 250,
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
  }, [rootEntity, callers, dependencies]);

  return (
    <div className="h-[440px] w-full rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 overflow-hidden">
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
