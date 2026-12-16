import type { Metadata } from "next";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = { title: "Market Operations" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <NuqsAdapter>{children}</NuqsAdapter>
      </body>
    </html>
  );
}
