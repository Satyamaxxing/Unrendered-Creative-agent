import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GoStudio Creative Agent",
  description: "Phase 1 foundation placeholder — UI not yet implemented.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
