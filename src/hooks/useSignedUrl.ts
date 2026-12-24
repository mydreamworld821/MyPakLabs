import { useState, useEffect } from "react";
import { fileUrl } from "@/lib/firebaseFiles";

interface UseSignedUrlOptions {
  /** Top-level folder in Firebase Storage (named after the former bucket). */
  bucket?: string;
  expiresIn?: number;
}

/** Link to a private stored file, available only to people the storage rules allow. */
export const useSignedUrl = (
  filePath: string | null,
  options: UseSignedUrlOptions = {}
) => {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { bucket = "prescriptions" } = options;

  useEffect(() => {
    if (!filePath) {
      setSignedUrl(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);
    fileUrl(`${bucket}/${filePath}`)
      .then((url) => { if (!cancelled) setSignedUrl(url); })
      .catch((err) => {
        console.error("Error fetching file link:", err);
        if (!cancelled) {
          setError("Failed to open the file");
          setSignedUrl(null);
        }
      })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [filePath, bucket]);

  return { signedUrl, isLoading, error };
};
