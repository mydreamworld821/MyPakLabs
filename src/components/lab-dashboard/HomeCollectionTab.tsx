import { useState } from "react";
import { toast } from "sonner";
import { CalendarDays, Clock, Home, Loader2, MapPin, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { labPartner, rupees } from "@/lib/labPartner";
import {
  SLOT_LENGTHS, WEEK_DAYS, amountDue, collectionMapLink, collectionTimes, dayLabel, pktNow, slotLabel, slotMinutes,
} from "@/lib/labCollection";
import { cn } from "@/lib/utils";
import type { LabOrder } from "./BookingsTab";

interface Props {
  lab: Record<string, any>;
  orders: LabOrder[];
  onChanged: () => Promise<unknown>;
}

/** The lab switches home sample collection on or off, sets its charge and the days and times it goes out. */
const HomeCollectionTab = ({ lab, orders, onChanged }: Props) => {
  const [enabled, setEnabled] = useState(!!lab.home_collection_enabled);
  const [charge, setCharge] = useState(String(lab.home_collection_charge ?? 0));
  const [days, setDays] = useState<string[]>(Array.isArray(lab.home_collection_days) ? lab.home_collection_days : []);
  const [start, setStart] = useState<string>(lab.home_collection_start ?? "09:00");
  const [end, setEnd] = useState<string>(lab.home_collection_end ?? "17:00");
  const [length, setLength] = useState(String(slotMinutes(lab.home_collection_slot_minutes)));
  const [saving, setSaving] = useState(false);

  const slots = collectionTimes(start, end, Number(length));
  const toggleDay = (day: string) => setDays((current) => (current.includes(day) ? current.filter((item) => item !== day) : [...current, day]));

  const save = async () => {
    const amount = Number(charge || 0);
    if (!Number.isFinite(amount) || amount < 0) {
      toast.error("Enter the home collection charge, or 0 for free.");
      return;
    }
    if (enabled && days.length === 0) {
      toast.error("Choose at least one day for home sample collection.");
      return;
    }
    if (enabled && slots.length === 0) {
      toast.error("The last collection time must be after the first one, with room for at least one slot.");
      return;
    }
    setSaving(true);
    const { error } = await labPartner({
      action: "updateLab",
      patch: {
        home_collection_enabled: enabled,
        home_collection_charge: Math.round(amount),
        home_collection_days: WEEK_DAYS.filter((day) => days.includes(day)),
        home_collection_start: start,
        home_collection_end: end,
        home_collection_slot_minutes: Number(length),
      },
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(enabled ? "Home sample collection is on" : "Home sample collection is off");
    await onChanged();
  };

  // Booked collections from today on, grouped by date, so the team sees each day's round.
  const today = pktNow().date;
  const upcoming = orders
    .filter((order) => order.collection_type === "home" && order.collection_date && order.collection_date >= today
      && (order.status === "pending" || order.status === "confirmed"))
    .sort((a, b) => `${a.collection_date} ${a.collection_time}`.localeCompare(`${b.collection_date} ${b.collection_time}`));
  const byDate = upcoming.reduce<Record<string, LabOrder[]>>((groups, order) => {
    (groups[order.collection_date!] ??= []).push(order);
    return groups;
  }, {});

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2"><Home className="w-5 h-5 text-primary" /> Home sample collection</CardTitle>
          <CardDescription>
            When this is on, patients can ask your team to collect the sample at home at a time you offer. Each time can be booked by one patient only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
            <div>
              <Label htmlFor="hc-enabled" className="text-base">Offer home sample collection</Label>
              <p className="text-xs text-muted-foreground">{enabled ? "Patients can book a home collection." : "Patients can only visit the lab."}</p>
            </div>
            <Switch id="hc-enabled" checked={enabled} onCheckedChange={setEnabled} />
          </div>

          <div className={cn("space-y-5", !enabled && "opacity-60")}>
            <div className="space-y-1.5 max-w-xs">
              <Label htmlFor="hc-charge">Home collection charge (PKR)</Label>
              <Input id="hc-charge" type="number" min={0} max={100000} value={charge} onChange={(e) => setCharge(e.target.value)} />
              <p className="text-xs text-muted-foreground">Added to the patient's bill. Enter 0 to collect for free.</p>
            </div>

            <div className="space-y-2">
              <Label>Days you collect at home</Label>
              <div className="flex flex-wrap gap-2">
                {WEEK_DAYS.map((day) => (
                  <Button key={day} type="button" size="sm" variant={days.includes(day) ? "default" : "outline"}
                    aria-pressed={days.includes(day)} onClick={() => toggleDay(day)}>
                    {day.slice(0, 3)}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="hc-start">First collection time</Label>
                <Input id="hc-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hc-end">Last collection ends by</Label>
                <Input id="hc-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hc-length">Time for each collection</Label>
                <Select value={length} onValueChange={setLength}>
                  <SelectTrigger id="hc-length"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SLOT_LENGTHS.map((minutes) => <SelectItem key={minutes} value={String(minutes)}>{minutes} minutes</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Times patients will see ({slots.length} each day)</p>
              {slots.length === 0 ? (
                <p className="text-sm text-muted-foreground">No times yet. Set the first and last collection time.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {slots.map((time) => <Badge key={time} variant="secondary" className="font-normal">{slotLabel(time, Number(length))}</Badge>)}
                </div>
              )}
            </div>
          </div>

          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
            Save home collection settings
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2"><CalendarDays className="w-5 h-5 text-primary" /> Upcoming home collections</CardTitle>
          <CardDescription>Booked times by date. Accept, decline or download each booking in the Bookings tab.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">No home collections are booked yet.</p>
          ) : (
            Object.entries(byDate).map(([date, list]) => (
              <div key={date} className="space-y-2">
                <p className="text-sm font-semibold text-foreground">{dayLabel(date)} · {list.length} collection{list.length === 1 ? "" : "s"}</p>
                <ul className="divide-y divide-border rounded-md border border-border">
                  {list.map((order) => {
                    const map = collectionMapLink(order);
                    return (
                      <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium text-foreground flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-primary" /> {slotLabel(order.collection_time ?? "", order.collection_slot_minutes)}
                            <Badge className={cn("capitalize", order.status === "confirmed" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800")}>
                              {order.status === "pending" ? "Waiting for you" : order.status}
                            </Badge>
                          </p>
                          <p className="text-muted-foreground truncate">{order.patient_name} · {order.patient_address}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-foreground whitespace-nowrap">{rupees(amountDue(order))}</span>
                          {map && (
                            <Button asChild size="sm" variant="outline">
                              <a href={map} target="_blank" rel="noopener noreferrer"><MapPin className="w-4 h-4 mr-1" /> Map</a>
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default HomeCollectionTab;
