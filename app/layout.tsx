/*
The root layout loads the Desk fonts and styles and shares one `NuqsAdapter` across the page.
*/

export { metadata, viewport, RootLayout as default };

import type { Metadata, Viewport } from "next";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import "@fontsource-variable/geist";
import "@fontsource-variable/inter";
import "@/app/globals.css";

const metadata: Metadata = { title: "Market Operations" };

const viewport: Viewport = {
  interactiveWidget: "resizes-content",
  themeColor: "#ffffff",
};

function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <NuqsAdapter>{children}</NuqsAdapter>
      </body>
    </html>
  );
}
