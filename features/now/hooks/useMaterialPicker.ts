import { useCallback, useEffect, useRef, useState } from 'react';
import type { Material } from '../types/now';
import { MAX_IMAGE_COUNT, MAX_VIDEO_COUNT, validateMaterials } from '../state/nowRules';
import {
  MediaUploadError,
  normalizeMediaMime,
  mediaUploadErrorMessage,
} from '../utils/mediaUploadErrors';
import { preprocessMedia } from '../../../lib/mediaPreprocessor';
import { generateSecureId } from '../../../services/idGenerator';
import { normalizeWebMaterialUrl } from '../../../lib/materialPersistence';
import { putMediaBlob } from '../../../services/mediaBlobService';
import { cleanupDeletedEntryMedia } from '../../../services/mediaBlobReferences';

export const useMaterialPicker = (args: {
  materials: Material[];
  onAdd: (materials: Material[]) => void;
  onError: (message: string) => void;
}) => {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const [failures, setFailures] = useState<
    {
      id: string;
      file: File;
      type: 'image' | 'video';
      message: string;
      reselectVideo: boolean;
    }[]
  >([]);
  const failureRef = useRef(failures);
  failureRef.current = failures;
  const [reading, setReading] = useState(false);
  const [pendingUploads, setPendingUploads] = useState(0);
  const busy = useRef(false);
  const generation = useRef(0);
  const latest = useRef(args);
  latest.current = args;
  useEffect(() => {
    const protectPendingRead = (event: BeforeUnloadEvent) => {
      if (!busy.current && !failureRef.current.length) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protectPendingRead);
    return () => window.removeEventListener('beforeunload', protectPendingRead);
  }, []);
  useEffect(
    () => () => {
      generation.current += 1;
      busy.current = false;
    },
    [],
  );

  const addLink = useCallback((input: string) => {
    if (busy.current) return false;
    const url = normalizeWebMaterialUrl(input.trim());
    if (!url) {
      latest.current.onError('请输入有效的网页链接');
      return false;
    }
    const material: Material = {
      id: generateSecureId('material'),
      type: 'link',
      url,
      meta: { title: url },
      sort_order: latest.current.materials.length,
    };
    const check = validateMaterials([...latest.current.materials, material]);
    if (check.ok === false) {
      latest.current.onError(check.message);
      return false;
    }
    latest.current.onAdd([material]);
    return true;
  }, []);

  const addFiles = useCallback(
    async (files: FileList | File[] | null, expectedType?: 'image' | 'video', retryId?: string) => {
      const picked = Array.from(files ?? []);
      // Copy the FileList before clearing the input, including on every early return.
      if (imageInputRef.current) imageInputRef.current.value = '';
      if (videoInputRef.current) videoInputRef.current.value = '';
      if (!picked.length || busy.current) return;
      const candidates: { file: File; mime: string; type: 'image' | 'video' }[] = [];
      for (const file of picked) {
        try {
          const mime = normalizeMediaMime(file);
          candidates.push({ file, mime, type: mime.startsWith('image/') ? 'image' : 'video' });
        } catch (error) {
          latest.current.onError(mediaUploadErrorMessage(error));
        }
      }
      if (!candidates.length) return;
      const existing = latest.current.materials.find(
        (m) => m.type === 'image' || m.type === 'video',
      )?.type;
      const type = existing ?? candidates[0].type;
      const selected = candidates.filter((item) => item.type === type);
      if (selected.length !== candidates.length)
        latest.current.onError('图片与视频不能同时上传，已忽略其他类型');
      if (!selected.length) return;
      const count = latest.current.materials.filter((m) => m.type === type).length;
      const limit = type === 'image' ? MAX_IMAGE_COUNT : MAX_VIDEO_COUNT;
      const accepted = selected.slice(0, Math.max(0, limit - count));
      if (accepted.length < selected.length)
        latest.current.onError(
          type === 'image'
            ? '最多只能上传 9 张图片，已自动保留剩余名额内的图片'
            : '最多只能上传 1 个视频',
        );
      if (!accepted.length) return;
      const token = generation.current;
      busy.current = true;
      setReading(true);
      setPendingUploads(accepted.length);
      const results: ({ material: Material } | { error: unknown })[] = [];
      let next = 0;
      const worker = async () => {
        while (next < accepted.length && token === generation.current) {
          const index = next++;
          const { file, mime, type: itemType } = accepted[index];
          try {
            const { blob, durationSec, width, height } = await preprocessMedia(file, mime);
            if (token !== generation.current) return;
            const material: Material = {
              id: generateSecureId('material'),
              type: itemType,
              url: '',
              blobId: generateSecureId('blob'),
              mimeType: blob.type || mime,
              size: blob.size,
              name: file.name,
              local_path: file.name,
              durationSec,
              meta: { title: file.name, width, height },
              sort_order: 0,
            };
            await putMediaBlob(material.blobId!, blob);
            results[index] = { material };
          } catch (error) {
            results[index] = { error };
          }
        }
      };
      try {
        await Promise.all(Array.from({ length: Math.min(2, accepted.length) }, () => worker()));
        const success = results.flatMap((result) =>
          result && 'material' in result ? [result.material] : [],
        );
        if (token !== generation.current) {
          await cleanupDeletedEntryMedia(
            new Set(success.flatMap((m) => (m.blobId ? [m.blobId] : []))),
          ).catch(() => undefined);
          return;
        }
        if (success.length) {
          try {
            latest.current.onAdd(
              success.map((m, i) => ({ ...m, sort_order: latest.current.materials.length + i })),
            );
          } catch (error) {
            await cleanupDeletedEntryMedia(
              new Set(success.flatMap((m) => (m.blobId ? [m.blobId] : []))),
            ).catch(() => undefined);
            latest.current.onError(mediaUploadErrorMessage(error));
          }
        }
        const failed = results.flatMap((result, index) => {
          if (!result || !('error' in result)) return [];
          const { error } = result;
          const message = mediaUploadErrorMessage(error);
          latest.current.onError(message);
          return [
            {
              id: generateSecureId('material'),
              file: accepted[index].file,
              type: expectedType ?? accepted[index].type,
              message,
              reselectVideo:
                type === 'video' &&
                error instanceof MediaUploadError &&
                (error.code === 'size' || error.code === 'duration'),
            },
          ];
        });
        // A draft has just one video slot. A new selection replaces its previous failure.
        setFailures((current) => [
          ...current.filter(
            (item) => item.id !== retryId && !(type === 'video' && item.type === 'video'),
          ),
          ...failed,
        ]);
      } finally {
        if (token === generation.current) {
          busy.current = false;
          setReading(false);
          setPendingUploads(0);
        }
      }
    },
    [],
  );

  return {
    failures,
    clearFailures: () => setFailures([]),
    hasFailures: () => failureRef.current.length > 0,
    removeFailure: (id: string) =>
      setFailures((current) => current.filter((item) => item.id !== id)),
    retryFailure: async (id: string) => {
      if (busy.current) return;
      const failure = failureRef.current.find((item) => item.id === id);
      if (!failure) return;
      await addFiles([failure.file], failure.type, id);
    },
    reading,
    pendingUploads,
    isUploading: reading,
    isReading: () => busy.current,
    imageInputRef,
    videoInputRef,
    addLink,
    openImagePicker: () => imageInputRef.current?.click(),
    openVideoPicker: () => videoInputRef.current?.click(),
    addFiles,
  };
};
