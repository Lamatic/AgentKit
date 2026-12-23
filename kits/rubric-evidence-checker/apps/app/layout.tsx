import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";

// Fonts are bundled (SIL Open Font License, see app/fonts) so the app needs no font CDN.
const fira = localFont({
  src: [
    { path: "./fonts/FiraSans-Regular.woff", weight: "400", style: "normal" },
    { path: "./fonts/FiraSans-Medium.woff", weight: "500", style: "normal" },
    { path: "./fonts/FiraSans-SemiBold.woff", weight: "600", style: "normal" },
  ],
  variable: "--font-fira",
  display: "swap",
});

const crimson = localFont({
  src: [
    { path: "./fonts/CrimsonText-Regular.woff", weight: "400", style: "normal" },
    { path: "./fonts/CrimsonText-Italic.woff", weight: "400", style: "italic" },
    { path: "./fonts/CrimsonText-SemiBold.woff", weight: "600", style: "normal" },
  ],
  variable: "--font-crimson",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Rubric Evidence Checker",
  description:
    "Check your draft against the assignment rubric before you submit. Every 'covered' criterion comes with a quote from your draft that is verified in code.",
};

// Runs before the page paints, so a saved Light or Dark choice doesn't flash the other theme first.
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${fira.variable} ${crimson.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
