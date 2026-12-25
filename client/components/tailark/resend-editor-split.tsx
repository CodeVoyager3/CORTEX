'use client'

import React from 'react'

const files = [
    {
        name: 'blastRadius.service.ts',
        risk: 'Risk 64 · Moderate',
        riskTone: 'text-[#ffc53d]',
        verdict: '4 callers affected, no tests changed.',
        callers: [
            'review.service.ts:214',
            'dependencies.controller.ts:180',
        ],
        code: `export async function calculateBlastRadius(
  repositoryId: string,
  symbolName: string,
  filePath?: string,
) {
  const edgeCount = await prisma.symbolEdge.count({
    where: { repositoryId },
  })

  // Strict ts-morph mode: zero bare-name fallback
  if (edgeCount > 0) {
    return queryStrictSymbolEdges(
      repositoryId,
      symbolName,
      filePath,
    )
  }

  return queryFallbackAstGraph(repositoryId, symbolName)
}`,
    },
    {
        name: '.cortexrc.json',
        risk: 'Policy · Active',
        riskTone: 'text-[#46fea5]',
        verdict: 'Loaded strictly from repository base branch.',
        callers: [
            'controllers → prisma (blocked)',
            'requireTestsForBlastRadius: 3',
        ],
        code: `{
  "rules": {
    "layers": {
      "controllers": {
        "cannotImport": ["prisma", "workers"]
      },
      "services": {
        "cannotImport": ["controllers"]
      }
    },
    "requireTestsForBlastRadius": 3,
    "blockHighRiskWithoutTests": true
  }
}`,
    },
    {
        name: 'review.service.ts',
        risk: 'Persisted · DB',
        riskTone: 'text-[#70b8ff]',
        verdict: 'Writes riskScore, changedSymbols, and blastRadius.',
        callers: [
            'GET /api/reviews/:id',
            'pr-impact-panel.tsx:142',
        ],
        code: `await prisma.pRReview.update({
  where: { id: review.id },
  data: {
    status: 'completed',
    riskScore: computedRiskScore,
    changedSymbols: changedNames,
    blastRadius: blastSummary,
    findingsCount: findings.length,
  },
})`,
    },
]

export default function ResendEditorSplit() {
    const [activeFile, setActiveFile] = React.useState(files[0].name)
    const current = files.find((f) => f.name === activeFile) ?? files[0]

    return (
        <section className="bg-black py-28 sm:py-36 px-6">
            <div className="mx-auto max-w-6xl text-center">
                <h2 className="font-sans text-4xl sm:text-[3.5rem] font-normal tracking-[-0.03em] leading-[1.15] text-[#f0f0f0]">
                    Inspect every breaking caller
                </h2>
                <p className="mx-auto mt-4 max-w-xl text-[15px] text-[#a1a4a5]">
                    Switch between changed source files, base-branch rules, and persisted PR verdicts in one clean surface.
                </p>

                <div className="resend-hairline-card mt-12 overflow-hidden rounded-[22px] text-left">
                    {/* Chrome */}
                    <div className="flex items-center gap-2 border-b border-border/70 bg-[#060709] px-4 py-3">
                        <span className="size-2.5 rounded-full bg-[#ff5f56]/80" />
                        <span className="size-2.5 rounded-full bg-[#ffbd2e]/80" />
                        <span className="size-2.5 rounded-full bg-[#27c93f]/80" />
                        <span className="ml-3 font-mono text-xs text-[#a1a4a5]">cortex-impact-view</span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[340px]">
                        {/* File tree (Tabs 3 pattern) */}
                        <div className="border-b lg:border-b-0 lg:border-r border-border/70 bg-[#050608] p-3 lg:col-span-3 space-y-1">
                            {files.map((file) => {
                                const isActive = file.name === activeFile
                                return (
                                    <button
                                        key={file.name}
                                        type="button"
                                        onClick={() => setActiveFile(file.name)}
                                        className={`w-full rounded-lg px-3 py-2 text-left font-mono text-xs transition-colors duration-200 cursor-pointer ${
                                            isActive
                                                ? 'bg-[rgba(211,237,248,0.114)] text-[#70b8ff]'
                                                : 'text-[#a1a4a5] hover:bg-white/[0.04] hover:text-foreground'
                                        }`}
                                    >
                                        {file.name}
                                    </button>
                                )
                            })}
                        </div>

                        {/* Code viewer */}
                        <div className="border-b lg:border-b-0 lg:border-r border-border/70 bg-[#020304] p-5 overflow-x-auto lg:col-span-5">
                            <pre className="font-mono text-[12px] leading-6 text-[#d4d8dd]">
                                {current.code}
                            </pre>
                        </div>

                        {/* Live Verdict Preview */}
                        <div className="flex flex-col justify-center bg-[#060709] p-6 lg:col-span-4 space-y-4">
                            <span className={`font-mono text-xs font-medium ${current.riskTone}`}>
                                {current.risk}
                            </span>
                            <h3 className="text-lg font-medium text-foreground leading-snug">
                                {current.verdict}
                            </h3>
                            <div className="space-y-2 border-t border-border/70 pt-4 font-mono text-[11px]">
                                <p className="text-[10px] uppercase tracking-wider text-[#a1a4a5]">Linked references</p>
                                {current.callers.map((c) => (
                                    <div key={c} className="rounded-lg border border-border/70 bg-[#020304] px-3 py-2 text-[#70b8ff]">
                                        {c}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    )
}
