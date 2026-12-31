import Link from "next/link";
import { Board } from "@/components/Board";
import { CONCEPTS } from "@/lib/concepts";
import { marksOf } from "@/lib/marks";
import { play } from "@/lib/position";
import { THEMES, type Theme } from "@/lib/types";

export default function Lessons() {
  const themes = Object.keys(THEMES) as Theme[];
  return (
    <>
      <h1>Lessons</h1>
      <p className="lead">The ideas behind most lost games at club level, a few pictures each.</p>
      {(["Common errors", "Tactics", "Strategy"] as const).map((area) => (
        <section key={area}><h2>{area}</h2>
          <ul className="examples">{themes.filter((t) => CONCEPTS[t].area === area).map((t) => {
            const c = CONCEPTS[t];
            const f = c.frames[1];
            return <li key={t}><Link href={`/lessons/${t}`}>
              <Board small story fen={play(c.fen, f.path)!.fen} view={c.view} {...marksOf(f)} label={f.caption} />
              <strong>{THEMES[t]}</strong></Link></li>;
          })}</ul>
        </section>
      ))}
    </>
  );
}
