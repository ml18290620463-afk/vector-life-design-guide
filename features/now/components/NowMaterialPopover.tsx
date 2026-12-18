import React from 'react';
import { Image, Link as LinkIcon, Video } from 'lucide-react';
import { useAvatarLanguage } from '../../../hooks/useSharedLanguage';
import type { Material } from '../types/now';

interface NowMaterialPopoverProps {
  disabled: boolean;
  materials: Material[];
  onImage: () => void;
  onVideo: () => void;
  onLink: () => void;
}

export const NowMaterialPopover: React.FC<NowMaterialPopoverProps> = ({
  disabled,
  materials,
  onImage,
  onVideo,
  onLink,
}) => {
  const { t } = useAvatarLanguage();
  const hasVideo = materials.some((item) => item.type === 'video');
  const hasImage = materials.some((item) => item.type === 'image');
  return (
    <div className="now-material-popover" aria-label={t('素材类型', 'Attachment type')}>
      <button
        type="button"
        className="now-tool-button"
        disabled={disabled || hasVideo}
        aria-label={t('图片', 'Image')}
        title={
          hasVideo ? t('图片与视频不能同时上传', 'Images and videos cannot be combined') : undefined
        }
        onClick={onImage}
      >
        <Image size={19} aria-hidden="true" />
        <span>{t('图片', 'Image')}</span>
      </button>
      <button
        type="button"
        className="now-tool-button"
        disabled={disabled || hasImage}
        title={
          hasImage ? t('图片与视频不能同时上传', 'Images and videos cannot be combined') : undefined
        }
        aria-label={t('视频', 'Video')}
        onClick={onVideo}
      >
        <Video size={19} aria-hidden="true" />
        <span>{t('视频', 'Video')}</span>
      </button>
      <button
        type="button"
        className="now-tool-button"
        disabled={disabled}
        aria-label={t('链接', 'Link')}
        onClick={onLink}
      >
        <LinkIcon size={19} aria-hidden="true" />
        <span>{t('链接', 'Link')}</span>
      </button>
    </div>
  );
};
