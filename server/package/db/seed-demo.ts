import { prisma } from './prisma';

async function seedDemo() {
  const repo = await prisma.repository.upsert({
    where: { owner_name: { owner: 'CodeVoyager3', name: 'CORTEX' } },
    update: { isPublicDemo: true, lastIndexedSha: 'demo-v2-sha' },
    create: {
      owner: 'CodeVoyager3',
      name: 'CORTEX',
      isPublicDemo: true,
      lastIndexedSha: 'demo-v2-sha',
    },
  });

  const chunks = [
    {
      id: 'server/package/ast/diff.ts::function::parseDiffHunks::0',
      repositoryId: repo.id,
      filePath: 'server/package/ast/diff.ts',
      symbolName: 'parseDiffHunks',
      nodeType: 'function',
      startLine: 22,
      endLine: 52,
      content: 'export function parseDiffHunks(diffText: string): FileDiffHunks[] { ... }',
      imports: [],
      resolvedImports: [],
      calls: ['exec'],
    },
    {
      id: 'server/app/worker-service/services/blastRadius.service.ts::class::BlastRadiusService::0',
      repositoryId: repo.id,
      filePath: 'server/app/worker-service/services/blastRadius.service.ts',
      symbolName: 'calculateBlastRadius',
      nodeType: 'method',
      startLine: 45,
      endLine: 112,
      content: 'public async calculateBlastRadius(repositoryId: string, modifiedFiles: string[], modifiedSymbols: string[]) { ... }',
      imports: ['../../../package/db/prisma', '../../../package/ast/imports'],
      resolvedImports: ['server/package/db/prisma', 'server/package/ast/imports'],
      calls: ['buildTargetKeys', '$queryRaw'],
    },
    {
      id: 'server/app/worker-service/services/review.service.ts::function::findModifiedSymbolsFromDiff::0',
      repositoryId: repo.id,
      filePath: 'server/app/worker-service/services/review.service.ts',
      symbolName: 'findModifiedSymbolsFromDiff',
      nodeType: 'function',
      startLine: 26,
      endLine: 55,
      content: 'async function findModifiedSymbolsFromDiff(repositoryId: string, diffText: string): Promise<string[]> { ... }',
      imports: ['../../../package/ast/diff', './blastRadius.service'],
      resolvedImports: ['server/package/ast/diff', 'server/app/worker-service/services/blastRadius.service'],
      calls: ['parseDiffHunks', 'findMany'],
    },
    {
      id: 'server/app/worker-service/services/review.service.ts::method::reviewPullRequest::0',
      repositoryId: repo.id,
      filePath: 'server/app/worker-service/services/review.service.ts',
      symbolName: 'reviewPullRequest',
      nodeType: 'method',
      startLine: 120,
      endLine: 195,
      content: 'public async reviewPullRequest(repositoryId: string, prNumber: number, diffText: string) { ... }',
      imports: ['./blastRadius.service', './rag.service'],
      resolvedImports: ['server/app/worker-service/services/blastRadius.service', 'server/app/worker-service/services/rag.service'],
      calls: ['findModifiedSymbolsFromDiff', 'calculateBlastRadius', 'retrieveContextForDiff', 'runReview'],
    },
    {
      id: 'server/app/worker-service/workers/review.worker.ts::function::processReviewJob::0',
      repositoryId: repo.id,
      filePath: 'server/app/worker-service/workers/review.worker.ts',
      symbolName: 'processReviewJob',
      nodeType: 'function',
      startLine: 6,
      endLine: 68,
      content: 'async function processReviewJob(data: ReviewJobData): Promise<void> { ... }',
      imports: ['../services/review.service'],
      resolvedImports: ['server/app/worker-service/services/review.service'],
      calls: ['reviewPullRequest', 'getOctokit'],
    },
    {
      id: 'server/test/core.test.js::test::parseDiffHunks::0',
      repositoryId: repo.id,
      filePath: 'server/test/core.test.js',
      symbolName: 'coreTests',
      nodeType: 'function',
      startLine: 55,
      endLine: 85,
      content: "test('parseDiffHunks extracts line spans for internal function edits', () => { ... })",
      imports: ['../dist/package/ast/diff'],
      resolvedImports: ['server/dist/package/ast/diff'],
      calls: ['parseDiffHunks', 'computeBlastRiskScore'],
    },
  ];

  await prisma.codeChunk.createMany({
    data: chunks,
    skipDuplicates: true,
  });

  const existingReview = await prisma.pRReview.findFirst({
    where: { repositoryId: repo.id, prNumber: 42 },
  });

  if (!existingReview) {
    await prisma.pRReview.create({
      data: {
        repositoryId: repo.id,
        prNumber: 42,
        status: 'completed',
        issues: {
          create: [
            {
              filePath: 'server/app/worker-service/services/blastRadius.service.ts',
              lineNumber: 76,
              description: 'Ensure hop_depth < 3 bound matches the PR comment Mermaid graph depth.',
              severity: 'low',
            },
          ],
        },
      },
    });
  }

  console.log(`[seed-demo] Seeded Public Demo repository ${repo.owner}/${repo.name} (${repo.id})`);
  await prisma.$disconnect();
}

seedDemo().catch((err) => {
  console.error('[seed-demo] Failed:', err);
  process.exit(1);
});
