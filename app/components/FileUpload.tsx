"use client";

import {
  ImageKitAbortError,
  ImageKitInvalidRequestError,
  ImageKitServerError,
  ImageKitUploadNetworkError,
  upload,
} from "@imagekit/next";
import { useRef, useState } from "react";

interface FileUploadProps {
  onSuccess: (res: any) => void;
  onProgress?: (progress: number) => void;
  fileType?: "image" | "video";
}

const FileUpload = ({ onSuccess, onProgress, fileType }: FileUploadProps) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // store abortController so we can cancel later
  const abortControllerRef = useRef<AbortController | null>(null);

  // ✅ fixed validation
  const validationFile = (file: File) => {
    if (fileType === "video" && !file.type.startsWith("video/")) {
      setError("Please upload a valid video file");
      return false;
    }
    if (file.size > 100 * 1024 * 1024) {
      setError("File size must be less than 100MB");
      return false;
    }
    return true;
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (!file || !validationFile(file)) return;

    setUploading(true);
    setError(null);

    try {
      const authRes = await fetch("/api/auth/imagekit-auth");
      const auth = await authRes.json();

      // create AbortController for this upload
      abortControllerRef.current = new AbortController();

      const res = await upload({
        file,
        fileName: file.name,
        publicKey: process.env.NEXT_PUBLIC_PUBLIC_KEY!,
        signature: auth.signature,
        expire: auth.expire,
        token: auth.token,
        onProgress: (event) => {
          if (event.lengthComputable && onProgress) {
            const percent = (event.loaded / event.total) * 100;
            onProgress(Math.round(percent));
          }
        },
        abortSignal: abortControllerRef.current.signal, // ✅ now defined
      });

      onSuccess(res);
    } catch (err) {
      if (err instanceof ImageKitAbortError) {
        setError("Upload aborted");
      } else if (err instanceof ImageKitInvalidRequestError) {
        setError("Invalid request to ImageKit");
      } else if (err instanceof ImageKitServerError) {
        setError("Server error while uploading");
      } else if (err instanceof ImageKitUploadNetworkError) {
        setError("Network error while uploading");
      } else {
        setError("Unknown error occurred");
      }
      console.error("Upload failed", err);
    } finally {
      setUploading(false);
    }
  };

  // ✅ cancel upload handler
  const cancelUpload = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  return (
    <>
      <input
        type="file"
        accept={fileType === "video" ? "video/*" : "image/*"}
        onChange={handleFileChange}
      />
      {uploading && <span>Uploading...</span>}
      {error && <div style={{ color: "red" }}>{error}</div>}
      {uploading && (
        <button onClick={cancelUpload} style={{ marginLeft: "10px" }}>
          Cancel Upload
        </button>
      )}
    </>
  );
};

export default FileUpload;
