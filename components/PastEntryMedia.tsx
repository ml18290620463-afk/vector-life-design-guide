import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import { PastImage } from './PastImage';
import React, { useRef, useState } from 'react';
import { MaterialImageViewer } from './MaterialImageViewer';
import { FileText } from 'lucide-react';
import type { DiaryEntry, Language, Theme } from '../types';
import {
  isLegacyMediaMaterial,
  splitEntryContent,
  stripLegacyMaterialPrefix,
} from '../lib/entryContent';
import { getEntryMediaGroups } from '../lib/entryMedia';
import { getAudioPlayLabel, getMaterialAlt, getMaterialTitle } from '../lib/materialDisplay';
import { classifyMaterialReference } from '../lib/materialPersistence';

type PastEntryMediaVariant = 'archive' | 'mobile';

interface PastEntryMediaProps {
  entry: DiaryEntry;
  variant: PastEntryMediaVariant;
  theme?: Theme;
  language?: Language;
  compact?: boolean;
  focusMaterialId?: string;
}

const stopPropagation = (event: React.MouseEvent) => event.stopPropagation();

const ArchiveLinkMaterial: React.FC<{
  title: string;
  url: string;
  description?: string;
  theme: Theme;
}> = ({ title, url, description, theme }) => {
  const isWebLink = classifyMaterialReference(url) === 'external-link';
  return (
    <div className="archive-entry-media__link">
      <a
        className={theme === 'light' ? 'archive-entry-media__link--light' : ''}
        href={isWebLink ? url : undefined}
        target="_blank"
        rel="noreferrer"
        onClick={stopPropagation}
      >
        {title}
      </a>
      {description && <div>{description}</div>}
    </div>
  );
};

const ArchiveAttachmentPreview: React.FC<{
  entry: DiaryEntry;
  theme: Theme;
  compact: boolean;
}> = ({ entry, theme, compact }) => {
  if (!entry.attachment) return null;

  if (entry.attachment.type === 'image') {
    return (
      <figure className={compact ? 'mt-3' : 'mt-4'}>
        <PastImage
          src={entry.attachment.data}
          alt={entry.attachment.name}
          loading="lazy"
          className={`w-full rounded-lg border object-cover ${
            compact ? 'h-56' : 'h-80'
          } ${theme === 'light' ? 'border-slate-200 bg-slate-100' : 'border-cyan-900/30 bg-black/30'}`}
        />
      </figure>
    );
  }

  if (entry.attachment.type === 'video') {
    return (
      <figure className={compact ? 'mt-3' : 'mt-4'}>
        <ResolvedPastVideo url={entry.attachment.data} />
      </figure>
    );
  }

  if (entry.attachment.type === 'audio') {
    return (
      <div className={compact ? 'mt-3' : 'mt-4'}>
        {/* eslint-disable-next-line jsx-a11y/media-has-caption -- user-recorded audio has no caption track */}
        <audio
          src={entry.attachment.data}
          controls
          preload="metadata"
          className="w-full"
          onClick={stopPropagation}
        />
      </div>
    );
  }

  return (
    <div
      className={`mt-3 inline-flex max-w-full items-center gap-2 rounded-md border px-3 py-2 text-xs ${
        theme === 'light'
          ? 'border-slate-200 bg-slate-50 text-slate-500'
          : 'border-cyan-900/30 bg-black/20 text-cyan-300/70'
      }`}
    >
      <FileText className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{entry.attachment.name}</span>
    </div>
  );
};

