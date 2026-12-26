import type { Market } from "../../src/engine/market.ts";
import { errorText, t } from "./i18n.ts";

export type Me = ReturnType<Market["overview"]>;
export type Thread = Me["threads"][number];
export type Deal = Me["deals"][number];
export type Approval = Me["approvals"][number];
export type Listing = Me["listings"][number];
export type News = Me["events"][number];

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

export async function api<T = any>(path: string, body?: unknown): Promise<T> {
  const raw = body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, body === undefined ? {} : { method: "POST", body: raw ? body : JSON.stringify(body), headers: { "Content-Type": raw ? body.type : "application/json" } });
  } catch {
    throw new ApiError(0, "offline", errorText("offline", ""));
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.code ?? "server_error", errorText(data.code ?? "server_error", data.error ?? ""));
  return data;
}

/** Phone photos are 4 to 12 MB and carry the location. Redrawing makes them small and drops everything but the picture. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error(t("badFormat")); }
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("photo"))), "image/jpeg", 0.84));
}
