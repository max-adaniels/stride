import { OfflineBanner } from "@/components/offline/offline-banner";
import { SaveVisitedPages } from "@/components/offline/save-visited-pages";
import { PageOrigin } from "@/components/shell/page-origin";
import { PageTransition } from "@/components/shell/page-transition";
import { SkipLink } from "@/components/shell/skip-link";
import { Sidebar } from "@/components/shell/sidebar";
import { TabBar } from "@/components/shell/tab-bar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SkipLink />
      <OfflineBanner />
      <SaveVisitedPages />
      <PageOrigin />
      <Sidebar />
      <div className="sm:pl-[72px] lg:pl-60">
        <main
          id="main"
          className="mx-auto w-full max-w-[1120px] px-4 py-6 pb-24 sm:px-6 sm:pb-8 lg:py-8"
        >
          {/* Only the content area changes page; the sidebar and tab bar stay still. Each theme
              animates the "page" snapshot its own way (globals.css). */}
          <div className="relative">
            {/* Race day's finish tape: invisible, but captured so its red bar can sweep the page. */}
            <div aria-hidden className="finish-tape" />
            <PageTransition>
              <div data-page>{children}</div>
            </PageTransition>
          </div>
        </main>
      </div>
      <TabBar />
    </>
  );
}
