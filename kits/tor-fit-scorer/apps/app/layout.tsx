import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "ToR Fit Scorer — Lamatic AgentKit",
  description:
    "Score a CV against a consultancy Terms of Reference with verified evidence, get a bid / no-bid verdict and a draft Expression of Interest.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