const ArchiveInlineMedia: React.FC<{
  entry: DiaryEntry;
  language: Language;
  theme: Theme;
  compact: boolean;
}> = ({ entry, theme, compact, language }) => {
  const { materials: rawMaterials } = splitEntryContent(entry.content);
  const {
    imageMaterials,
    videoMaterials,
    audioMaterials,
    linkMaterials,
    legacyAudioUrls,
    legacyVideoUrls,
    legacyLinkMaterials,
  } = getEntryMediaGroups(entry, rawMaterials);

  if (
    imageMaterials.length === 0 &&
    videoMaterials.length === 0 &&
    audioMaterials.length === 0 &&
    linkMaterials.length === 0 &&
    legacyAudioUrls.length === 0 &&
    legacyVideoUrls.length === 0 &&
    legacyLinkMaterials.length === 0
  ) {
    return null;
  }

  return (
    <div className={`archive-entry-media ${compact ? 'archive-entry-media--compact' : ''}`}>
      <PastGallery
        language={language}
        images={imageMaterials.map((material) => ({
          id: material.id,
          src: material.url,
          blobId: material.blobId,
          meta: material.meta,
          alt: getMaterialAlt(material),
        }))}
      />
      {videoMaterials.map((material) => (
        <ResolvedPastVideo
          key={material.id}
          blobId={material.blobId}
          url={material.url}
          meta={material.meta}
        />
      ))}
      {legacyVideoUrls.map((url) => (
        <ResolvedPastVideo key={url} url={url} />
      ))}
      {audioMaterials.map((material) => (
        // eslint-disable-next-line jsx-a11y/media-has-caption -- user-recorded audio has no caption track
        <audio
          key={material.id}
          controls
          preload="metadata"
          src={material.url}
          onClick={stopPropagation}
        />
      ))}
      {legacyAudioUrls.map((url) => (
        // eslint-disable-next-line jsx-a11y/media-has-caption -- user-recorded audio has no caption track
        <audio key={url} controls preload="metadata" src={url} onClick={stopPropagation} />
      ))}
      {[
        ...linkMaterials.map((material) => ({
          title: getMaterialTitle(material),
          url: material.url,
          description: material.description,
        })),
        ...legacyLinkMaterials,
      ].map(({ title, url, description }) => (
        <ArchiveLinkMaterial
          key={`${title}-${url}`}
          title={title}
          url={url}
          description={description}
          theme={theme}
        />
      ))}
    </div>
  );
};

const MobileAudioPlayback: React.FC<{ src: string; language: Language }> = ({ src, language }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  return (
    <div className="mobile-past-audio">
      <button
        type="button"
        className="mobile-past-audio__label"
        onClick={() => void audioRef.current?.play()}
      >
        {getAudioPlayLabel(language)}
      </button>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- user-recorded audio has no caption track */}
      <audio ref={audioRef} controls preload="metadata" src={src} />
    </div>
  );
};

const MobileLinkMaterialCard: React.FC<{ title: string; url?: string; description?: string }> = ({
  title,
  url,
  description,
}) => {
  const displayTitle = title.trim() || url || '链接';
  const isWebLink = url && classifyMaterialReference(url) === 'external-link';
  return (
    <div>
      {isWebLink ? (
        <a className="mobile-past-link-card" href={url} target="_blank" rel="noreferrer">
          <span>{displayTitle}</span>
        </a>
      ) : (
        <div className="mobile-past-link-card">
          <span>{displayTitle}</span>
        </div>
      )}
      {description && <div>{description}</div>}
    </div>
  );
};

