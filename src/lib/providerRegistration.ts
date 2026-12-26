import { invokeFunction } from "@/lib/invokeFunction";
import { uploadFile, uploadPublicFile } from "@/lib/firebaseFiles";

export type ProviderKind = "doctor" | "nurse" | "pharmacy";
export interface HospitalLink { hospital_id: string; department: string | null; is_current: boolean }

const call = async (body: Record<string, unknown>): Promise<{ data: any; error: Error | null }> => {
  const { data, error } = await invokeFunction("provider-register", { body });
  if (error) {
    const reason = await (error as { context?: Response }).context?.json?.().catch(() => null);
    return { data: null, error: new Error(reason?.error || "Could not reach the server. Please try again.") };
  }
  return { data, error: null };
};

/** Sends an application for review. The backend sets the owner from the signed-in account. */
export const submitRegistration = (kind: ProviderKind, data: Record<string, unknown>, hospitals: HospitalLink[] = []) =>
  call(kind === "pharmacy" ? { action: kind, data } : { action: kind, data, hospitals });

/** Status of the signed-in account's own applications (null when it has none). */
export const registrationStatus = () => call({ action: "status" });

const fileName = (uid: string, field: string, file: File) => {
  const extension = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "bin";
  return `${uid}/${field}-${Date.now()}.${extension}`;
};

const explain = (error: unknown, file: File, allowPdf: boolean) => {
  const code = (error as { code?: string })?.code ?? "";
  if (code === "storage/unauthorized") {
    if (file.size >= 10 * 1024 * 1024) return "The file is too large. Please choose one under 10 MB.";
    return allowPdf ? "Please choose a picture or a PDF file." : "Please choose a picture file.";
  }
  return "The file could not be uploaded. Please try again.";
};

/** Uploads a public profile picture to the applicant's own folder and returns its link. */
export const uploadRegistrationPicture = async (folder: string, uid: string, field: string, file: File) => {
  try {
    return await uploadPublicFile(folder, fileName(uid, field, file), file);
  } catch (error) {
    throw new Error(explain(error, file, false));
  }
};

/** Uploads a private document to the applicant's own folder and returns the path staff open it with. */
export const uploadRegistrationDocument = async (folder: string, uid: string, field: string, file: File) => {
  const path = fileName(uid, field, file);
  try {
    await uploadFile(`${folder}/${path}`, file);
    return path;
  } catch (error) {
    throw new Error(explain(error, file, true));
  }
};
