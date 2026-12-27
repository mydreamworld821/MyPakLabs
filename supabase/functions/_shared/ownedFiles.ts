// Rules for files a person attaches to their own doctor, nurse or pharmacy record.
const BUCKET = "mypaklabs-4e035.firebasestorage.app";
const SAFE_UID = /^[A-Za-z0-9_-]{1,128}$/;

/** A private document path: it must sit in the applicant's own folder, e.g. "<uid>/cnic_url-1.pdf". */
export const ownsDocument = (uid: string, value: unknown): value is string =>
  typeof value === "string" && SAFE_UID.test(uid) && value.length <= 300 &&
  value.startsWith(`${uid}/`) && !value.includes("..") && !/[\s?#\\]/.test(value);

/** A public picture link: it must point at the applicant's own folder in the app's file storage. */
export const ownsPicture = (uid: string, folder: string, value: unknown): value is string =>
  typeof value === "string" && SAFE_UID.test(uid) && value.length <= 1000 &&
  value.startsWith(`https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(`${folder}/${uid}/`)}`);
