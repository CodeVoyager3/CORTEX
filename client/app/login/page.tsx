import { SignIn } from "@clerk/nextjs";
import { ArrowLeftDuotone, GitBranchDuotone } from "@/components/ui/rune-icons";
import Link from "next/link";
import Image from "next/image";

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-neutral-950 flex flex-col items-center justify-center px-4 relative overflow-hidden">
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
        <Image
          src="/logo.png"
          alt="CORTEX logo"
          width={40}
          height={40}
          className="w-10 h-10 rounded-lg object-contain mb-3"
        />
        <span className="text-white text-xl font-bold tracking-tight font-mono">CORTEX</span>
        <span className="text-neutral-400 text-xs mt-1">Sign in to your workspace</span>
      </div>

      {/* Clerk SignIn — unified Signal Orange & obsidian theme */}
      <div className="relative z-10">
        <SignIn
          routing="hash"
          forceRedirectUrl="/dashboard"
          appearance={{
            variables: {
              colorPrimary: "#f97316",
              colorBackground: "#171717",
              colorInputBackground: "#0a0a0a",
              colorInputText: "#ffffff",
              colorText: "#f5f5f5",
              colorTextSecondary: "#d4d4d4",
              colorNeutral: "#a3a3a3",
              borderRadius: "0.5rem",
              fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
            },
            elements: {
              rootBox: "w-full max-w-[400px]",
              cardBox: "bg-neutral-900! border! border-neutral-800! shadow-2xl! rounded-xl!",
              card: "bg-neutral-900! border-0! shadow-none!",
              headerTitle: "text-white! font-semibold text-lg",
              headerSubtitle: "text-neutral-300! text-sm",
              socialButtonsBlockButton:
                "bg-neutral-950! border! border-neutral-800! text-neutral-100! hover:bg-neutral-800! hover:text-white! transition-colors",
              socialButtonsBlockButtonText: "text-neutral-100! font-medium text-sm",
              badge: "bg-neutral-800! text-neutral-200! border! border-neutral-700!",
              dividerLine: "bg-neutral-800!",
              dividerText: "text-neutral-400! text-xs",
              formFieldLabel: "text-neutral-200! text-xs font-medium",
              formFieldInput:
                "bg-neutral-950! border! border-neutral-700! text-white! placeholder:text-neutral-500! focus:border-orange-500! focus:ring-1! focus:ring-orange-500/30! rounded-lg text-sm transition-colors",
              formButtonPrimary:
                "bg-orange-500! text-white! hover:bg-orange-600! font-semibold rounded-lg transition-colors shadow-none!",
              footer: "bg-neutral-900! border-t! border-neutral-800/80! text-neutral-400!",
              footerAction: "bg-neutral-900!",
              footerActionLink: "text-orange-400! hover:text-orange-300! font-medium",
              footerActionText: "text-neutral-400!",
              identityPreviewText: "text-neutral-200!",
              identityPreviewEditButton: "text-orange-400! hover:text-orange-300!",
              formFieldErrorText: "text-red-400! text-xs",
              alertText: "text-red-400! text-sm",
              alternativeMethodsBlockButton:
                "border! border-neutral-800! bg-neutral-950! text-neutral-200! hover:bg-neutral-800! rounded-lg transition-colors",
            },
          }}
        />
      </div>
    </div>
  );
}
