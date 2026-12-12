import { Pause, Play } from "lucide-react";
import { useQuietEffects, setQuietEffects, systemQuiet } from "./useQuietEffects";
export function EffectsSwitch({ label = false }: { label?: boolean }) {
  const off = useQuietEffects();
  const Icon = off ? Play : Pause;
  const system = off && systemQuiet();
  const name = system
    ? "Reduced motion enabled on your device"
    : off
      ? "Resume motion"
      : "Reduce motion";
  return (
    <button
      type="button"
      className="bw-effects"
      title={name}
      aria-label={name}
      disabled={system}
      onClick={() => {
        setQuietEffects(!off);
      }}
    >
      <Icon size={14} aria-hidden="true" />
      {label && <span>{off ? "Motion off" : "Motion on"}</span>}
    </button>
  );
}