const MobileEntryMedia: React.FC<{
  entry: DiaryEntry;
  language: Language;
  focusMaterialId?: string;
}> = ({ entry, language, focusMaterialId }) => {
  const { materials: rawMaterials } = splitEntryContent(entry.content);
  const materials = rawMaterials.filter((material) => !isLegacyMediaMaterial(material));
  const {
    imageMaterials,
    videoMaterials,
    audioMaterials,
    linkMaterials,
    otherMaterials,
    legacyAudioUrls,
    legacyVideoUrls,
    legacyLinkMaterials,
  } = getEntryMediaGroups(entry, rawMaterials);
  const attachmentImage =
    entry.attachment?.type === 'image' && entry.attachment.data
      ? {
          id: `attachment-${entry.id}`,
          url: entry.attachment.data,
          alt: entry.attachment.name || (language === 'zh' ? '图片素材' : 'Image material'),
        }
      : null;
  const allImages = [
    ...imageMaterials.map((material) => ({
      id: material.id,
      url: material.url,
      blobId: material.blobId,
      meta: material.meta,
      alt: getMaterialAlt(material, language),
    })),
    ...(attachmentImage ? [attachmentImage] : []),
  ];
  const visibleImages =
    focusMaterialId && allImages.some((image) => image.id === focusMaterialId)
      ? allImages
      : allImages.slice(0, 9);
  const hasMaterials =
    imageMaterials.length > 0 ||
    videoMaterials.length > 0 ||
    legacyVideoUrls.length > 0 ||
    audioMaterials.length > 0 ||
    legacyAudioUrls.length > 0 ||
    linkMaterials.length > 0 ||
    legacyLinkMaterials.length > 0 ||
    otherMaterials.length > 0 ||
    materials.length > 0 ||
    Boolean(entry.attachment);

  if (!hasMaterials) return null;

  return (
    <div className="mobile-past-timeline__materials">
      <PastGallery
        language={language}
        visibleCount={visibleImages.length}
        images={allImages.map((image) => ({
          id: image.id,
          src: image.url,
          blobId: 'blobId' in image && typeof image.blobId === 'string' ? image.blobId : undefined,
          meta: 'meta' in image ? image.meta : undefined,
          alt: image.alt,
        }))}
      />
      {videoMaterials.map((material) => (
        <figure key={material.id} data-material-id={material.id} className="mobile-past-video">
          <ResolvedPastVideo blobId={material.blobId} url={material.url} meta={material.meta} />
        </figure>
      ))}
      {legacyVideoUrls.map((url) => (
        <figure key={url} className="mobile-past-video">
          <ResolvedPastVideo url={url} />
        </figure>
      ))}
      {audioMaterials.map((material) => (
        <div key={material.id} data-material-id={material.id}>
          <MobileAudioPlayback src={material.url} language={language} />
        </div>
      ))}
      {legacyAudioUrls.map((url) => (
        <MobileAudioPlayback key={url} src={url} language={language} />
      ))}
      {entry.attachment?.type === 'video' && entry.attachment.data && (
        <figure className="mobile-past-video">
          <ResolvedPastVideo url={entry.attachment.data} />
        </figure>
      )}
      {entry.attachment?.type === 'audio' && entry.attachment.data && (
        <MobileAudioPlayback src={entry.attachment.data} language={language} />
      )}
      {entry.attachment && !['image', 'video', 'audio'].includes(entry.attachment.type) && (
        <div className="mobile-past-material">
          {entry.attachment.type}: {entry.attachment.name}
        </div>
      )}
      {linkMaterials.map((material) => (
        <div key={material.id} data-material-id={material.id}>
          <MobileLinkMaterialCard
            title={getMaterialTitle(material, language)}
            url={material.url}
            description={material.description}
          />
        </div>
      ))}
      {otherMaterials.map((material) => (
        <div key={material.id} data-material-id={material.id} className="mobile-past-material">
          {getMaterialTitle(material, language)}
        </div>
      ))}
      {legacyLinkMaterials.map((material) => (
        <MobileLinkMaterialCard key={material.url} {...material} />
      ))}
      {materials.map((material) =>
        /^link\s*[:：]/i.test(material) ? null : (
          <div key={material} className="mobile-past-material">
            {stripLegacyMaterialPrefix(material)}
          </div>
        ),
      )}
    </div>
  );
};

/**
 * Shared media / attachment renderer for Past entry previews.
 *
 * The archive and mobile variants intentionally keep their existing class
 * names, but all parsing and legacy-material compatibility now lives in one
 * place. That lets mobile timeline cards and archive cards evolve together
 * when Now adds another material type.
 */
export const PastEntryMedia: React.FC<PastEntryMediaProps> = ({
  entry,
  variant,
  theme = 'dark',
  language = 'zh',
  compact = false,
  focusMaterialId,
}) => {
  if (variant === 'mobile') {
    return <MobileEntryMedia entry={entry} language={language} focusMaterialId={focusMaterialId} />;
  }

  return (
    <>
      <ArchiveAttachmentPreview entry={entry} theme={theme} compact={compact} />
      <ArchiveInlineMedia entry={entry} language={language} theme={theme} compact={compact} />
    </>
  );
};

