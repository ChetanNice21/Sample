import { GoogleAuthProvider, reauthenticateWithPopup } from "firebase/auth";
import { auth } from "@/lib/firebase";

/**
 * The owner's own Google Drive, through the REST API with the narrow `drive.file` scope: the app sees and changes
 * only files it created (the "DoorDelee backups" folder and the backups in it), nothing else in the Drive.
 * The access token comes from Google sign-in (a re-auth popup that adds the scope) and lasts about an hour; there is
 * no refresh token in the browser, so after that the owner taps once to allow it again.
 */
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const FOLDER_NAME = "DoorDelee backups";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const TOKEN_KEY = "dd.drive";
/** Google tokens last 60 minutes; stop using one a little before. */
const TOKEN_LIFE_MS = 50 * 60_000;

export type DriveErrorCode = "needs-access" | "popup-blocked" | "cancelled" | "api-off" | "no-scope" | "full" | "not-google" | "offline" | "failed";
export class DriveError extends Error {
  constructor(public code: DriveErrorCode, message?: string) {
    super(message ?? code);
  }
}

/** What to tell the owner for each Drive problem. */
export function driveErrorText(e: unknown): string {
  const code = e instanceof DriveError ? e.code : "failed";
  switch (code) {
    case "needs-access":
      return "Allow Google Drive access to back up.";
    case "popup-blocked":
      return "The Google window was blocked. Allow pop-ups for this site and try again.";
    case "cancelled":
      return "Google Drive access was not allowed.";
    case "api-off":
      return "Google Drive is not turned on for this app yet (Google Drive API in the Google Cloud console).";
    case "no-scope":
      return "Tick “See, edit, create and delete only the specific Google Drive files you use with this app” in the Google window, then try again.";
    case "full":
      return "Your Google Drive is full. Free some space, then try again.";
    case "not-google":
      return "Backups to Google Drive need a Google sign-in.";
    case "offline":
      return "Backups need an internet connection.";
    default:
      return "Could not reach Google Drive. Try again.";
  }
}

type Stored = { uid: string; token: string; exp: number };

/** A Drive token from this hour, if any (no popup). */
export function cachedDriveToken(): string | null {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  try {
    const s = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? "null") as Stored | null;
    if (s && s.uid === uid && s.exp > Date.now()) return s.token;
  } catch {
    /* ignore */
  }
  return null;
}

export function forgetDriveToken() {
  localStorage.removeItem(TOKEN_KEY);
}

/**
 * Asks Google for Drive access (popup). Call it straight from a tap, before any other await, or the browser blocks
 * the popup. Re-authenticates the signed-in account, so backups always go to the owner's own Drive.
 */
export async function connectDrive(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new DriveError("needs-access");
  if (!user.providerData.some((p) => p.providerId === "google.com")) throw new DriveError("not-google");
  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_SCOPE);
  provider.setCustomParameters({ login_hint: user.email ?? "", include_granted_scopes: "true" });
  let token: string | undefined;
  try {
    const res = await reauthenticateWithPopup(user, provider);
    token = GoogleAuthProvider.credentialFromResult(res)?.accessToken;
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (code === "auth/popup-blocked") throw new DriveError("popup-blocked");
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request" || code === "auth/user-cancelled") throw new DriveError("cancelled");
    if (code === "auth/user-mismatch") throw new DriveError("failed", "Pick the same Google account you signed in with.");
    if (code === "auth/network-request-failed") throw new DriveError("offline");
    throw new DriveError("failed");
  }
  if (!token) throw new DriveError("needs-access");
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ uid: user.uid, token, exp: Date.now() + TOKEN_LIFE_MS } satisfies Stored));
  return token;
}

/** A token now: the cached one, or (only when `interactive`, from a tap) the popup. */
export async function driveToken(interactive: boolean): Promise<string> {
  const t = cachedDriveToken();
  if (t) return t;
  if (!interactive) throw new DriveError("needs-access");
  return connectDrive();
}

