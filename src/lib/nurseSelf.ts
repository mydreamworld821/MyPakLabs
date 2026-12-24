import { invokeFunction } from "@/lib/invokeFunction";

/** Calls the signed-in nurse's own backend service (profile, wallet, crediting accepted visits). */
export const nurseSelf = async (body: Record<string, unknown>): Promise<{ data: any; error: Error | null }> => {
  const { data, error } = await invokeFunction("nurse-self", { body });
  if (error) {
    const reason = await (error as { context?: Response }).context?.json?.().catch(() => null);
    return { data: null, error: new Error(reason?.error || "Could not reach the server. Please try again.") };
  }
  return { data, error: null };
};
