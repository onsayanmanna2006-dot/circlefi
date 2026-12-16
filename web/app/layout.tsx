import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Literata } from "next/font/google";
import { Providers } from "@/components/providers";
import { SITE_URL } from "@/lib/config";
import { DemoBanner, Footer, Header } from "@/components/site-chrome";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-inter", display: "swap" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: "500", variable: "--font-plex-mono", display: "swap" });


export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "CircleFi: one savings habit, three cultures, one contract", template: "%s · CircleFi" },
  description:
    "A rotating savings circle on Stellar. Tanda, altın günü or chit fund: everyone pays each round, one member takes the pot, and locked collateral covers anyone who skips.",
};

export const viewport: Viewport = { themeColor: "#1c1d20" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${inter.variable} ${plexMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("circlefi.theme");if(t==="light")document.documentElement.dataset.theme="light"}catch(e){}` }} />
      </head>
      <body>
        <Providers>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-paper focus:px-4 focus:py-2 focus:text-ink">
            Skip to content
          </a>
          <Header />
          <DemoBanner />
          <main id="main">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
