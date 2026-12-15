import type { Metadata } from "next";
import "./globals.css";

// The flow makes two model calls plus a code step. 120s is plenty and stays well
// under the Vercel Hobby limit.
export const maxDuration = 120;

export const metadata: Metadata = {
  title: "InvoiceGuard | Check an invoice before you pay it",
  description:
    "Match a vendor invoice against the purchase order and goods receipt, catch GST mistakes, and get a ready email for the vendor.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
