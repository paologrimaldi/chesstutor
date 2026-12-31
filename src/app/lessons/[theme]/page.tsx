import Link from "next/link";
import { notFound } from "next/navigation";
import { Storyboard } from "@/components/Storyboard";
import { CONCEPTS } from "@/lib/concepts";
import { isTheme, THEMES } from "@/lib/types";

export default async function Lesson({ params }: { params: Promise<{ theme: string }> }) {
  const { theme } = await params;
  if (!isTheme(theme)) notFound();
  const c = CONCEPTS[theme];
  return (
    <>
      <p className="note"><Link href="/lessons">All lessons</Link></p>
      <div className="lesson">
        <Storyboard fen={c.fen} view={c.view} frames={c.frames} />
        <div><h1>{THEMES[theme]}</h1><p className="lead">{c.what}</p><p className="rule">{c.habit}</p></div>
      </div>
    </>
  );
}
