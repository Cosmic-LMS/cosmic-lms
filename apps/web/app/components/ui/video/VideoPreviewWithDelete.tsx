'use client';

import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { VideoPlayer } from '../VideoPlayer';
import type { VideoMeta } from '@/app/api/video';

interface VideoPreviewWithDeleteProps {
  videoUrl: string;
  videoMeta?: VideoMeta;
  showDeleteButton: boolean;
  onDelete: () => void;
}

export function VideoPreviewWithDelete({
  videoUrl,
  videoMeta,
  showDeleteButton,
  onDelete,
}: VideoPreviewWithDeleteProps) {
  const t = useTranslations('editor');

  if (!videoUrl) return null;

  return (
    <div className="mt-4 relative group">
      <VideoPlayer
        src={videoUrl}
        poster={videoMeta?.poster}
        className="rounded-lg overflow-hidden"
      />

      {/* Delete button for hosted videos */}
      {showDeleteButton && (
        <button
          type="button"
          onClick={onDelete}
          className="absolute top-2 right-2 p-2 bg-red-500/80 hover:bg-red-500 rounded-lg text-white opacity-0 group-hover:opacity-100 transition-opacity"
          title={t('videoUpload.delete')}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
