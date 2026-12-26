import type { Metadata, Viewport } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { Navbar } from "@/components/Navbar";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Twiggy Genie — Order Food Effortlessly",
  description: "Discover restaurants, customize your diet and allergies, chat with Genie, and track your orders live.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#fafafa] text-[#16181d] antialiased">
        <AppProvider>
          <Navbar />
          <div className="mx-auto max-w-[1280px] px-3 py-3 sm:px-5 sm:py-6">{children}</div>
        </AppProvider>
      </body>
    </html>
  );
}
