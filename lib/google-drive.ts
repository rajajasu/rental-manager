import "server-only";
import { readFile } from "node:fs/promises";
import { google } from "googleapis";

export type DriveUpload = {
  fileId: string;
  webViewLink: string | null;
};

export function googleDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_DRIVE_FOLDER_ID &&
      process.env.GOOGLE_SERVICE_ACCOUNT_JSON
  );
}

export async function uploadToGoogleDrive(
  file: File,
  folderId: string
): Promise<DriveUpload | null> {
  const credentialPath = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!credentialPath || !folderId) return null;

  const credentials = JSON.parse(await readFile(credentialPath, "utf8")) as {
    client_email: string;
    private_key: string;
  };
  const auth = new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ["https://www.googleapis.com/auth/drive.file"],
  });
  await auth.authorize();

  const drive = google.drive({ version: "v3", auth });
  const response = await drive.files.create({
    supportsAllDrives: true,
    requestBody: {
      name: file.name,
      parents: [folderId],
    },
    media: {
      mimeType: file.type,
      body: Buffer.from(await file.arrayBuffer()),
    },
    fields: "id,webViewLink",
  });

  if (!response.data.id) throw new Error("Google Drive did not return a file ID.");
  return {
    fileId: response.data.id,
    webViewLink: response.data.webViewLink ?? null,
  };
}
