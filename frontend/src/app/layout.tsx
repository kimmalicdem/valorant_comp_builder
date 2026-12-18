import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed, JetBrains_Mono } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: {
    default: "Gyd's VLR Comp Builder",
    template: "%s · Gyd's VLR Comp Builder",
  },
  description:
    "Draft a Valorant five-stack for any map and see how it scores on role balance, map fit, synergy and utility, with ranked meta tiers and pro team comps.",
};

export const viewport: Viewport = {
  themeColor: "#0a0b0d",
};

const REPO_URL = "https://github.com/kimmalicdem/valorant_comp_builder";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${barlow.variable} ${barlowCondensed.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only z-50 bg-accent px-3 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-6 text-[13px] leading-relaxed text-fg-3 sm:px-6 lg:flex-row lg:justify-between">
            <p>
              Gyd&apos;s VLR Comp Builder. Fan-made, not affiliated with Riot Games.{" "}
              <a href={REPO_URL} className="underline decoration-line-strong underline-offset-2 hover:text-fg">
                Source on GitHub
              </a>
            </p>
            <p>
              Agent and map art from{" "}
              <a href="https://valorant-api.com" className="underline decoration-line-strong underline-offset-2 hover:text-fg">
                valorant-api.com
              </a>
              . Ranked stats from MetaBot.GG. Pro records from vlr.gg. Icons: Solar by 480 Design (CC BY 4.0).
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
