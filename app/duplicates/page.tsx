import type { Metadata } from "next";

import DuplicateFinder from "@/components/duplicates/DuplicateFinder";

export const metadata: Metadata = {
  title: "Duplicates",
  description:
    "The T closest pairs among thousands of songs in K dimensions, found by divide and conquer and checked against brute force.",
};

export default function DuplicatesPage() {
  return <DuplicateFinder />;
}
