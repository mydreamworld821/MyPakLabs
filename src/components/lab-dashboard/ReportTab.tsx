import { useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { isBillable, labReport, pktDate, rupees } from "@/lib/labPartner";
import type { LabOrder } from "./BookingsTab";

/** A date as YYYY-MM-DD in Pakistan time. */
const pktDay = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(date);

const ReportTab = ({ orders, labName, sharePercentage }: { orders: LabOrder[]; labName: string; sharePercentage: number }) => {
  const today = pktDay(new Date());
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);

  const inRange = useMemo(
    () => orders.filter((order) => {
      const day = pktDay(new Date(order.created_at));
      return (!from || day >= from) && (!to || day <= to);
    }),
    [orders, from, to],
  );
  const report = useMemo(() => labReport(inRange, sharePercentage), [inRange, sharePercentage]);
  const billable = inRange.filter(isBillable);

  const download = () => {
    const cell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const lines = [
      ["Booking ID", "Date", "Patient", "Status", "Discount availed", "Original total", "Patient paid", `MyPakLabs share (${sharePercentage}%)`, "Lab share"],
      ...billable.map((order) => {
        const paid = Number(order.discounted_total) || 0;
        const share = Math.round(paid * sharePercentage / 100);
        return [order.unique_id, pktDate(order.created_at), order.patient_name || "Patient", order.status,
          order.is_availed ? "Yes" : "No", Number(order.original_total) || 0, paid, share, paid - share];
      }),
      ["Total", "", "", "", "", report.originalTotal, report.collected, report.platformShare, report.labShare],
    ].map((line) => line.map(cell).join(","));
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `lab-report-${from}-to-${to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const stats = [
    { label: "Bookings", value: report.bookings },
    { label: "Patients", value: report.patients },
    { label: "Completed", value: report.completed },
    { label: "Discount availed", value: report.discountAvailed },
    { label: "Pending", value: report.pending },
    { label: "Accepted", value: report.confirmed },
    { label: "Cancelled", value: report.cancelled },
    { label: "Counted for share", value: report.billable },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div className="space-y-1.5">
          <Label htmlFor="report-from">From</Label>
          <Input id="report-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="report-to">To</Label>
          <Input id="report-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </div>
        <Button variant="outline" onClick={() => window.print()}><Printer className="w-4 h-4 mr-1" /> Print</Button>
        <Button variant="outline" onClick={download} disabled={billable.length === 0}><Download className="w-4 h-4 mr-1" /> Download</Button>
      </div>

      <div>
        <h3 className="font-semibold text-foreground">{labName} — report</h3>
        <p className="text-sm text-muted-foreground">{pktDate(from)} to {pktDate(to)} (Pakistan time)</p>
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">{stat.label}</p>
              <p className="text-2xl font-bold text-foreground">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle className="text-lg">Share distribution</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p className="text-xs text-muted-foreground">
            Worked out on bookings that are completed or whose discount the patient confirmed. Cancelled bookings are left out.
          </p>
          <div className="flex justify-between"><span className="text-muted-foreground">Price before discount</span><span>{rupees(report.originalTotal)}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Discount given to patients</span><span>- {rupees(report.discountGiven)}</span></div>
          <div className="flex justify-between font-medium"><span>Paid by patients</span><span>{rupees(report.collected)}</span></div>
          <div className="flex justify-between border-t border-border pt-2">
            <span className="text-muted-foreground">MyPakLabs share ({sharePercentage}%)</span><span>{rupees(report.platformShare)}</span>
          </div>
          <div className="flex justify-between font-semibold text-foreground">
            <span>{labName} share ({Math.max(100 - sharePercentage, 0)}%)</span><span>{rupees(report.labShare)}</span>
          </div>
        </CardContent>
      </Card>

      <div className="border border-border rounded-lg overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Booking</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Patient</TableHead>
              <TableHead>Discount availed</TableHead>
              <TableHead className="text-right">Paid</TableHead>
              <TableHead className="text-right">MyPakLabs</TableHead>
              <TableHead className="text-right">Lab</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {billable.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No completed or availed bookings in these dates.</TableCell></TableRow>
            ) : billable.map((order) => {
              const paid = Number(order.discounted_total) || 0;
              const share = Math.round(paid * sharePercentage / 100);
              return (
                <TableRow key={order.id}>
                  <TableCell className="font-medium">{order.unique_id}</TableCell>
                  <TableCell className="whitespace-nowrap">{pktDate(order.created_at)}</TableCell>
                  <TableCell>{order.patient_name || "Patient"}</TableCell>
                  <TableCell>{order.is_availed ? "Yes" : "No"}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">{rupees(paid)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">{rupees(share)}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">{rupees(paid - share)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default ReportTab;
