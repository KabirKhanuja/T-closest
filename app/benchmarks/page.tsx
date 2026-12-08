import type { Metadata } from "next";

import Analysis from "@/components/benchmarks/Analysis";
import Benchmarks from "@/components/benchmarks/Benchmarks";

export const metadata: Metadata = {
  title: "Benchmarks",
  description:
    "Live measurements of brute force, divide and conquer and the k‑d tree as n, K and T change, with the complexity analysis.",
};

export default function BenchmarksPage() {
  return (
    <>
      <Benchmarks />
      <Analysis />
    </>
  );
}
