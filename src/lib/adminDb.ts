import { FIRESTORE_TABLES, firestoreTable } from "@/lib/firestoreDb";
import { invokeFunction } from "@/lib/invokeFunction";

/**
 * Data access for the admin and moderator panels. Same call shape as the Lovable Cloud client:
 * - profiles and bookings are read and written in Firebase (access rules decide what staff may do);
 * - everything else goes through the `admin-data` backend function, which checks the
 *   signed-in person's Firebase admin or moderator claim before touching Lovable Cloud.
 */
type Call = [string, unknown[]];
type Reply = { data: any; error: Error | null; count: number | null };

const send = async (body: Record<string, unknown>): Promise<Reply> => {
  const { data, error } = await invokeFunction("admin-data", { body });
  let reply = data as { data?: unknown; count?: number | null; error?: { message?: string } | null } | null;
  if (error) {
    // A refused request still carries the reason in its body.
    reply = await (error as { context?: Response }).context?.json?.().catch(() => null) ?? null;
    if (!reply?.error) return { data: null, count: null, error: new Error("Could not reach the server. Please try again.") };
  }
  if (reply?.error) {
    return { data: null, count: null, error: Object.assign(new Error(reply.error.message || "Request failed."), reply.error) };
  }
  return { data: reply?.data ?? null, count: reply?.count ?? null, error: null };
};

/** Records the query the screen builds and runs it on the server when awaited. */
export const remoteTable = (table: string, run: (body: Record<string, unknown>) => Promise<Reply> = send): any => {
  const calls: Call[] = [];
  const builder: any = new Proxy({}, {
    get(_target, name) {
      if (name === "then") {
        return (resolve: (value: Reply) => unknown, reject: (reason: unknown) => unknown) =>
          run({ table, calls }).then(resolve, reject);
      }
      if (typeof name !== "string") return undefined;
      return (...args: unknown[]) => { calls.push([name, args]); return builder; };
    },
  });
  return builder;
};

const directory = { from: (table: string) => remoteTable(table) };

export const adminDb = {
  from: (table: string): any =>
    (FIRESTORE_TABLES as readonly string[]).includes(table) ? firestoreTable(table, directory) : remoteTable(table),
  rpc: (name: string, args: Record<string, unknown> = {}): Promise<Reply> => send({ rpc: name, args }),
};
