import { SignIn } from "@clerk/nextjs";
import { ArrowLeftDuotone, GitBranchDuotone } from "@/components/ui/rune-icons";
import Link from "next/link";
import { CortexMark } from "@/components/brand/cortex-logo";

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center px-4 relative overflow-hidden">
      {/* Subtle architectural dot grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage: "radial-gradient(#52525b 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      {/* Back to landing */}
      <Link
        href="/"
        className="absolute top-6 left-6 z-10 flex items-center gap-2 text-neutral-400 hover:text-white transition-colors text-sm"
      >
        <ArrowLeftDuotone className="h-4 w-4" />
        Back
      </Link>

      {/* Logo */}
      <div className="relative z-10 mb-8 flex flex-col items-center">
        <CortexMark variant="mono" className="size-10 text-white mb-3" />
        <span className="text-white font-editorial text-4xl tracking-[-0.02em] leading-none">Cortex</span>
        <span className="text-neutral-400 text-xs mt-1.5">Sign in to your workspace</span>
      </div>

      {/* Clerk SignIn — unified Signal Orange & obsidian theme */}
      <div className="relative z-10">
        <SignIn
          routing="hash"
          forceRedirectUrl="/dashboard"
          appearance={{
            variables: {
              colorPrimary: "#ededed",
              colorPrimaryForeground: "#000000",
              colorBackground: "#0a0a0a",
              colorInput: "#000000",
              colorInputForeground: "#ededed",
              colorForeground: "#ededed",
              colorMutedForeground: "#a1a1aa",
              colorNeutral: "#71717a",
              borderRadius: "0.5rem",
              fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
            },
            elements: {
              rootBox: "w-full max-w-[400px]",
              cardBox: "bg-[#0a0a0a]! border! border-white/10! shadow-2xl! rounded-xl!",
              card: "bg-[#0a0a0a]! border-0! shadow-none!",
              headerTitle: "text-[#ededed]! font-editorial text-2xl font-normal",
              headerSubtitle: "text-neutral-400! text-sm",
              socialButtonsBlockButton:
                "bg-black! border! border-white/12! text-neutral-100! hover:bg-white/5! hover:text-white! transition-colors",
              socialButtonsBlockButtonText: "text-neutral-100! font-medium text-sm",
              badge: "bg-white/10! text-neutral-200! border! border-white/15!",
              dividerLine: "bg-white/10!",
              dividerText: "text-neutral-500! text-xs",
              formFieldLabel: "text-neutral-300! text-xs font-medium",
              formFieldInput:
                "bg-black! border! border-white/15! text-white! placeholder:text-neutral-500! focus:border-white/40! focus:ring-1! focus:ring-white/20! rounded-lg text-sm transition-colors",
              formButtonPrimary:
                "bg-[#ededed]! text-black! hover:bg-white! font-semibold rounded-full! transition-colors shadow-none!",
              footer: "bg-[#0a0a0a]! border-t! border-white/10! text-neutral-400!",
              footerAction: "bg-[#0a0a0a]!",
              footerActionLink: "text-white! hover:text-neutral-300! underline underline-offset-2 font-medium",
              footerActionText: "text-neutral-400!",
              identityPreviewText: "text-neutral-200!",
              identityPreviewEditButton: "text-white! hover:text-neutral-300!",
              formFieldErrorText: "text-red-400! text-xs",
              alertText: "text-red-400! text-sm",
              alternativeMethodsBlockButton:
                "border! border-white/12! bg-black! text-neutral-200! hover:bg-white/5! rounded-lg transition-colors",
            },
          }}
        />
      </div>
    </div>
  );
}
