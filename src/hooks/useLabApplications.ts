import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { labPartnerOrThrow, type LabApplication } from "@/lib/labPartner";

export const LAB_APPLICATIONS_KEY = ["admin-lab-partners"];

/** Every lab partner request, for admins. Checked again every minute so new requests appear on their own. */
export const useLabApplications = () => {
  const { isAdmin } = useAuth();
  const query = useQuery({
    queryKey: LAB_APPLICATIONS_KEY,
    enabled: !!isAdmin,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => ((await labPartnerOrThrow({ action: "applications" }))?.applications ?? []) as LabApplication[],
  });
  const applications = query.data ?? [];
  return { ...query, applications, pending: applications.filter((application) => application.status === "pending") };
};
