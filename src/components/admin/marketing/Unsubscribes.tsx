import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { marketing, pktDateTime } from "@/lib/marketing";

interface Row { email: string; reason: string; status: "unsubscribed" | "subscribed"; updated_at: string; marketing_campaigns: { name: string } | null }
const REASON: Record<string, string> = { unsubscribed: "Unsubscribed by the person", bounced: "Email bounced", complained: "Marked as spam", admin: "Blocked by admin" };

const Unsubscribes = () => {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const list = useQuery({ queryKey: ["marketing", "unsubscribes"], queryFn: () => marketing<{ rows: Row[]; total: number }>({ action: "unsubscribes" }) });
  const change = useMutation({
    mutationFn: (input: { email: string; subscribed: boolean }) => marketing({ action: "setSubscription", ...input }),
    onSuccess: (_data, input) => {
      toast.success(input.subscribed ? "Subscribed again." : "Added to the unsubscribe list.");
      setEmail("");
      void queryClient.invalidateQueries({ queryKey: ["marketing"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "That did not work."),
  });
  const rows = list.data?.rows ?? [];
  const blocked = rows.filter((row) => row.status === "unsubscribed").length;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total Unsubscribed</p><p className="text-2xl font-bold">{blocked}</p></CardContent></Card>
        <Card className="md:col-span-2"><CardContent className="space-y-2 p-4">
          <p className="text-sm font-medium">Stop promotional emails to an address</p>
          <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (email.trim()) change.mutate({ email: email.trim(), subscribed: false }); }}>
            <Input type="email" placeholder="person@example.com" aria-label="Email address to unsubscribe" value={email} onChange={(event) => setEmail(event.target.value)} />
            <Button type="submit" disabled={change.isPending || !email.trim()}>Unsubscribe</Button>
          </form>
          <p className="text-xs text-muted-foreground">Booking confirmations and other essential emails are not affected by this list.</p>
        </CardContent></Card>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">Unsubscribe list</CardTitle></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {list.isLoading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
            : list.isError ? <p className="py-10 text-center text-sm text-destructive">The list could not be loaded.</p>
            : rows.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">Nobody has unsubscribed.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Email Address</TableHead><TableHead>Unsubscribe Date</TableHead><TableHead>Previous Campaign</TableHead><TableHead>Reason</TableHead><TableHead>Subscription Status</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.email}>
                    <TableCell className="font-medium">{row.email}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{pktDateTime(row.updated_at)}</TableCell>
                    <TableCell className="text-sm">{row.marketing_campaigns?.name ?? "—"}</TableCell>
                    <TableCell className="text-sm">{REASON[row.reason] ?? row.reason}</TableCell>
                    <TableCell><Badge className={row.status === "unsubscribed" ? "bg-red-100 text-red-700 hover:bg-red-100" : "bg-green-100 text-green-700 hover:bg-green-100"}>{row.status === "unsubscribed" ? "Unsubscribed" : "Subscribed"}</Badge></TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" disabled={change.isPending} onClick={() => change.mutate({ email: row.email, subscribed: row.status === "unsubscribed" })}>
                        {row.status === "unsubscribed" ? "Subscribe again" : "Unsubscribe"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Unsubscribes;
