import type { Metadata } from "next";

import Footer from "@/components/Footer";
import Nav from "@/components/Nav";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "T-Closest", template: "%s · T-Closest" },
  description:
    "T-Closest: K-Dimensional Proximity Analysis. The closest pair of points algorithm, extended to K dimensions and the T closest pairs, applied to finding similar and duplicate songs.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <Nav />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
