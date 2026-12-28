import { useSearchParams, Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { BellOff, BellRing, Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { myPakLabsIcon } from "@/lib/brand";
import { invokeFunction } from "@/lib/invokeFunction";

interface Preference { email: string; subscribed: boolean; campaign: string }

const call = async (action: "status" | "unsubscribe" | "subscribe", token: string | null): Promise<Preference> => {
  const { data, error } = await invokeFunction("marketing-link", { body: { action, ...(token ? { token } : {}) } });
  if (error) {
    let message = "Something went wrong. Please try again.";
    if (error instanceof FunctionsHttpError) {
      try { message = (await error.context.json())?.error ?? message; } catch { /* keep the default */ }
    }
    throw new Error(message);
  }
  return data as Preference;
};

/** Where the "Unsubscribe" link of a promotional email leads; signed-in people can also open it directly. */
const EmailPreferences = () => {
  const [params] = useSearchParams();
  const raw = params.get("t");
  const token = raw && /^[0-9a-f-]{36}$/i.test(raw) ? raw : null;
  const { user, isLoading: loading } = useAuth();
  const queryClient = useQueryClient();
  const key = ["email-preferences", token ?? user?.id ?? "none"];
  const canAsk = Boolean(token) || (!loading && Boolean(user));
  const status = useQuery({ queryKey: key, enabled: canAsk, retry: false, queryFn: () => call("status", token) });
  const change = useMutation({
    mutationFn: (action: "unsubscribe" | "subscribe") => call(action, token),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      toast.success(data.subscribed ? "You will receive MyPakLabs offers again." : "You have been unsubscribed.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Something went wrong."),
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-5 p-6 text-center">
          <Link to="/" className="inline-flex items-center gap-2"><img src={myPakLabsIcon} alt="MyPakLabs" className="h-10 w-10 rounded-lg" /><span className="text-lg font-bold">MyPakLabs</span></Link>
          <h1 className="text-xl font-bold">Email preferences</h1>
          {!canAsk ? (
            loading ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /> : (
              <>
                <p className="text-sm text-muted-foreground">Open the "Unsubscribe" link from a MyPakLabs email, or sign in to manage promotional emails for your account.</p>
                <Button asChild><Link to="/auth">Sign in</Link></Button>
              </>
            )
          ) : status.isLoading ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /> : status.isError || !status.data ? (
            <p className="text-sm text-destructive">{status.error instanceof Error ? status.error.message : "This link is no longer valid."}</p>
          ) : (
            <>
              <div className="flex flex-col items-center gap-2">
                {status.data.subscribed ? <BellRing className="h-10 w-10 text-primary" /> : <BellOff className="h-10 w-10 text-muted-foreground" />}
                <p className="text-sm">
                  <b>{status.data.email}</b> {status.data.subscribed ? "receives MyPakLabs offers and announcements." : "is unsubscribed from MyPakLabs offers and announcements."}
                </p>
              </div>
              <Button className="w-full" variant={status.data.subscribed ? "destructive" : "default"} disabled={change.isPending}
                onClick={() => change.mutate(status.data.subscribed ? "unsubscribe" : "subscribe")}>
                {change.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {status.data.subscribed ? "Unsubscribe from promotional emails" : "Subscribe again"}
              </Button>
              <p className="flex items-start gap-2 rounded-lg bg-muted p-3 text-left text-xs text-muted-foreground">
                <MailCheck className="mt-0.5 h-4 w-4 shrink-0" />
                Booking confirmations, account messages and other essential emails are always sent, whatever you choose here.
              </p>
            </>
          )}
          <p className="text-xs text-muted-foreground">MyPakLabs · support@mypaklabs.com</p>
        </CardContent>
      </Card>
    </main>
  );
};

export default EmailPreferences;
