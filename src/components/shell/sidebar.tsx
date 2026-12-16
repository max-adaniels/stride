"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, navItems } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { ThemeMenu } from "@/components/theme/theme-menu";
import { Wordmark } from "./wordmark";

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 hidden w-[72px] flex-col border-r border-border bg-surface sm:flex lg:w-60">
      <div className="flex h-16 items-center justify-center px-4 lg:justify-start lg:px-6">
        <Wordmark />
      </div>
      <nav aria-label="Primary" className="flex flex-col gap-1 px-2 py-2 lg:px-3">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              title={label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "nav-item press relative flex min-h-11 items-center justify-center gap-3 rounded-control px-3 text-base font-medium hover:bg-surface-2 lg:justify-start",
                active ? "text-primary" : "text-muted hover:text-ink",
              )}
            >
              {active && (
                <span
                  aria-hidden
                  data-nav-marker
                  style={{ viewTransitionName: "nav-marker" }}
                  className="absolute inset-y-2 -left-2 w-[3px] rounded-r bg-primary lg:-left-3"
                />
              )}
              <Icon aria-hidden size={24} strokeWidth={1.75} />
              <span className="sr-only lg:not-sr-only">{label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto px-2 pb-4 lg:px-3">
        <ThemeMenu />
      </div>
    </aside>
  );
}
