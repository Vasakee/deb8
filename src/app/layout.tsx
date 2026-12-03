import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SolanaProvider } from "@/components/SolanaProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "deb8 — Adversarial Multi-Agent Crypto Research Court on Solana",
  description:
    "Bull vs Bear vs Risk vs Judge AI agents debating Solana markets with every claim cited to live CoinGecko API data, Autonomous Scout mode, MCP server, and on-chain verdict accountability.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F8FAFC] font-sans text-slate-900">
        <SolanaProvider>{children}</SolanaProvider>
      </body>
    </html>
  );
}
