import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sahne Bilet",
  description: "Etkinlik ve bilet platformu (eğitim projesi)",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>
        <header className="site">
          <Link href="/" className="brand">Sahne Bilet</Link>
          <Link href="/">Etkinlikler</Link>
          <Link href="/admin">Yönetim</Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
