import { useState } from "react";
import { deleteObject, ref } from "firebase/storage";
import { auth, storage } from "@/lib/firebase";
import { uploadFile } from "@/lib/firebaseFiles";
import { toast } from "sonner";

interface UploadResult {
  path: string;
  fullPath: string;
}

export const usePrescriptionUpload = () => {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const uploadPrescription = async (file: File): Promise<UploadResult | null> => {
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const user = auth.currentUser ? { id: auth.currentUser.uid } : null;

      if (!user) {
        toast.error("Please sign in to upload prescriptions");
        return null;
      }

      // Generate unique filename
      const fileExt = file.name.split('.').pop();
      const timestamp = Date.now();
      const fileName = `${timestamp}-${Math.random().toString(36).substring(7)}.${fileExt}`;
      const filePath = `${user.id}/${fileName}`;

      // Upload to the person's own private folder in Firebase Storage
      let fullPath: string;
      try {
        fullPath = await uploadFile(`prescriptions/${filePath}`, file);
      } catch (uploadError) {
        console.error('Upload error:', uploadError);
        toast.error("Failed to upload prescription. Use a photo or PDF under 5 MB.");
        return null;
      }

      setUploadProgress(100);
      toast.success("Prescription uploaded successfully");

      return {
        path: filePath,
        fullPath,
      };
    } catch (error) {
      console.error('Unexpected upload error:', error);
      toast.error("An error occurred while uploading");
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  const deletePrescription = async (filePath: string): Promise<boolean> => {
    try {
      await deleteObject(ref(storage, `prescriptions/${filePath}`));

      toast.success("Prescription removed");
      return true;
    } catch (error) {
      console.error('Unexpected delete error:', error);
      toast.error("An error occurred while deleting");
      return false;
    }
  };

  return {
    uploadPrescription,
    deletePrescription,
    isUploading,
    uploadProgress,
  };
};
