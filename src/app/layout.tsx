import type { Metadata, Viewport } from "next";
import { HISTORY_BOOT, INAPP_BOOT } from "@/lib/in-app-browser";
import { KidState } from "@/components/kid";
import { NavProvider } from "@/lib/nav";
import { PlayerProvider } from "@/components/Player";
import { RegisterSw } from "@/components/RegisterSw";
import { ShelfProvider } from "@/components/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "繪本書架",
  description: "英文繪本、朗讀、學習單和影片，放在同一個書架上。",
  applicationName: "繪本書架",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "繪本書架", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#8c4a32",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <head>
        <script dangerouslySetInnerHTML={{ __html: HISTORY_BOOT }} />
        <script dangerouslySetInnerHTML={{ __html: INAPP_BOOT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <NavProvider>
          <KidState>
            <ShelfProvider>
              <PlayerProvider>
                {children}
                <RegisterSw />
              </PlayerProvider>
            </ShelfProvider>
          </KidState>
        </NavProvider>
      </body>
    </html>
  );
}
