/** A glass tube that shows the player's winning chances in the picture on the board. */
export function Chances({ value }: { value: number | null }) {
  const v = value === null ? null : Math.round(value);
  return (
    <div className="chances" style={{ "--v": v ?? 0 } as React.CSSProperties} data-low={v !== null && v < 40 ? "" : undefined} role="img"
      aria-label={v === null ? "Your chances here have not been measured" : `Your winning chances here: ${v} percent`}>
      <div className="tube"><span className="liquid" /></div>
      <strong>{v === null ? "?" : `${v}%`}</strong>
    </div>
  );
}