async function call(token: string, url: string, init: RequestInit = {}, retry = true): Promise<Response> {
  if (!navigator.onLine) throw new DriveError("offline");
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
  } catch {
    throw new DriveError("offline");
  }
  if (res.ok) return res;
  if (res.status === 401) {
    forgetDriveToken();
    throw new DriveError("needs-access");
  }
  const body = (await res.json().catch(() => null)) as { error?: { errors?: { reason?: string }[]; status?: string; message?: string } } | null;
  const reason = body?.error?.errors?.[0]?.reason ?? body?.error?.status ?? "";
  if (res.status === 403 && /accessNotConfigured|SERVICE_DISABLED/i.test(`${reason} ${body?.error?.message ?? ""}`)) throw new DriveError("api-off");
  if (res.status === 403 && /insufficient/i.test(`${reason} ${body?.error?.message ?? ""}`)) {
    forgetDriveToken();
    throw new DriveError("no-scope");
  }
  if (res.status === 403 && /storageQuotaExceeded/i.test(reason)) throw new DriveError("full");
  if (retry && (res.status === 429 || res.status >= 500 || /rateLimitExceeded|userRateLimitExceeded/.test(reason))) {
    await new Promise((r) => setTimeout(r, 1500));
    return call(token, url, init, false);
  }
  throw new DriveError("failed", `Drive ${res.status} ${reason}`);
}

export interface DriveFile {
  id: string;
  name: string;
  size?: string;
  createdTime: string;
  appProperties?: Record<string, string>;
}
const FIELDS = "id,name,size,createdTime,appProperties";
const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

/** The app's backup folder, created on first use. */
export async function ensureFolder(token: string): Promise<string> {
  const query = `mimeType='application/vnd.google-apps.folder' and name='${q(FOLDER_NAME)}' and trashed=false`;
  const res = await call(token, `${API}/files?q=${encodeURIComponent(query)}&fields=files(id)&spaces=drive&pageSize=10`);
  const found = ((await res.json()) as { files: { id: string }[] }).files[0];
  if (found) return found.id;
  const made = await call(token, `${API}/files?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  return ((await made.json()) as { id: string }).id;
}

/** Uploads a file into `folderId` with app properties (used to find, group and prune backups). */
export async function uploadFile(token: string, folderId: string, name: string, data: Blob, appProperties: Record<string, string>): Promise<DriveFile> {
  const meta = { name, parents: [folderId], mimeType: data.type || "application/octet-stream", appProperties };
  if (data.size <= 4 * 1024 * 1024) {
    const boundary = `dd${Math.random().toString(36).slice(2)}`;
    const body = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${meta.mimeType}\r\n\r\n`,
      data,
      `\r\n--${boundary}--`,
    ]);
    const res = await call(token, `${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    });
    return (await res.json()) as DriveFile;
  }
  // Larger files: a resumable session, sent in one request.
  const start = await call(token, `${UPLOAD}/files?uploadType=resumable&fields=${FIELDS}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": meta.mimeType, "X-Upload-Content-Length": String(data.size) },
    body: JSON.stringify(meta),
  });
  const session = start.headers.get("Location");
  if (!session) throw new DriveError("failed", "No upload session");
  const res = await call(token, session, { method: "PUT", headers: { "Content-Type": meta.mimeType }, body: data });
  return (await res.json()) as DriveFile;
}

/** Every backup file of one business that this app created (drive.file sees no others), newest first. */
export async function listBackupFiles(token: string, bid: string): Promise<DriveFile[]> {
  const query = `appProperties has { key='dd' and value='1' } and appProperties has { key='bid' and value='${q(bid)}' } and trashed=false`;
  const out: DriveFile[] = [];
  let page = "";
  for (let i = 0; i < 20; i++) {
    const url = `${API}/files?q=${encodeURIComponent(query)}&fields=nextPageToken,files(${FIELDS})&orderBy=createdTime desc&pageSize=200&spaces=drive${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`;
    const res = (await (await call(token, url)).json()) as { files: DriveFile[]; nextPageToken?: string };
    out.push(...res.files);
    if (!res.nextPageToken) break;
    page = res.nextPageToken;
  }
  return out;
}

export async function downloadFile(token: string, fileId: string): Promise<ArrayBuffer> {
  const res = await call(token, `${API}/files/${encodeURIComponent(fileId)}?alt=media`);
  return res.arrayBuffer();
}

/** Moves a file to the Drive bin (Drive empties it after 30 days), so a pruned backup can still be fetched back. */
export async function trashFile(token: string, fileId: string): Promise<void> {
  await call(token, `${API}/files/${encodeURIComponent(fileId)}?fields=id`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify({ trashed: true }),
  });
}
