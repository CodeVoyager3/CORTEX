import { GitBranch } from "lucide-react";

export function FooterSection() {
  const linkGroups = [
    {
      title: "Product",
      links: [
        { label: "Architecture", href: "#features" },
        { label: "Capabilities", href: "#stats" },
        { label: "FAQ", href: "#faq" },
        { label: "Dashboard", href: "/dashboard" },
      ],
    },
    {
      title: "Source",
      links: [
        { label: "GitHub Repository", href: "https://github.com/CodeVoyager3/CORTEX", external: true },
        { label: "Sign In", href: "/login" },
      ],
    },
  ];

  return (
    <footer className="bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-300 w-full transition-colors">
      <div className="mx-auto max-w-7xl px-6 md:px-10 py-14">
        <div className="flex flex-col md:flex-row justify-between gap-10">
          <div className="space-y-3 max-w-sm">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-md bg-orange-500 flex items-center justify-center">
                <GitBranch className="w-4 h-4 text-white" />
              </div>
              <span className="text-neutral-950 dark:text-white text-base font-bold tracking-tight font-mono">
                CORTEX
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              AST-aware codebase intelligence, dependency graph traversal, and automated pull
              request blast-radius reviews.
            </p>
          </div>

          <div className="flex flex-wrap gap-14">
            {linkGroups.map((group) => (
              <div key={group.title} className="space-y-3">
                <h4 className="text-xs font-mono uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                  {group.title}
                </h4>
                <ul className="space-y-2.5">
                  {group.links.map((link) => (
                    <li key={link.label}>
                      <a
                        href={link.href}
                        target={link.external ? "_blank" : undefined}
                        rel={link.external ? "noopener noreferrer" : undefined}
                        className="text-sm text-neutral-600 dark:text-neutral-400 hover:text-orange-500 dark:hover:text-orange-400 transition-colors"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-neutral-200 dark:border-neutral-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500">
          <p>© {new Date().getFullYear()} CORTEX. Built for engineering teams.</p>
          <span className="font-mono text-neutral-400 dark:text-neutral-600">
            Tree-sitter · Prisma · Pinecone · BullMQ
          </span>
        </div>
      </div>
    </footer>
  );
}
