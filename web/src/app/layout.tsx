import type { Metadata, Viewport } from "next";
import { Mukta, Shrikhand } from "next/font/google";
import "./globals.css";

const mukta = Mukta({
  weight: ["500", "600", "700", "800"],
  variable: "--font-mukta",
  subsets: ["latin"],
});

const shrikhand = Shrikhand({
  weight: "400",
  variable: "--font-shrikhand",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Shared links need the site's full address for their picture. Vercel gives its
  // own, so NEXT_PUBLIC_SITE_URL (such as https://example.com) is only for other hosts.
  metadataBase: process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL) : undefined,
  title: { default: "openIPL: every IPL ball since 2008", template: "%s | openIPL" },
  description:
    "Every IPL season since 2008, ball by ball: scorecards, players, teams, rivalries and a daily game.",
};

export const viewport: Viewport = {
  themeColor: "#2a0a3c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${mukta.variable} ${shrikhand.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
