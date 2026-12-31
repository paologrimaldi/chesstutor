import { SPEEDS, type Speed } from "@/lib/types";

/** Checkboxes named "speeds". Bullet starts off: quick mistakes say little about what a player understands. */
export function SpeedPicker({ chosen = ["blitz", "rapid", "daily"] }: { chosen?: Speed[] }) {
  return (
    <fieldset className="speeds">
      <legend>Game speeds to learn from</legend>
      {(Object.keys(SPEEDS) as Speed[]).map((s) => (
        <label key={s}><input type="checkbox" name="speeds" value={s} defaultChecked={chosen.includes(s)} />{SPEEDS[s].label}</label>
      ))}
    </fieldset>
  );
}
