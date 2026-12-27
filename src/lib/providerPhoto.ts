import { invokeFunction } from "@/lib/invokeFunction";
import { uploadRegistrationPicture } from "@/lib/providerRegistration";

type Kind = "doctor" | "nurse";
const folders: Record<Kind, string> = { doctor: "doctor-photos", nurse: "nurse-photos" };

const call = async (body: Record<string, unknown>): Promise<string | null> => {
  const { data, error } = await invokeFunction("provider-photo", { body });
  if (error) {
    const reason = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(reason?.error || "The picture could not be saved. Please try again.");
  }
  return data?.photo_url ?? null;
};

/** Uploads a new public picture for the signed-in doctor or nurse and saves it on their record. */
export const changeProviderPhoto = async (kind: Kind, uid: string, file: File) => {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a picture file.");
  const url = await uploadRegistrationPicture(folders[kind], uid, "photo", file);
  return call({ action: "set", kind, photo_url: url });
};

/** A record without a picture starts with the one from My Profile; returns the picture now in use. */
export const defaultProviderPhoto = (kind: Kind) => call({ action: "default", kind }).catch(() => null);
