import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "@/lib/firebase";

/** Uploads a file to Firebase Storage; `path` starts with the folder, e.g. prescriptions/<uid>/file.jpg. */
export const uploadFile = async (path: string, file: File) => {
  const target = ref(storage, path);
  await uploadBytes(target, file, { contentType: file.type || "application/octet-stream" });
  return target.fullPath;
};

/** Link for opening or downloading a stored file the signed-in person is allowed to see. */
export const fileUrl = (path: string) => getDownloadURL(ref(storage, path));
