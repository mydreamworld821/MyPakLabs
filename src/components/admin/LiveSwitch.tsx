import { useState } from "react";
import { Switch } from "@/components/ui/switch";

interface LiveSwitchProps {
  live: boolean;
  name: string;
  /** Saves the new state; the switch stays disabled until it settles. */
  onChange: (live: boolean) => Promise<void> | void;
}

/** Admin control: Live shows the provider to the public, Offline hides it. */
const LiveSwitch = ({ live, name, onChange }: LiveSwitchProps) => {
  const [saving, setSaving] = useState(false);
  const change = async (next: boolean) => {
    setSaving(true);
    try { await onChange(next); } finally { setSaving(false); }
  };
  return (
    <div className="flex items-center gap-2">
      <Switch
        checked={live}
        disabled={saving}
        onCheckedChange={change}
        aria-label={`${name}: ${live ? "live, switch offline" : "offline, switch live"}`}
      />
      <span className={`text-xs font-medium ${live ? "text-green-600" : "text-muted-foreground"}`}>
        {live ? "Live" : "Offline"}
      </span>
    </div>
  );
};

export default LiveSwitch;
