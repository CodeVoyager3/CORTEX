import { SignIn } from "@clerk/nextjs";
import { ArrowLeftDuotone } from "@/components/ui/rune-icons";
import Link from "next/link";
import { CortexMark } from "@/components/brand/cortex-logo";

const GUARANTEES = [
  {
    code: "01",
    title: "Per-tsconfig ts-morph edges",
    body: "Resolves @/ aliases and same-name exports to real repository declarations across 3 hops.",
  },
  {
    code: "02",
    title: "Base-branch .cortexrc.json guard",
    body: "Import rules load strictly from the PR base commit SHA so diffs cannot weaken policy.",
  },
  {
    code: "03",
    title: "Fail-closed GitHub App permissions",
    body: "Repository reads, reviews, and deletes verify ownership or linked GitHub account access.",
  },
];

export default function LoginPage() {
  return (
    <div className="min-h-[100svh] grid grid-cols-1 lg:grid-cols-2 bg-[#F1EEE7] text-[#232323]">
      {/* Left 50%: Warm Archival Paper Sign-In Stage */}
      <div className="relative flex flex-col justify-between px-6 sm:px-12 lg:px-16 py-8 sm:py-10">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="ca-focus inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B5A56] hover:text-[#232323] transition-colors"
          >
            <ArrowLeftDuotone className="h-3.5 w-3.5" />
            BACK
          </Link>

          <Link
            href="/"
            className="ca-focus inline-flex items-center gap-2 text-[#232323]"
          >
            <CortexMark variant="mono" className="size-4 text-[#232323]" strokeWidth={3.5} />
            <span className="font-mono text-[12px] font-medium uppercase tracking-[0.08em]">
              CORTEX
            </span>
          </Link>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center py-10">
          <div className="w-full max-w-[400px] mb-6 space-y-1.5 text-center">
            <h1 className="font-sans text-[28px] font-medium tracking-[-0.03em] leading-tight text-[#232323]">
              Sign in to your workspace
            </h1>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B5A56]">
              PR IMPACT GUARD · WORKSPACE ACCESS
            </p>
          </div>

          <SignIn
            routing="hash"
            forceRedirectUrl="/dashboard"
            appearance={{
              variables: {
                colorPrimary: "#191919",
                colorPrimaryForeground: "#F1EEE7",
                colorBackground: "#F7F5F0",
                colorInput: "#F1EEE7",
                colorInputForeground: "#232323",
                colorForeground: "#232323",
                colorMutedForeground: "#5B5A56",
                colorNeutral: "#232323",
                borderRadius: "4px",
                fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
              },
              elements: {
                rootBox: "w-full max-w-[400px]",
                cardBox:
                  "bg-[#F7F5F0]! border! border-[#232323]/18! shadow-[0_18px_48px_-28px_rgba(35,35,35,0.28)]! rounded-[6px]!",
                card: "bg-[#F7F5F0]! border-0! shadow-none!",
                headerTitle:
                  "text-[#232323]! font-sans text-xl font-medium tracking-[-0.02em]",
                headerSubtitle: "text-[#5B5A56]! text-sm",
                socialButtonsBlockButton:
                  "bg-[#F1EEE7]! border! border-[#232323]/18! text-[#232323]! hover:bg-[#E6E2D8]! transition-colors rounded-[4px]!",
                socialButtonsBlockButtonText: "text-[#232323]! font-medium text-sm",
                badge:
                  "bg-[#E6E2D8]! text-[#232323]! border! border-[#232323]/18! font-mono text-[10px]",
                dividerLine: "bg-[#232323]/15!",
                dividerText: "text-[#5B5A56]! font-mono text-[10px] uppercase",
                formFieldLabel:
                  "text-[#232323]! font-mono text-[11px] uppercase tracking-[0.04em]",
                formFieldInput:
                  "bg-[#F1EEE7]! border! border-[#232323]/20! text-[#232323]! placeholder:text-[#7A766E]! focus:border-[#191919]! focus:ring-1! focus:ring-[#191919]/25! rounded-[4px]! text-sm transition-colors",
                formButtonPrimary:
                  "bg-[#191919]! text-[#F1EEE7]! hover:bg-[#2B2B2B]! font-mono uppercase tracking-[0.06em] text-[12px]! rounded-[4px]! transition-colors shadow-none!",
                footer: "bg-[#F7F5F0]! border-t! border-[#232323]/12! text-[#5B5A56]!",
                footerAction: "bg-[#F7F5F0]!",
                footerActionLink:
                  "text-[#232323]! hover:text-[#D94826]! underline underline-offset-2 font-medium",
                footerActionText: "text-[#5B5A56]!",
                identityPreviewText: "text-[#232323]!",
                identityPreviewEditButton: "text-[#232323]! hover:text-[#D94826]!",
                formFieldErrorText: "text-[#B82914]! text-xs",
                alertText: "text-[#B82914]! text-sm",
                alternativeMethodsBlockButton:
                  "border! border-[#232323]/18! bg-[#F1EEE7]! text-[#232323]! hover:bg-[#E6E2D8]! rounded-[4px]! transition-colors",
              },
            }}
          />
        </div>

        <div className="flex items-center justify-between font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#5B5A56]">
          <span>© 2026 CORTEX</span>
          <span>FAIL-CLOSED AUTH</span>
        </div>
      </div>

      {/* Right 50%: Dark Architectural Monolith Panel */}
      <div className="hidden lg:flex relative flex-col justify-between bg-[#191919] text-[#F1EEE7] p-12 xl:p-16 overflow-hidden">
        {/* Concentric architectural SVG arcs */}
        <svg
          viewBox="-420 -420 840 840"
          aria-hidden="true"
          className="pointer-events-none select-none absolute -right-40 -bottom-40 w-[760px] h-[760px] opacity-20"
        >
          {[140, 220, 300, 380].map((r) => (
            <circle
              key={r}
              cx="0"
              cy="0"
              r={r}
              fill="none"
              stroke="#F1EEE7"
              strokeWidth="1"
              strokeDasharray="4 8"
            />
          ))}
        </svg>

        <div className="relative z-10 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.1em] text-[#DEDEDE]">
          <span>PR IMPACT GUARD</span>
          <span className="inline-flex items-center gap-2">
            <span className="relative size-1.5 inline-flex items-center justify-center">
              <span className="ca-status-ping absolute inset-0 rounded-full bg-[#FF9100]" />
              <span className="relative size-1.5 rounded-full bg-[#FF9100]" />
            </span>
            ENGINE ACTIVE
          </span>
        </div>

        <div className="relative z-10 max-w-[460px] space-y-10">
          <div className="space-y-4">
            <h2 className="font-sans text-[clamp(2rem,3vw,2.75rem)] font-medium leading-[1.06] tracking-[-0.03em] text-white">
              Know what a pull request can break before you merge.
            </h2>
            <p className="text-[15.5px] leading-[1.55] text-[#B5B3AC]">
              Deterministic blast-radius tracking for TypeScript, JavaScript, Python, and
              C++ teams—backed by PostgreSQL 16 and pg-boss.
            </p>
          </div>

          <div className="border-t border-white/[0.12] divide-y divide-white/[0.12]">
            {GUARANTEES.map((g) => (
              <div key={g.code} className="py-4 flex items-start gap-4">
                <span className="font-mono text-[11px] text-[#FF9100] pt-0.5 tabular-nums shrink-0">
                  {g.code}
                </span>
                <div className="space-y-1">
                  <p className="font-mono text-[12px] uppercase tracking-[0.04em] text-white">
                    {g.title}
                  </p>
                  <p className="text-[13.5px] leading-[1.5] text-[#9E9C95]">{g.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#8E8C84]">
          EXPRESS 5 · PRISMA · POSTGRESQL 16 · PG-BOSS
        </div>
      </div>
    </div>
  );
}
