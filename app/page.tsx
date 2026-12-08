import type { Metadata } from "next";

import HomeClient from "@/components/home/HomeClient";

export const metadata: Metadata = {
  title: "Find similar songs · T-Closest",
  description:
    "Pick a song and see its T nearest neighbours among 15,000 tracks, found with a k‑d tree over up to nine audio features.",
};

export default function Page() {
  return <HomeClient />;
}
