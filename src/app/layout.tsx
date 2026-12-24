import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  description: "Your shelf, layered. A private, offline wardrobe for your fragrances, layers and daily wears.",
  manifest: "/manifest.webmanifest",
  icons: { icon: { url: "/icon-32.png", sizes: "32x32" }, apple: "/icon-180.png" },
  appleWebApp: { capable: true, title: "Layerly", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

// Read only presentation preferences before the first paint to avoid a dark flash.
const bootAppearance = `try {
  const data = document.documentElement.dataset;
  const theme = localStorage.getItem("layerly:theme");
  if (theme === "light" || theme === "system") data.theme = theme;
  if (localStorage.getItem("layerly:grayscale") === "false") data.grayscale = "false";
} catch {}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="dark" data-grayscale="true" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootAppearance }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
