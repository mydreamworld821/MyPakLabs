import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { nurseSelf } from "@/lib/nurseSelf";

/** The signed-in person's own nurse record, or null. The service finds it by the verified account. */
export const useMyNurse = () => {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ["nurse-menu-profile", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await nurseSelf({ action: "get" });
      if (error) throw error;
      return data?.nurse ?? null;
    },
  });
  return { nurse: user ? (data ?? null) : null, loading: !!user && isLoading };
};

/** Provider ownership is checked by the service against the Firebase token, never by email. */
export const useApprovedNurse = () => useMyNurse().nurse?.status === "approved";
