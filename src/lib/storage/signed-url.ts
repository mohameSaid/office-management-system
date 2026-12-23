import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export async function getSignedUrl(bucket: string, path: string, expiresIn = 3600) {
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw new Error(`Failed to create signed URL: ${error.message}`);
  return data.signedUrl;
}

export async function uploadFile(bucket: string, path: string, file: File) {
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(bucket).upload(path, file, {
    upsert: false,
  });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return data.path;
}

export async function deleteFile(bucket: string, path: string) {
  const admin = createAdminClient();
  const { error } = await admin.storage.from(bucket).remove([path]);
  if (error) throw new Error(`Delete failed: ${error.message}`);
}
