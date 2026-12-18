import type { Metadata } from "next";
import { Newsreader, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const description = "Ce que j'écoute en ce moment, et ce que j'ai écouté avant. Relevé tout seul depuis Spotify.";

export const metadata: Metadata = {
  metadataBase: new URL("https://pulsar.lainocs.fr"),
  title: "pulsar : ce que j'écoute en ce moment",
  description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName: "pulsar", locale: "fr_FR", title: "pulsar : ce que j'écoute en ce moment", description },
  twitter: { card: "summary_large_image", title: "pulsar : ce que j'écoute en ce moment", description },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${newsreader.variable} ${plexMono.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
