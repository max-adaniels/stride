"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, navItems } from "@/lib/nav";
import { cn } from "@/lib/utils";

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      {navItems.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "nav-item relative flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium",
              active ? "text-primary" : "text-muted",
            )}
          >
            {active && (
              <span
                aria-hidden
                data-nav-marker
                style={{ viewTransitionName: "tab-marker" }}
                className="absolute inset-x-3 top-0 h-[3px] rounded-b bg-primary"
              />
            )}
            <Icon aria-hidden size={24} strokeWidth={1.75} />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
