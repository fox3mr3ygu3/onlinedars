'use client';

import { DocumentState } from '@onlinedars/shared';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { getVideoStatus } from '@/lib/api/media';
import { useMediaSession } from './use-media-session';
import type { VideoSource } from './video-prefs';
import { VideoPlayer } from './VideoPlayer';

/** How often to ask for new qualities while the server is still making them. */
const POLL_MS = 60_000;

/**
 * Player for an uploaded (private) lesson video. The stream URL only works with the httpOnly
 * media cookie, which the server checks on every request; this component sets and renews it.
 * If a request fails (cookie expired while the tab slept), it renews the cookie once and
 * resumes from the same second. A quality that still fails is left out and another one plays.
 */
export function ProtectedVideo({ src, title }: { src: string; title?: string | null }) {
  const t = useTranslations('lesson');
  const { status, renew } = useMediaSession(true);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [broken, setBroken] = useState<string[]>([]);
  const [resumeAt, setResumeAt] = useState(0);
  const video = useQuery({
    queryKey: ['video-status', src],
    queryFn: () => getVideoStatus(src),
    enabled: status !== 'pending',
    retry: false,
    staleTime: POLL_MS,
    refetchOnWindowFocus: false,
    refetchInterval: (q) => (q.state.data?.state === DocumentState.PREPARING ? POLL_MS : false),
  });

  const copies = [...(video.data?.qualities ?? [])].reverse();
  const sources: VideoSource[] = [
    { src, quality: video.data?.source ?? null },
    ...copies.map((quality) => ({ src: `${src}?q=${quality}`, quality })),
  ].filter((s) => !broken.includes(s.src));

  const onError = async (at: number, source: VideoSource) => {
    setResumeAt(at);
    if (attempt === 0) {
      await renew();
    } else if (sources.length > 1) {
      setBroken((b) => [...b, source.src]);
    } else {
      setFailed(true);
      return;
    }
    setAttempt((n) => n + 1);
  };

  // Waits for the list: starting with the large file and then switching would cost data.
  if (status === 'pending' || video.isPending) {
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
    <VideoPlayer
      // A new key re-creates the element, so the browser requests the video with the new cookie.
      key={attempt}
      sources={sources}
      title={title}
      preparing={video.data?.state === DocumentState.PREPARING}
      startAt={resumeAt}
      onError={(at, source) => void onError(at, source)}
      testId="protected-video"
    />
  );
}
