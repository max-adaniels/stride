import { OfflineBanner } from "@/components/offline/offline-banner";
import { SaveVisitedPages } from "@/components/offline/save-visited-pages";
import { SkipLink } from "@/components/shell/skip-link";
import { Sidebar } from "@/components/shell/sidebar";
import { TabBar } from "@/components/shell/tab-bar";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SkipLink />
      <OfflineBanner />
      <SaveVisitedPages />
      <Sidebar />
      <div className="sm:pl-[72px] lg:pl-60">
        <main
          id="main"
          className="mx-auto w-full max-w-[1120px] px-4 py-6 pb-24 sm:px-6 sm:pb-8 lg:py-8"
        >
          {children}
        </main>
      </div>
      <TabBar />
    </>
  );
}
