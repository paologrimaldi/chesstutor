import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1>There is nothing here</h1>
      <p className="lead">The page may have moved, or the game was deleted.</p>
      <p><Link className="btn" href="/">Go to your patterns</Link></p>
    </>
  );
}