type MediaSize = { width?: number; height?: number };
function mediaRatio(size: MediaSize | undefined, fallback: number) {
  const { width = 0, height = 0 } = size ?? {};
  return width > 0 && height > 0 && Number.isFinite(width / height) ? width / height : fallback;
}

interface GalleryImage {
  meta?: MediaSize;
  id: string;
  src: string;
  blobId?: string;
  alt: string;
}

const GalleryImageView: React.FC<{
  image: GalleryImage;
  onLoad?: React.ReactEventHandler<HTMLImageElement>;
}> = ({ image, onLoad }) => {
  const url = useResolvedMediaUrl({ blobId: image.blobId, url: image.src });
  // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- onLoad only measures intrinsic dimensions.
  return url ? <img src={url} onLoad={onLoad} alt={image.alt} loading="lazy" /> : null;
};

const PastGallery: React.FC<{
  images: GalleryImage[];
  language: Language;
  visibleCount?: number;
}> = ({ language, images, visibleCount = images.length }) => {
  const [loaded, setLoaded] = useState<{ id: string; width: number; height: number }>();
  const size = loaded && loaded.id === images[0]?.id ? loaded : images[0]?.meta;
  const ratio = mediaRatio(size, 4 / 3);
  const [index, setIndex] = useState<number | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  if (!images.length) return null;
  return (
    <>
      <div className="mobile-past-image-gallery" data-count={visibleCount}>
        {images.slice(0, visibleCount).map((image, i) => (
          <button
            type="button"
            className="mobile-past-image"
            style={
              visibleCount === 1
                ? {
                    width: Math.min(size?.width || 320, 320, 360 * ratio),
                    aspectRatio: String(ratio),
                  }
                : undefined
            }
            key={image.id}
            aria-haspopup="dialog"
            aria-label={`${language === 'zh' ? '查看图片' : 'View image'}: ${image.alt}`}
            onClick={(event) => {
              event.stopPropagation();
              opener.current = event.currentTarget;
              setIndex(i);
            }}
          >
            <GalleryImageView
              image={image}
              onLoad={
                visibleCount === 1
                  ? (e) => {
                      const { naturalWidth: width, naturalHeight: height } = e.currentTarget;
                      if (width && height) setLoaded({ id: image.id, width, height });
                    }
                  : undefined
              }
            />
            {i === visibleCount - 1 && images.length > visibleCount && (
              <span className="mobile-past-image__overflow">+{images.length - visibleCount}</span>
            )}
          </button>
        ))}
      </div>
      {index !== null && images[index] && (
        <MaterialImageViewer
          language={language}
          index={index}
          count={images.length}
          opener={opener}
          onChange={setIndex}
          onClose={() => setIndex(null)}
        >
          <GalleryImageView image={images[index]} />
        </MaterialImageViewer>
      )}
    </>
  );
};

/** Size the player itself to the source, so portrait footage never sits in a wide empty frame. */
const ResolvedPastVideo: React.FC<{ blobId?: string; url?: string; meta?: MediaSize }> = (
  material,
) => {
  const url = useResolvedMediaUrl(material);
  const [geometry, setGeometry] = useState<{ src: string; ratio: number } | null>(null);
  const ratio =
    geometry && geometry.src === url ? geometry.ratio : mediaRatio(material.meta, 16 / 9);
  return (
    <div
      className="past-video-player"
      style={{ width: Math.min(320, 360 * ratio), aspectRatio: String(ratio) }}
    >
      {url && (
        // eslint-disable-next-line jsx-a11y/media-has-caption -- user-uploaded video has no caption track
        <video
          aria-label="视频素材"
          controls
          playsInline
          preload="metadata"
          src={url}
          style={{ aspectRatio: String(ratio) }}
          onLoadedMetadata={(event) => {
            const { videoWidth, videoHeight } = event.currentTarget;
            if (videoWidth > 0 && videoHeight > 0) {
              setGeometry({ src: url, ratio: videoWidth / videoHeight });
            }
          }}
          onClick={stopPropagation}
        />
      )}
    </div>
  );
};
