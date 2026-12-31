import Link from "next/link";
import { notFound } from "next/navigation";
import { chaptersFor } from "@/components/openingChapters";
import { OpeningLesson } from "@/components/OpeningLesson";
import { guideBySlug } from "@/lib/openingGuides";
import "../../openings.css";

export default async function GuidePage({ params }: { params: Promise<{ guide: string }> }) {
  const g = guideBySlug((await params).guide);
  if (!g) notFound();
  return (
    <>
      <p className="note"><Link href="/openings">Opening database</Link></p>
      <div className="head"><h1>{g.name}</h1><Link className="btn quiet" href={`/openings?moves=${encodeURIComponent(g.line.join(","))}`}>Explore the moves</Link></div>
      <h2>If you have White</h2>
      <OpeningLesson label="White's side" chapters={chaptersFor(g, "white")} />
      <section><h2>If you have Black</h2><OpeningLesson label="Black's side" chapters={chaptersFor(g, "black")} /></section>
    </>
  );
}
