import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { labPartnerOrThrow, type LabApplication } from "@/lib/labPartner";

/** The signed-in person's own lab partner application, found by the service from the verified account. */
export const useMyLabApplication = () => {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["lab-partner-status", user?.id],
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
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
