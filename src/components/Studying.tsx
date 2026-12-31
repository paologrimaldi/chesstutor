"use client";
import { useEffect, useState } from "react";

/** Shown while the tutor works. The knight slows down as time passes, so it never claims to be finished. */
export function Studying({ seconds, lines }: { seconds: number; lines: string[] }) {
  const [t, setT] = useState(0);
  useEffect(() => { const i = setInterval(() => setT((n) => n + 1), 1000); return () => clearInterval(i); }, []);
  const done = 1 - Math.exp((-1.8 * t) / seconds);
  return (
    <div className="studying" role="status">
      <div className="track" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/wN.webp" alt="" style={{ left: `${Math.min(7, Math.floor(done * 8.6)) * 12.5}%` }} />
      </div>
      <p><strong>{lines[Math.min(lines.length - 1, Math.floor((t / seconds) * lines.length))]}.</strong> <span className="note">{t < seconds * 1.3 ? "This usually takes under a minute." : "Taking a little longer than usual."}</span></p>
    </div>
  );
}
