import type { Metadata } from "next";
import { Suspense } from "react";
import { NotesDialog } from "@/components/notes/CompanyNotes";
import UpdateBanner from '@/components/layout/UpdateBanner';
import "./globals.css";
import { AppProvider } from "@/lib/context";
import { VC_CONFIG } from "@/lib/vc-config";
import { brandCss } from "@/lib/brand-theme";

export const metadata: Metadata = {
  title: `${VC_CONFIG.firmName} — ${VC_CONFIG.productName}`,
  description: VC_CONFIG.tagline || `Pre-investment assessment pipeline management for ${VC_CONFIG.firmName}`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/* The firm's colours, from src/lib/vc-config.ts. */}
        <style id="vc-brand" dangerouslySetInnerHTML={{ __html: brandCss() }} />
      </head>
      <body>
        <AppProvider>
          {children}
          {/* A company's notes open as a dialog over any page (?notes=<id>). */}
          <Suspense fallback={null}>
            <NotesDialog />
          </Suspense>
          <UpdateBanner />
        </AppProvider>
      </body>
    </html>
  );
}
