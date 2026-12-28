import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { format } from "date-fns";
import { Loader2, Mail, RefreshCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import AdminLayout from "@/components/admin/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { invokeFunction } from "@/lib/invokeFunction";

interface EmailEvent {
  id: string;
  event_type: string;
  audience: string;
  recipients: string[];
  subject: string | null;
  status: "pending" | "sending" | "sent" | "failed";
  attempts: number;
  last_error: string | null;
  created_at: string;
  sent_at: string | null;
}

const TYPES: Record<string, string> = {
  user_registered: "New user",
  doctor_application: "Doctor application",
  nurse_application: "Nurse application",
  pharmacy_application: "Pharmacy application",
  lab_application: "Lab partner application",
  doctor_decision: "Doctor review answer",
  nurse_decision: "Nurse review answer",
  pharmacy_decision: "Pharmacy review answer",
  lab_decision: "Lab partner review answer",
  lab_order: "Lab booking",
};
const STATUS_STYLE: Record<EmailEvent["status"], string> = {
  sent: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-700",
  pending: "bg-amber-100 text-amber-700",
  sending: "bg-blue-100 text-blue-700",
};

const call = async (body: Record<string, unknown>) => {
  const { data, error } = await invokeFunction("registration-email", { body });
  if (error) {
    const details = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
    throw new Error(details);
  }
  return data;
};

const AdminEmailLog = () => {
  const [status, setStatus] = useState("all");
  const queryClient = useQueryClient();
  const log = useQuery({
    queryKey: ["admin-email-log", status],
    queryFn: async () => ((await call({ action: "log", status })).events ?? []) as EmailEvent[],
  });
  const retry = useMutation({
    mutationFn: (id?: string) => call({ action: "retry", ...(id ? { id } : {}) }),
    onSuccess: (result) => {
      toast.success(`Sent ${result.sent}, failed ${result.failed}`);
      void queryClient.invalidateQueries({ queryKey: ["admin-email-log"] });
    },
    onError: () => toast.error("Could not retry. Please try again."),
  });
  const events = log.data ?? [];

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><Mail className="h-6 w-6 text-primary" /> Email Log</h1>
            <p className="text-sm text-muted-foreground">Registration and application emails, with their delivery status.</p>
          </div>
          <div className="flex items-center gap-2">
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="sent">Sent</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="sending">Sending</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => log.refetch()} disabled={log.isFetching}>
              <RefreshCw className="h-4 w-4 mr-1" /> Refresh
            </Button>
            <Button size="sm" onClick={() => retry.mutate(undefined)} disabled={retry.isPending}>
              <RotateCcw className="h-4 w-4 mr-1" /> Retry all failed
            </Button>
          </div>
        </div>
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            {log.isLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
            ) : log.isError ? (
              <p className="py-12 text-center text-sm text-destructive">The email log could not be loaded.</p>
            ) : events.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No emails yet.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>To</TableHead>
                    <TableHead>Subject</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Tries</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.map((event) => (
                    <TableRow key={event.id}>
                      <TableCell className="whitespace-nowrap text-xs">{format(new Date(event.created_at), "dd MMM yyyy, h:mm a")}</TableCell>
                      <TableCell className="text-xs">
                        {TYPES[event.event_type] ?? event.event_type}
                        <div className="text-muted-foreground">{event.audience === "admin" ? "Admin copy" : "User copy"}</div>
                      </TableCell>
                      <TableCell className="text-xs break-all">{event.recipients.join(", ")}</TableCell>
                      <TableCell className="text-xs max-w-[240px]">
                        {event.subject ?? "—"}
                        {event.last_error && <div className="text-destructive break-words">{event.last_error}</div>}
                      </TableCell>
                      <TableCell><Badge className={STATUS_STYLE[event.status]}>{event.status}</Badge></TableCell>
                      <TableCell className="text-xs">{event.attempts}</TableCell>
                      <TableCell>
                        {event.status !== "sent" && (
                          <Button variant="outline" size="sm" onClick={() => retry.mutate(event.id)} disabled={retry.isPending}>
                            Retry
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
};

export default AdminEmailLog;
