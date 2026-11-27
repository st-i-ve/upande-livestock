import { useAuthStore } from "@/src/auth/authStore";
import { getClient } from "@/src/services/api";
import { storage } from "@/src/services/storage";

import { OpsError } from "./opsError";
import * as ImagePicker from "expo-image-picker";

import { pickCalfPhoto, type PickOutcome } from "./calfPhoto";
import { uploadFile, type FileAsset } from "./files";

/**
 * An animal's portfolio. The phone only RECORDS: it picks a picture, uploads
 * it (public, like the calf photo, so an image request needs no session) and
 * names what it is for. Whether a health case is hers and still open, which
 * calving a birth photo belongs to and who may add at all are the server's.
 */
const NS = "/api/method/upande_livestock.serverscripts.animals.animal_photos";

export type PhotoSource = "Profile" | "Birth" | "Health case" | "Event";

export type AnimalPhoto = {
  name: string | null;
  url: string;
  thumb: string | null;
  date: string;
  source: PhotoSource;
  ref_doctype: string;
  ref_name: string;
  caption: string;
  uploaded_by: string;
};

export type GalleryResult = { photos: AnimalPhoto[]; cached: boolean };

export type PhotoContext = "health_case" | "birth" | "profile" | "gallery";

const cacheKey = (id: string) => `gallery:${useAuthStore.getState().instanceUrl}:${id}`;

/** Newest first. The last answer is kept so a gallery seen once lists offline
 *  (its thumbnails are on the disk cache of expo-image). */
export async function getGallery(id: string): Promise<GalleryResult> {
  try {
    const client = await getClient();
    const res = await client.post(`${NS}.animal_gallery`, { animal: id });
    const m = res.data?.message;
    if (!m || m.error) throw new OpsError(m?.error || "Could not load her photos.", m?.code);
    await storage.setItem(cacheKey(id), JSON.stringify(m.photos));
    return { photos: m.photos as AnimalPhoto[], cached: false };
  } catch (e) {
    const raw = await storage.getItem(cacheKey(id));
    if (raw) {
      try {
        return { photos: JSON.parse(raw) as AnimalPhoto[], cached: true };
      } catch {
        // Unreadable copy: report the real failure.
      }
    }
    throw e;
  }
}

/** Upload a picked photo and attach it to her for `context`. */
export async function addAnimalPhoto(input: {
  animal: string;
  asset: FileAsset;
  context: PhotoContext;
  ref?: string;
  caption?: string;
  clientRef?: string;
  /** The client_ref of a queued treatment whose case this photo belongs to. */
  refClientRef?: string;
}): Promise<{ url: string }> {
  const fileUrl = await uploadFile(input.asset, false);
  const client = await getClient();
  const res = await client.post(`${NS}.add_animal_photo`, {
    animal: input.animal,
    file_url: fileUrl,
    context: input.context,
    ref: input.ref || undefined,
    caption: input.caption || undefined,
    client_ref: input.clientRef || undefined,
    ref_client_ref: input.refClientRef || undefined,
  });
  const m = res.data?.message;
  if (!m || m.error) throw new OpsError(m?.error || "The photo was not added.", m?.code);
  return { url: m.url as string };
}

/** Camera first, gallery as the fallback; the asset is named for the portfolio. */
export async function pickAnimalPhoto(source: "camera" | "gallery" = "camera"): Promise<PickOutcome> {
  const r = await pickCalfPhoto(source);
  if (r.status === "picked") {
    r.asset = { ...r.asset, name: r.asset.name.replace(/^calf-/, "photo-") };
  }
  return r;
}

/** Absolute URL for a server-relative file path. */
export const fileUri = (path: string, base: string) =>
  path.startsWith("/") ? `${base.replace(/\/+$/, "")}${path}` : path;

/** Several pictures from the phone's gallery at once (the camera takes one at a time). */
export async function pickAnimalPhotos(): Promise<
  { status: "picked"; assets: FileAsset[] } | { status: "cancelled" } | { status: "failed"; message: string }
> {
  try {
    const lib = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: 10,
      quality: 0.6,
      exif: false,
    });
    if (lib.canceled || !lib.assets?.length) return { status: "cancelled" };
    return {
      status: "picked",
      assets: lib.assets.map((a, i) => {
        const ext = (a.uri.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        return { uri: a.uri, name: `photo-${Date.now()}-${i}.${ext}`, mimeType: a.mimeType || `image/${ext === "png" ? "png" : "jpeg"}` };
      }),
    };
  } catch (e: any) {
    return { status: "failed", message: e?.message || "Could not get the photos." };
  }
}

const NS_ONE = "/api/method/upande_livestock.serverscripts.animals";

/** One of her pictures becomes her profile photo. Online only; the server decides. */
export async function setProfilePhoto(animal: string, photo: AnimalPhoto): Promise<void> {
  const client = await getClient();
  const res = photo.name
    ? await client.post(`${NS_ONE}.set_animal_profile_photo.set_animal_profile_photo`, { animal, file: photo.name })
    : await client.post(`${NS}.add_animal_photo`, { animal, file_url: photo.url, context: "profile" });
  const m = res.data?.message;
  if (!m || m.error) throw new OpsError(m?.error || "The profile photo was not changed.", m?.code);
}

/** The manager deletes one of her pictures. Online only. */
export async function deleteAnimalPhoto(animal: string, photo: AnimalPhoto): Promise<void> {
  const client = await getClient();
  const res = await client.post(`${NS_ONE}.delete_animal_photo.delete_animal_photo`, { animal, file: photo.name });
  const m = res.data?.message;
  if (!m || m.error) throw new OpsError(m?.error || "The photo was not deleted.", m?.code);
}
