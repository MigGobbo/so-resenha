import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Só Resenha",
  description: "Hub privado da galera",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
