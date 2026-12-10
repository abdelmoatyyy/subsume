import type { Metadata } from "next";
import { MapTool } from "@/components/MapTool";
import { isDemo } from "@/lib/demo";

export const metadata: Metadata = { title: "Sort a catalog · Subsume" };
export const dynamic = "force-dynamic";

export default function MapPage() {
  return (
    <div className="wrap page">
      <h1>Sort a catalog</h1>
      <p className="intro">
        Paste the terms you need to place and the nodes of your taxonomy, or load each from a CSV (first column). Subsume
        checks every term against every node and files each term under the node that contains it. No code needed.
      </p>
      <MapTool demo={isDemo()} />
    </div>
  );
}
