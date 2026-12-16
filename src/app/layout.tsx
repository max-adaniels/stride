import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { RegisterServiceWorker } from "@/components/offline/register-service-worker";
import { ThemeColorMeta } from "@/components/theme/theme-color-meta";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

// Self-hosted variable fonts (OFL). Avoids a build-time fetch from Google Fonts,
// which fails in CI and offline builds.
const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});
const manrope = localFont({
  src: "./fonts/manrope-latin-wght-normal.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  display: "swap",
});
// Headings for Track (wide) and Race day (condensed): one variable file with weight and width axes.
const archivo = localFont({
  src: "./fonts/archivo-latin-wdth-normal.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  display: "swap",
  preload: false,
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});

export const metadata: Metadata = {
  title: { default: "Stride", template: "%s · Stride" },
  description: "A private running log with honest coaching feedback.",
  // Installed on an iPhone home screen: opens without Safari's bars, named Stride.
  appleWebApp: { capable: true, title: "Stride", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f4ef" },
    { media: "(prefers-color-scheme: dark)", color: "#101418" },
  ],
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // The middleware's per-page nonce; the theme script needs it under the security policy.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${manrope.variable} ${archivo.variable}`}
    >
      <body className="antialiased">
        <ThemeProvider
          attribute="data-theme"
          themes={["light", "dark", "track", "night", "race", "trail"]}
          defaultTheme="system"
          enableSystem
          nonce={nonce}
        >
          <ThemeColorMeta />
          {children}
        </ThemeProvider>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
