import { useResolvedMediaUrl } from '../../../hooks/useResolvedMediaUrl';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import React, { useRef, useState } from 'react';
import { MaterialImageViewer } from '../../../components/MaterialImageViewer';
import { Link as LinkIcon, Paperclip, Trash2, MoreHorizontal } from 'lucide-react';
import type { Material } from '../types/now';
import { getAudioPlayLabel, getMaterialAlt, getMaterialTitle } from '../../../lib/materialDisplay';

interface MaterialPreviewProps {
  materials: Material[];
  pendingUploads?: number;
  onAddImage?: () => void;
  onRemove: (id: string) => void;
  onMove?: (id: string, offset: number) => void;
  onUpdateDescription: (id: string, description: string) => void;
  onReplaceLink: (id: string, trigger: HTMLButtonElement) => void;
}

export const MaterialPreview: React.FC<MaterialPreviewProps> = ({
  materials,
  pendingUploads = 0,
  onAddImage,
  onRemove,
  onMove,
  onUpdateDescription,
  onReplaceLink,
}) => {
  const { language, t } = useAvatarLanguage();
  const [details, setDetails] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const images = materials.filter((item) => item.type === 'image' && (item.url || item.blobId));
  const activeIndex = images.findIndex((item) => item.id === viewing);
  const removeButton = (id: string) => (
    <button
      type="button"
      className="now-material__remove"
      onClick={() => onRemove(id)}
      aria-label={t('删除素材', 'Delete material')}
    >
      <Trash2 size={15} aria-hidden="true" />
    </button>
  );
  if (materials.length === 0 && pendingUploads === 0) return null;
  return (
    <div className="now-materials" data-image-count={images.length}>
      {materials.map((material, index) => (
        <div key={material.id} className={`now-material now-material--${material.type}`}>
          <ResolvedPreview material={material}>
            {(url) =>
              material.type === 'image' && url ? (
                <button
                  type="button"
                  onClick={(event) => {
                    previousFocus.current = event.currentTarget;
                    setViewing(material.id);
                  }}
                  aria-haspopup="dialog"
                  aria-label={`${t('查看图片', 'View image')}: ${getMaterialTitle(material, language)}`}
                >
                  <img src={url} alt={getMaterialAlt(material, language)} />
                </button>
              ) : material.type === 'audio' && material.url ? (
                <AudioPreview material={material} />
              ) : material.type === 'video' && url ? (
                <div className="now-video-card">
                  {/* eslint-disable-next-line jsx-a11y/media-has-caption -- user-uploaded video has no caption track */}
                  <video controls playsInline preload="metadata" src={url} />
                </div>
              ) : (
                <Paperclip size={18} />
              )
            }
          </ResolvedPreview>
          {material.type === 'video' ? (
            <div className="now-video-meta">
              <span>{getMaterialTitle(material, language)}</span>
              {material.durationSec != null && (
                <span className="media-video-duration">
                  {Math.floor(material.durationSec / 60)}:
                  {String(Math.floor(material.durationSec % 60)).padStart(2, '0')}
                </span>
              )}
            </div>
          ) : material.type !== 'image' ? (
            <span>{getMaterialTitle(material, language)}</span>
          ) : null}
          <button
            type="button"
            className="now-material__manage"
            onClick={() => setDetails(details === material.id ? null : material.id)}
            aria-expanded={details === material.id}
            aria-label={`${t('整理素材', 'Manage material')}: ${getMaterialTitle(material, language)}`}
          >
            <MoreHorizontal size={17} aria-hidden="true" />
          </button>
          {removeButton(material.id)}
          {details === material.id && (
            <>
              <label className="now-material__description">
                <span className="sr-only">{t('素材说明（选填）', 'Description (optional)')}</span>
                <input
                  aria-label={`${t('素材说明（选填）', 'Description (optional)')}: ${getMaterialTitle(material, language)}`}
                  value={material.description ?? ''}
                  maxLength={240}
                  placeholder={t('说明（选填）', 'Description (optional)')}
                  onChange={(event) => onUpdateDescription(material.id, event.target.value)}
                />
              </label>
              {material.type === 'link' && (
                <button
                  type="button"
                  className="now-material__replace-link"
                  onClick={(event) => onReplaceLink(material.id, event.currentTarget)}
                  aria-label={`${t('更换链接', 'Replace link')}: ${getMaterialTitle(material, language)}`}
                >
                  <LinkIcon size={15} />
                  {t('更换链接', 'Replace link')}
                </button>
              )}
              {onMove && index > 0 && (
                <button
                  type="button"
                  onClick={() => onMove(material.id, -1)}
                  aria-label={`${t('上移素材', 'Move material up')}: ${getMaterialTitle(material, language)}`}
                >
                  {t('上移', 'Move up')}
                </button>
              )}
              {onMove && index < materials.length - 1 && (
                <button
                  type="button"
                  onClick={() => onMove(material.id, 1)}
                  aria-label={`${t('下移素材', 'Move material down')}: ${getMaterialTitle(material, language)}`}
                >
                  {t('下移', 'Move down')}
                </button>
              )}
            </>
          )}
        </div>
      ))}
      {Array.from({ length: pendingUploads }, (_, index) => (
        <div
          key={`pending-${index}`}
          className="now-material-pending"
          role="status"
          aria-label={t('素材处理中', 'Processing attachment')}
        >
          …
        </div>
      ))}
      {onAddImage &&
        images.length > 0 &&
        images.length < 9 &&
        !materials.some((item) => item.type === 'video') &&
        !pendingUploads && (
          <button
            type="button"
            className="now-material-add"
            onClick={onAddImage}
            aria-label={t('添加图片', 'Add image')}
          >
            +
          </button>
        )}
      {activeIndex >= 0 && (
        <MaterialImageViewer
          language={language}
          index={activeIndex}
          count={images.length}
          opener={previousFocus}
          onChange={(index) => setViewing(images[index].id)}
          onClose={() => setViewing(null)}
        >
          <ResolvedPreview material={images[activeIndex]}>
            {(url) =>
              url ? <img src={url} alt={getMaterialAlt(images[activeIndex], language)} /> : null
            }
          </ResolvedPreview>
        </MaterialImageViewer>
      )}
    </div>
  );
};

const AudioPreview: React.FC<{ material: Material }> = ({ material }) => {
  const { language } = useAvatarLanguage();
  const audioRef = useRef<HTMLAudioElement>(null);
  return (
    <div className="now-audio-preview">
      <button
        type="button"
        className="now-audio-play-button"
        onClick={() => void audioRef.current?.play()}
      >
        {getAudioPlayLabel(language)}
      </button>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- user-recorded audio has no caption track */}
      <audio
        ref={audioRef}
        controls
        preload="metadata"
        src={material.url}
        data-mime-type={material.meta?.mime_type}
      />
    </div>
  );
};

const ResolvedPreview: React.FC<{
  material: Material;
  children: (url: string | undefined) => React.ReactNode;
}> = ({ material, children }) => {
  const url = useResolvedMediaUrl(
    material.type === 'image' || material.type === 'video' ? material : {},
  );
  return <>{children(url)}</>;
};
