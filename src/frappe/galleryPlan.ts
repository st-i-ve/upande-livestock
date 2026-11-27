/**
 * Pure rules for the gallery, kept apart from the picker and the network so
 * they run under `node --test`.
 */
export type GalleryAsset = { uri: string; name: string; mimeType: string };

export type GalleryAdd = {
  animal: string;
  asset: GalleryAsset;
  context: "gallery";
  caption?: string;
};

/**
 * One queued record per picked picture. Each is a "gallery" photo: it is added to
 * her portfolio and never replaces her profile picture. Names are made distinct
 * (a multi-pick can hand back several in the same millisecond).
 */
export function planGalleryAdds(animal: string, assets: GalleryAsset[], caption?: string): GalleryAdd[] {
  const stamp = Date.now();
  const cap = caption?.trim().slice(0, 140) || undefined;
  return assets.map((a, i) => {
    const ext = (a.name.split(".").pop() || "jpg").replace(/[^a-z0-9]/gi, "") || "jpg";
    return {
      animal,
      asset: { ...a, name: `photo-${stamp}-${i + 1}.${ext}` },
      context: "gallery" as const,
      ...(cap ? { caption: cap } : {}),
    };
  });
}

type Shown = { url: string; name: string | null };

/** Delete is the manager's, only for a stored picture, and never her current profile photo. */
export function mayDeletePhoto(isManager: boolean, photo: Shown, profileUrl: string | null | undefined): boolean {
  return isManager && !!photo.name && photo.url !== profileUrl;
}

/** Setting the profile photo is offered for any picture that is not already it. */
export function maySetProfile(photo: Shown, profileUrl: string | null | undefined): boolean {
  return photo.url !== profileUrl;
}
