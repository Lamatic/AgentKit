import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "i18n Auditor",
  description:
    "Check a translated locale file before release: keys, placeholders, markup, plural forms and glossary in code; meaning, terminology and tone by an AI reviewer whose fixes are verified.",
  generator: "Lamatic AgentKit",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
