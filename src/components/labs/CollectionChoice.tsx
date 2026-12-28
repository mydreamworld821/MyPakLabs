import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, CalendarClock, CheckCircle2, Home, Loader2, LocateFixed, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useGeolocation } from "@/hooks/useGeolocation";
import { takenCollectionTimes } from "@/lib/bookingStore";
import {
  collectionCharge, collectionDates, collectionMapLink, collectionProblem, dayLabel, openTimes, slotLabel,
  type CollectionDetails, type CollectionSettings,
} from "@/lib/labCollection";
import { cn } from "@/lib/utils";

export type CollectionMode = "visit" | "home";

interface Props {
  lab: CollectionSettings & { id: string; name: string };
  discount: number;
  mode: CollectionMode;
  onModeChange: (mode: CollectionMode) => void;
  details: CollectionDetails;
  onDetailsChange: (details: CollectionDetails) => void;
}

/** Patient chooses to visit the lab or have the sample collected at home at a free time of the lab. */
const CollectionChoice = ({ lab, discount, mode, onModeChange, details, onDetailsChange }: Props) => {
  const [open, setOpen] = useState(false);
  const { getCurrentPosition, loading: locating } = useGeolocation();
  const offered = !!lab.home_collection_enabled;
  const charge = collectionCharge(lab);
  const dates = offered ? collectionDates(lab) : [];
  const times = details.collection_date ? openTimes(lab, details.collection_date) : [];
  const set = (patch: Partial<CollectionDetails>) => onDetailsChange({ ...details, ...patch });

  const { data: taken = [], isFetching: checking } = useQuery({
    queryKey: ["lab-collection-taken", lab.id, details.collection_date, times.join(",")],
    enabled: open && !!details.collection_date && times.length > 0,
    staleTime: 15_000,
    queryFn: () => takenCollectionTimes(lab.id, details.collection_date, times),
  });

  const problem = mode === "home" ? collectionProblem(lab, details) : null;
  const ready = mode === "home" && !problem;

  const locate = async () => {
    const found = await getCurrentPosition();
    if (!found) {
      toast.error("We could not read your location. Allow location access, or type the full address.");
      return;
    }
    set({ patient_lat: found.latitude, patient_lng: found.longitude });
    toast.success("Your location was added.");
  };

  const chooseHome = () => {
    onModeChange("home");
    setOpen(true);
  };

  const save = () => {
    const issue = collectionProblem(lab, details);
    if (issue) {
      toast.error(issue);
      return;
    }
    if (taken.includes(details.collection_time)) {
      toast.error("That time was just booked. Please choose another time.");
      return;
    }
    setOpen(false);
  };

  const mapLink = collectionMapLink({ patient_lat: details.patient_lat, patient_lng: details.patient_lng });

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-foreground">How will you give your sample?</p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onModeChange("visit")}
          aria-pressed={mode === "visit"}
          className={cn(
            "rounded-lg border p-2.5 text-left transition-colors",
            mode === "visit" ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:border-primary/50",
          )}
        >
          <Building2 className="w-4 h-4 text-primary mb-1" />
          <p className="text-xs font-semibold text-foreground">Visit the lab</p>
          <p className="text-[11px] text-muted-foreground">{discount > 0 ? `Full ${discount}% discount` : "Pay at the lab"}</p>
        </button>
        <button
          type="button"
          onClick={chooseHome}
          disabled={!offered}
          aria-pressed={mode === "home"}
          className={cn(
            "rounded-lg border p-2.5 text-left transition-colors disabled:opacity-60 disabled:cursor-not-allowed",
            mode === "home" ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:border-primary/50",
          )}
        >
          <Home className="w-4 h-4 text-primary mb-1" />
          <p className="text-xs font-semibold text-foreground">Home sample collection</p>
          <p className="text-[11px] text-muted-foreground">
            {!offered ? "Not offered by this lab" : charge > 0 ? `+ Rs. ${charge.toLocaleString()} charge` : "Free home collection"}
          </p>
        </button>
      </div>

      {mode === "home" && (
        <div className={cn("rounded-lg border p-2.5 text-xs space-y-1", ready ? "border-green-300 bg-green-50" : "border-amber-300 bg-amber-50")}>
          {ready ? (
            <>
              <p className="flex items-center gap-1 font-semibold text-green-800">
                <CheckCircle2 className="w-3.5 h-3.5" /> {dayLabel(details.collection_date)}
              </p>
              <p className="text-green-800">{slotLabel(details.collection_time, lab.home_collection_slot_minutes)}</p>
              <p className="text-green-900/80 line-clamp-2">{details.patient_name} · {details.patient_address}</p>
            </>
          ) : (
            <p className="text-amber-900">Add the patient's details, address, date and time for the collection.</p>
          )}
          <Button type="button" size="sm" variant="outline" className="w-full h-8 text-xs bg-background" onClick={() => setOpen(true)}>
            <CalendarClock className="w-3.5 h-3.5 mr-1" /> {ready ? "Change details" : "Enter collection details"}
          </Button>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[88dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Home sample collection</DialogTitle>
            <DialogDescription>
              {lab.name} will come to your address at the time you pick.
              {charge > 0 ? ` Home collection charge: Rs. ${charge.toLocaleString()}.` : " Home collection is free."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="hc-name">Patient name *</Label>
                <Input id="hc-name" value={details.patient_name} maxLength={120} onChange={(e) => set({ patient_name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hc-age">Age *</Label>
                <Input id="hc-age" type="number" inputMode="numeric" min={0} max={120} value={details.patient_age}
                  onChange={(e) => set({ patient_age: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hc-gender">Gender *</Label>
                <Select value={details.patient_gender} onValueChange={(value) => set({ patient_gender: value })}>
                  <SelectTrigger id="hc-gender"><SelectValue placeholder="Choose" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">Male</SelectItem>
                    <SelectItem value="female">Female</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="hc-phone">Phone number *</Label>
                <Input id="hc-phone" type="tel" value={details.patient_phone} maxLength={20} placeholder="03XX XXXXXXX"
                  onChange={(e) => set({ patient_phone: e.target.value })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="hc-address">Full home address *</Label>
                <Textarea id="hc-address" rows={2} value={details.patient_address} maxLength={400}
                  placeholder="House number, street, area, city" onChange={(e) => set({ patient_address: e.target.value })} />
              </div>
            </div>

            <div className="rounded-lg border border-border p-3 space-y-2">
              <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-primary" /> Location on Google Maps
              </p>
              <p className="text-xs text-muted-foreground">Share your position so the lab's team can reach your door without calling for directions.</p>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant={details.patient_lat != null ? "outline" : "default"} onClick={locate} disabled={locating}>
                  {locating ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <LocateFixed className="w-4 h-4 mr-1" />}
                  {details.patient_lat != null ? "Update my location" : "Use my current location"}
                </Button>
                {details.patient_lat != null && mapLink && (
                  <a href={mapLink} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline">
                    Location added · view on map
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Collection date *</Label>
              {dates.length === 0 ? (
                <p className="text-sm text-muted-foreground">This lab has no home collection times in the next two weeks.</p>
              ) : (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {dates.map((date) => (
                    <Button key={date} type="button" size="sm" className="shrink-0"
                      variant={details.collection_date === date ? "default" : "outline"}
                      onClick={() => set({ collection_date: date, collection_time: "" })}>
                      {dayLabel(date).replace(/ \d{4}$/, "")}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            {details.collection_date && (
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  Collection time * {checking && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />}
                </Label>
                {times.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No times are left on this date. Choose another date.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {times.map((time) => {
                      const booked = taken.includes(time);
                      return (
                        <Button key={time} type="button" size="sm" disabled={booked}
                          variant={details.collection_time === time ? "default" : "outline"}
                          className={cn("h-auto py-2 flex-col", booked && "line-through")}
                          onClick={() => set({ collection_time: time })}>
                          <span>{slotLabel(time, lab.home_collection_slot_minutes)}</span>
                          {booked && <span className="text-[10px] no-underline font-normal">Already booked</span>}
                        </Button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Close</Button>
            <Button type="button" onClick={save}>Save details</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CollectionChoice;
