import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Phone, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { fdb, watchRows } from "@/lib/firestoreDb";
import { pktDate, rupees } from "@/lib/labPartner";

export interface LabOrder {
  id: string;
  unique_id: string;
  user_id: string;
  status: "pending" | "confirmed" | "completed" | "cancelled";
  is_availed?: boolean;
  tests?: { test_name?: string; price?: number; discounted_price?: number }[];
  original_total?: number;
  discounted_total?: number;
  discount_percentage?: number;
  validity_date?: string;
  patient_name?: string | null;
  patient_phone?: string | null;
  notes?: string | null;
  created_at: string;
}

const FILTERS = ["all", "pending", "confirmed", "completed", "cancelled"] as const;
const BADGE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-blue-100 text-blue-800",
  completed: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

const BookingsTab = ({ labId, orders, loading }: { labId: string; orders: LabOrder[]; loading: boolean }) => {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [busy, setBusy] = useState<string | null>(null);

  // New bookings and changes appear by themselves.
  useEffect(
    () => watchRows("orders", "lab_id", labId, () => queryClient.invalidateQueries({ queryKey: ["lab-orders", labId] })),
    [labId, queryClient],
  );

  const setStatus = async (order: LabOrder, status: "confirmed" | "completed" | "cancelled") => {
    setBusy(order.id);
    const stamp = status === "confirmed" ? { confirmed_at: new Date().toISOString() }
      : status === "completed" ? { completed_at: new Date().toISOString() } : {};
    const { error } = await fdb.from("orders").update({ status, ...stamp }).eq("id", order.id);
    setBusy(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(status === "confirmed" ? "Booking accepted" : status === "completed" ? "Booking marked completed" : "Booking declined");
    await queryClient.invalidateQueries({ queryKey: ["lab-orders", labId] });
  };

  const shown = filter === "all" ? orders : orders.filter((order) => order.status === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((name) => (
          <Button key={name} size="sm" variant={filter === name ? "default" : "outline"} onClick={() => setFilter(name)} className="capitalize">
            {name} ({name === "all" ? orders.length : orders.filter((order) => order.status === name).length})
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : shown.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-muted-foreground">No bookings here yet.</CardContent></Card>
      ) : (
        shown.map((order) => (
          <Card key={order.id}>
            <CardContent className="p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-foreground">{order.unique_id}</p>
                  <p className="text-sm text-foreground">{order.patient_name || "Patient"}</p>
                  {order.patient_phone && (
                    <a href={`tel:${order.patient_phone}`} className="text-sm text-primary inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" /> {order.patient_phone}
                    </a>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Booked {pktDate(order.created_at)}{order.validity_date ? ` · valid until ${pktDate(order.validity_date)}` : ""}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge className={`${BADGE[order.status] ?? ""} capitalize`}>{order.status}</Badge>
                  {order.is_availed && <Badge variant="outline" className="text-green-700 border-green-300">Discount availed</Badge>}
                </div>
              </div>

              <ul className="text-sm divide-y divide-border border border-border rounded-md">
                {(order.tests ?? []).map((test, index) => (
                  <li key={index} className="flex justify-between gap-3 px-3 py-1.5">
                    <span className="text-foreground">{test.test_name}</span>
                    <span className="text-muted-foreground whitespace-nowrap">
                      {test.discounted_price != null && test.discounted_price < (test.price ?? 0) && (
                        <span className="line-through mr-2">{rupees(test.price)}</span>
                      )}
                      {rupees(test.discounted_price ?? test.price)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm">
                  <span className="text-muted-foreground">Patient pays </span>
                  <span className="font-semibold text-foreground">{rupees(order.discounted_total)}</span>
                  {Number(order.original_total) > Number(order.discounted_total) && (
                    <span className="text-muted-foreground"> (was {rupees(order.original_total)})</span>
                  )}
                </p>
                <div className="flex gap-2">
                  {order.status === "pending" && (
                    <>
                      <Button size="sm" disabled={busy === order.id} onClick={() => setStatus(order, "confirmed")}>
                        <CheckCircle2 className="w-4 h-4 mr-1" /> Accept
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy === order.id} onClick={() => setStatus(order, "cancelled")}>
                        <XCircle className="w-4 h-4 mr-1" /> Decline
                      </Button>
                    </>
                  )}
                  {order.status === "confirmed" && (
                    <>
                      <Button size="sm" disabled={busy === order.id} onClick={() => setStatus(order, "completed")}>
                        <CheckCircle2 className="w-4 h-4 mr-1" /> Mark completed
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy === order.id} onClick={() => setStatus(order, "cancelled")}>
                        Cancel
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {order.notes && <p className="text-xs text-muted-foreground">{order.notes}</p>}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
};

export default BookingsTab;
