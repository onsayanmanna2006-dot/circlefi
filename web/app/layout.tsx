import type { Metadata, Viewport } from "next";
import { Inter, Instrument_Serif, Noto_Sans_Devanagari, Noto_Serif_Devanagari } from "next/font/google";
import { Ambient } from "@/components/depth";
import { Providers } from "@/components/providers";
import { SITE_URL } from "@/lib/config";
import { DemoBanner, Footer, Header } from "@/components/site-chrome";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
const instrument = Instrument_Serif({ subsets: ["latin", "latin-ext"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument", display: "swap" });

// Hindi copy: Inter and Instrument Serif have no Devanagari, so these cover it (loaded only when those glyphs are used).
const devaSans = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-deva-sans", display: "swap" });
const devaSerif = Noto_Serif_Devanagari({ subsets: ["devanagari"], weight: "400", variable: "--font-deva-serif", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "CircleFi: one savings habit, three cultures, one contract", template: "%s · CircleFi" },
  description:
    "A rotating savings circle on Stellar. Tanda, altın günü or chit fund: everyone pays each round, one member takes the pot, and locked collateral covers anyone who skips.",
};

export const viewport: Viewport = { themeColor: "#0c0b09" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${instrument.variable} ${devaSans.variable} ${devaSerif.variable}`}>
      <body>
        <Ambient />
        <Providers>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-gold focus:px-4 focus:py-2 focus:text-ink">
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
