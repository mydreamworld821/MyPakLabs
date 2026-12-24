import { auth } from "@/lib/firebase";
import { supabase } from "@/integrations/supabase/client";

type InvokeOptions = Parameters<typeof supabase.functions.invoke>[1];

/**
 * Calls a backend function as the signed-in Firebase user.
 * The function verifies this token itself; without it the call is refused.
 */
export const invokeFunction = async (name: string, options: InvokeOptions = {}) => {
  const token = await auth.currentUser?.getIdToken().catch(() => undefined);
  return supabase.functions.invoke(name, {
    ...options,
    headers: { ...options?.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
};
