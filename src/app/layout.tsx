import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import { PwaProvider } from "@/components/PwaRegistrar";
import "./globals.css";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RELAY — Work That Keeps Moving",
  description:
    "Coordinate AI agents, people, and business APIs inside one calm workflow. Completed work stays saved, every output is checked, and broken steps recover cleanly.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "RELAY",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={jetbrainsMono.variable}>
      <body className="bg-black text-white antialiased overflow-x-hidden selection:bg-white/20 selection:text-white">
        <PwaProvider>{children}</PwaProvider>
      </body>
    </html>
  );
}
