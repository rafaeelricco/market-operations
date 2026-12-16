/*
The root layout loads the Desk styles, mounts local performance reporting and shares one `NuqsAdapter`.
*/

export { metadata, viewport, RootLayout as default };

import type { Metadata, Viewport } from "next";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { WebVitals } from "@/components/web-vitals";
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
        <WebVitals />
        <NuqsAdapter>{children}</NuqsAdapter>
      </body>
    </html>
  );
}
