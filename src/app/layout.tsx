import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bilgi Küpü — Bilmece Oyunu",
  description: "Birlikte eğlenceli bilmeceler çözelim!",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
