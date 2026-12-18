import { useEffect, useState } from 'react';
import { getMediaBlob } from '../services/mediaBlobService';
import { useAppStore } from '../stores/appStore';

/** Resolve stored media without retaining decrypted object URLs after the vault locks. */
export function useResolvedMediaUrl(material: {
  blobId?: string;
  url?: string;
}): string | undefined {
  const { blobId, url } = material;
  const unlocked = useAppStore((state) => state.isUnlocked);
  const password = useAppStore((state) => state.masterPassword);
  const [resolved, setResolved] = useState<{
    id: string;
    url: string;
    unlocked: boolean;
    password: string | null;
  }>();

  useEffect(() => {
    if (!blobId) return;
    let cancelled = false;
    let objectUrl: string | undefined;
    void getMediaBlob(blobId)
      .then((blob) => {
        if (!blob) return;
        const created = URL.createObjectURL(blob);
        if (cancelled) URL.revokeObjectURL(created);
        else {
          objectUrl = created;
          setResolved({ id: blobId, url: created, unlocked, password });
        }
      })
      .catch(() => {
        /* Missing or inaccessible media must not break the page. */
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setResolved(undefined);
    };
  }, [blobId, unlocked, password]);

  if (!blobId) return url || undefined;
  return resolved?.id === blobId && resolved.unlocked === unlocked && resolved.password === password
    ? resolved.url
    : undefined;
}
