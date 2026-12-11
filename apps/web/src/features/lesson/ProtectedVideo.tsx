'use client';

import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { useMediaSession } from './use-media-session';

/**
 * Player for an uploaded (private) lesson video. The stream URL only works with the httpOnly
 * media cookie, which the server checks on every request; this component sets and renews it.
 * If a request fails (cookie expired while the tab slept), it renews the cookie once and
 * resumes from the same second.
 */
export function ProtectedVideo({ src, title }: { src: string; title?: string | null }) {
  const t = useTranslations('lesson');
  const { status, renew } = useMediaSession(true);
  const video = useRef<HTMLVideoElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const resumeAt = useRef(0);

  const onError = async () => {
    if (attempt >= 1) {
      setFailed(true);
      return;
    }
    resumeAt.current = video.current?.currentTime ?? 0;
    await renew();
    setAttempt((n) => n + 1);
  };

  if (status === 'pending') {
    return (
      <div
        className="text-muted-foreground flex size-full items-center justify-center"
        role="status"
        aria-label={t('videoLoading')}
      >
        <Loader2 className="size-6 animate-spin" aria-hidden />
      </div>
    );
  }
  if (failed) {
    return (
      <div className="flex size-full items-center justify-center p-4 text-center text-sm text-white">
        {t('videoForbidden')}
      </div>
    );
  }
  return (
    <video
      // A new key re-creates the element, so the browser requests the video with the new cookie.
      key={attempt}
      ref={video}
      src={src}
      title={title ?? undefined}
      controls
      preload="metadata"
      playsInline
      controlsList="nodownload"
      onContextMenu={(e) => e.preventDefault()}
      onLoadedMetadata={() => {
        if (resumeAt.current > 0 && video.current) video.current.currentTime = resumeAt.current;
      }}
      onError={() => void onError()}
      className="size-full"
      data-testid="protected-video"
    >
      {t('videoUnsupported')}
    </video>
  );
}
