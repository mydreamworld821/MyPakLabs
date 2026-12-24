import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { nurseSelf } from "@/lib/nurseSelf";

/** Provider ownership is checked by the service against the Firebase token, never by email. */
export const useApprovedNurse = () => {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["nurse-menu-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await nurseSelf({ action: "get" });
      if (error) throw error;
      return data?.nurse ?? null;
    },
  });
  return !!user && data?.status === "approved";
};