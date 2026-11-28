import type { Metadata, Viewport } from "next";
import { Anta, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const anta = Anta({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-anta",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RELAY — Fault-Tolerant Digital Workflow Execution",
  description:
    "Coordinate AI, people & APIs with resilient workflows. Turn plain-language objectives into verified execution that preserves completed work and recovers from failure.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${anta.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-black text-white antialiased font-sans selection:bg-orange-500/30 selection:text-amber-100 overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
