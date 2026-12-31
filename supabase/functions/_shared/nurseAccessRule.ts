// The one rule for emergency nursing: an approved nurse the admin has left Live takes emergency
// requests. Nothing else (no separate activation, no opt-in) is required.
export type NurseAccessRow = { id: string; firebase_uid?: string | null; status?: string | null; is_active?: boolean | null };

export const takesEmergencies = (nurse: Pick<NurseAccessRow, "status" | "is_active"> | null | undefined): boolean =>
  !!nurse && nurse.status === "approved" && nurse.is_active !== false;

/** What must change in the saved access records so they match the nurses' current state. */
export function accessChanges(nurses: NurseAccessRow[], savedIds: string[]): { grant: NurseAccessRow[]; remove: string[] } {
  const saved = new Set(savedIds);
  const withAccount = nurses.filter((nurse) => !!nurse.firebase_uid);
  const allowed = new Set(withAccount.filter(takesEmergencies).map((nurse) => nurse.firebase_uid as string));
  return {
    grant: withAccount.filter((nurse) => takesEmergencies(nurse) && !saved.has(nurse.firebase_uid as string)),
    remove: savedIds.filter((id) => !allowed.has(id)),
  };
}
