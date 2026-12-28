import { useMemo, useState } from "react";
import { Building2, FlaskConical, Heart, Loader2, Search, Stethoscope, Store, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { ROLE_LABEL, ROLES, selectRecipients, type Audience, type AudienceData, type Person, type Role } from "@/lib/marketing";

const ICON: Record<Role, typeof Users> = { customer: Users, nurse: Heart, doctor: Stethoscope, pharmacy: Store, lab: FlaskConical };
const ABOUT: Record<Role, string> = {
  customer: "Registered users with no provider role.",
  nurse: "Registered nurse accounts only.",
  doctor: "Registered doctor accounts only.",
  pharmacy: "Registered pharmacy accounts only.",
  lab: "Approved laboratory partner accounts only.",
};
const WHY: Record<Person["why"], string> = {
  ok: "Eligible", no_email: "No email", invalid_email: "Invalid email", unsubscribed: "Unsubscribed", disabled: "Account disabled",
};
const PAGE = 10;

/** The people a campaign would reach with this audience. */
export const reach = (data: AudienceData | undefined, audience: Audience): Person[] =>
  data ? selectRecipients(data.people, { roles: audience.mode === "all" ? [...ROLES] : audience.roles, emails: audience.emails }) : [];

const Stat = ({ label, value }: { label: string; value: number | string }) => (
  <div className="rounded-lg border bg-background p-3">
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className="text-xl font-bold">{value}</p>
  </div>
);

interface Props {
  data?: AudienceData; loading: boolean; value: Audience; onChange?: (value: Audience) => void;
}

/** Audience cards. Without `onChange` it only shows the audience (Audience Management). */
const AudiencePicker = ({ data, loading, value, onChange }: Props) => {
  const [open, setOpen] = useState<Role | null>(null);
  const editable = Boolean(onChange);
  const roles = value.mode === "all" ? [...ROLES] : value.roles;
  const people = data?.people ?? [];
  const counts = data?.counts;
  const selected = reach(data, value);
  const eligibleIn = (list: Role[]) => selectRecipients(people, { roles: list }).map((person) => person.email);

  const toggleRole = (role: Role) => {
    if (!onChange) return;
    const next = value.roles.includes(role) ? value.roles.filter((item) => item !== role) : [...value.roles, role];
    // Hand-picked people of a category that is removed are dropped with it.
    const emails = value.emails ? value.emails.filter((email) => eligibleIn(next).includes(email)) : null;
    onChange({ mode: "roles", roles: next, emails });
  };

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-5">
      {data && !data.accountsLoaded && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          The list of sign-in accounts could not be read, so General Customers are missing. Doctors, nurses, pharmacies and lab partners are shown from their applications.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Total registered users" value={counts?.registered ?? 0} />
        <Stat label="Eligible email recipients" value={counts?.eligible ?? 0} />
        <Stat label="Excluded: unsubscribed" value={counts?.unsubscribed ?? 0} />
        <Stat label="Invalid email addresses" value={(counts?.invalid ?? 0) + (counts?.disabled ?? 0)} />
        <Stat label={editable ? "Estimated campaign recipients" : "Reachable people"} value={editable ? selected.length : counts?.eligible ?? 0} />
      </div>

      {editable && (
        <div className="grid gap-3 md:grid-cols-2">
          <button type="button" onClick={() => onChange?.({ mode: "all", roles: [...ROLES], emails: null })}
            className={cn("rounded-xl border-2 p-4 text-left transition-colors", value.mode === "all" ? "border-primary bg-primary/5" : "hover:border-primary/40")}>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Option A · General promotion</p>
            <p className="mt-1 text-lg font-bold">Send General Promotion to All Eligible Users</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Send promotional announcements and updates to all eligible registered MyPakLabs users, regardless of their account role.
            </p>
            <p className="mt-2 text-sm font-semibold">{counts?.eligible ?? 0} eligible recipients</p>
          </button>
          <button type="button" onClick={() => value.mode === "all" && onChange?.({ mode: "roles", roles: [], emails: null })}
            className={cn("rounded-xl border-2 p-4 text-left transition-colors", value.mode === "roles" ? "border-primary bg-primary/5" : "hover:border-primary/40")}>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">Option B · Role-based promotion</p>
            <p className="mt-1 text-lg font-bold">Choose Categories or Individual People</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Pick one or more categories below. Open a category to choose individual people. Nobody receives the same campaign twice.
            </p>
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {ROLES.map((role) => {
          const Icon = ICON[role];
          const on = roles.includes(role);
          const picked = value.emails ? selected.filter((person) => person.roles.includes(role)).length : null;
          return (
            <Card key={role} className={cn("transition-colors", editable && on && "border-primary bg-primary/5")}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-5 w-5" /></div>
                  {editable && (
                    <Checkbox checked={on} disabled={value.mode === "all"} onCheckedChange={() => toggleRole(role)} aria-label={`Select ${ROLE_LABEL[role]}`} />
                  )}
                </div>
                <div>
                  <p className="font-semibold">{ROLE_LABEL[role]}</p>
                  <p className="text-xs text-muted-foreground">{ABOUT[role]}</p>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Registered</span><span className="font-semibold">{counts?.byRole[role].total ?? 0}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Eligible emails</span><span className="font-semibold">{counts?.byRole[role].eligible ?? 0}</span>
                </div>
                {editable && on && picked !== null && <Badge variant="secondary">{picked} selected individually</Badge>}
                <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => setOpen(role)}>View Recipients</Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {open && (
        <RecipientDialog
          role={open} people={people.filter((person) => person.roles.includes(open))}
          editable={editable && value.mode === "roles"}
          picked={value.emails && roles.includes(open) ? new Set(value.emails) : null}
          onClose={() => setOpen(null)}
          onWholeCategory={() => {
            const next = roles.includes(open) ? roles : [...roles, open];
            const all = eligibleIn(next);
            const emails = value.emails ? [...new Set([...value.emails, ...eligibleIn([open])])] : null;
            onChange?.({ mode: "roles", roles: next, emails: emails && emails.length >= all.length ? null : emails });
            setOpen(null);
          }}
          onPick={(chosen) => {
            const next = roles.includes(open) ? roles : [...roles, open];
            const inRole = new Set(eligibleIn([open]));
            // Other chosen categories keep everyone (or their own hand-picked people).
            const others = (value.emails ?? eligibleIn(roles.filter((item) => item !== open))).filter((email) => !inRole.has(email) || chosen.includes(email));
            const emails = [...new Set([...others, ...chosen])];
            onChange?.({ mode: "roles", roles: next, emails: emails.length >= eligibleIn(next).length ? null : emails });
            setOpen(null);
          }}
        />
      )}
    </div>
  );
};

const RecipientDialog = ({ role, people, picked, editable, onClose, onPick, onWholeCategory }: {
  role: Role; people: Person[]; picked: Set<string> | null; editable: boolean;
  onClose: () => void; onPick: (emails: string[]) => void; onWholeCategory: () => void;
}) => {
  const eligible = useMemo(() => people.filter((person) => person.eligible), [people]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(eligible.filter((person) => !picked || picked.has(person.email)).map((person) => person.email)));
  const [search, setSearch] = useState("");
  const [city, setCity] = useState("all");
  const [status, setStatus] = useState("all");
  const [since, setSince] = useState("");
  const [page, setPage] = useState(0);
  const cities = useMemo(() => [...new Set(people.map((person) => person.city).filter(Boolean))].sort(), [people]);
  const statuses = useMemo(() => [...new Set(people.map((person) => person.status))].sort(), [people]);
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return people.filter((person) =>
      (!term || person.name.toLowerCase().includes(term) || person.email.includes(term))
      && (city === "all" || person.city === city)
      && (status === "all" || person.status === status)
      && (!since || (person.registered_at ?? "") >= since));
  }, [people, search, city, status, since]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages - 1);
  const rows = shown.slice(current * PAGE, current * PAGE + PAGE);
  const setMany = (on: boolean) => setChosen((before) => {
    const next = new Set(before);
    for (const person of shown) if (person.eligible) on ? next.add(person.email) : next.delete(person.email);
    return next;
  });
  const reset = () => setPage(0);

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{ROLE_LABEL[role]} — recipients</DialogTitle>
          <DialogDescription>
            {editable ? "Choose the whole category or tick only the people who should get this campaign." : "Everyone in this category and whether they can receive promotional emails."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <Stat label="Total users in category" value={people.length} />
          <Stat label="Selected users" value={editable ? chosen.size : eligible.length} />
          <Stat label="Eligible recipients" value={eligible.length} />
          <Stat label="Excluded recipients" value={people.length - eligible.length} />
        </div>
        <div className="grid gap-2 md:grid-cols-4">
          <div className="relative md:col-span-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Search name or email" aria-label="Search name or email" value={search} onChange={(event) => { setSearch(event.target.value); reset(); }} />
          </div>
          <Select value={city} onValueChange={(next) => { setCity(next); reset(); }}>
            <SelectTrigger aria-label="Filter by city"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All cities</SelectItem>{cities.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={status} onValueChange={(next) => { setStatus(next); reset(); }}>
            <SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All statuses</SelectItem>{statuses.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
          </Select>
          <Input type="date" aria-label="Registered on or after" title="Registered on or after" value={since} onChange={(event) => { setSince(event.target.value); reset(); }} />
        </div>
        {editable && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setMany(true)}>Select All</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setMany(false)}>Deselect All</Button>
            <span className="self-center text-xs text-muted-foreground">Applies to the {shown.length} people matching the filters.</span>
          </div>
        )}
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                {editable && <TableHead className="w-10">Select</TableHead>}
                <TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>City</TableHead><TableHead>Status</TableHead><TableHead>Emails</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">Nobody matches.</TableCell></TableRow>
              ) : rows.map((person) => (
                <TableRow key={person.key}>
                  {editable && (
                    <TableCell>
                      <Checkbox disabled={!person.eligible} checked={person.eligible && chosen.has(person.email)} aria-label={`Select ${person.name || person.email}`}
                        onCheckedChange={(on) => setChosen((before) => { const next = new Set(before); on ? next.add(person.email) : next.delete(person.email); return next; })} />
                    </TableCell>
                  )}
                  <TableCell className="font-medium">{person.name || "—"}</TableCell>
                  <TableCell className="text-sm">{person.email || "—"}</TableCell>
                  <TableCell className="text-sm">{person.city || "—"}</TableCell>
                  <TableCell><Badge variant="outline">{person.status}</Badge></TableCell>
                  <TableCell><Badge className={person.eligible ? "bg-green-100 text-green-700 hover:bg-green-100" : "bg-amber-100 text-amber-800 hover:bg-amber-100"}>{WHY[person.why]}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Page {current + 1} of {pages} · {shown.length} people</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
            <Button type="button" variant="outline" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
          {editable && (
            <>
              <Button type="button" variant="outline" disabled={!eligible.length} onClick={onWholeCategory}>Use entire category ({eligible.length})</Button>
              <Button type="button" disabled={!chosen.size} onClick={() => onPick([...chosen])}>Send only to selected ({chosen.size})</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default AudiencePicker;
