import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { labPartnerOrThrow, type LabApplication } from "@/lib/labPartner";

/** The signed-in person's own lab partner application, found by the service from the verified account. */
export const useMyLabApplication = () => {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["lab-partner-status", user?.id],
    enabled: !!user,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
    // While a request waits for the admin, check again every minute so the Lab Dashboard appears on approval.
    refetchInterval: (query) => (query.state.data?.application?.status === "pending" ? 60_000 : false),
    queryFn: async () => {
      const data = await labPartnerOrThrow({ action: "status" });
      return {
        application: (data?.application ?? null) as LabApplication | null,
        claimedLabIds: (data?.claimedLabIds ?? []) as string[],
      };
    },
  });
  return {
    application: user ? query.data?.application ?? null : null,
    claimedLabIds: query.data?.claimedLabIds ?? [],
    loading: !!user && query.isLoading,
    error: query.error as Error | null,
  };
};

/** True when the signed-in account runs an approved lab. */
export const useApprovedLab = () => useMyLabApplication().application?.status === "approved";
