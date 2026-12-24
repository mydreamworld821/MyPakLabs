import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "@/lib/firebase";

/** Uploads a file to Firebase Storage; `path` starts with the folder, e.g. prescriptions/<uid>/file.jpg. */
export const uploadFile = async (path: string, file: File) => {
  const target = ref(storage, path);
  await uploadBytes(target, file, { contentType: file.type || "application/octet-stream" });
  return target.fullPath;
};

/** Link for opening or downloading a stored file the signed-in person is allowed to see. */
export const fileUrl = (path: string) => getDownloadURL(ref(storage, path));

/**
 * Uploads a picture or file to one of the public folders (hero-images, lab-images, ...)
 * and returns the link to save with the record.
 */
export const uploadPublicFile = async (folder: string, path: string, file: Blob, contentType?: string) => {
  const target = ref(storage, `${folder}/${path}`);
  await uploadBytes(target, file, {
    contentType: contentType || file.type || "application/octet-stream",
    cacheControl: "public, max-age=3600",
  });
  return getDownloadURL(target);
};

/** Removes a stored file; `path` starts with the folder. */
export const removeFile = (path: string) => deleteObject(ref(storage, path));
