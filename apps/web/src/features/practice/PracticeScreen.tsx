'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { learningApi } from '@/lib/api/learning';
import type { PracticeResult } from '@/lib/api/learning-types';
import { cabinetRoutes, qk } from '../cabinet/routes';
import { BackLink, IconTile, Pill, QueryBoundary, useErrorMessage } from '../cabinet/ui';
import { PracticePlayer } from './PracticePlayer';
import { PracticeResultView } from './PracticeResultView';

export function PracticeScreen({
  courseId,
  practiceId,
  ...owner
}: {
  courseId: string;
  practiceId: string;
  /** The test the practice belongs to: of a lesson or of a module. */
} & ({ lessonId: string } | { moduleId: string })) {
  const t = useTranslations('practice');
  const isModuleTest = 'moduleId' in owner;
  const ownerKey = isModuleTest ? qk.moduleTest(owner.moduleId) : qk.lesson(owner.lessonId);
  const backHref = isModuleTest
    ? cabinetRoutes.moduleTest(courseId, owner.moduleId)
    : cabinetRoutes.lesson(courseId, owner.lessonId);
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: qk.practice(practiceId),
    queryFn: () => learningApi.practice(practiceId),
  });
  const [result, setResult] = useState<PracticeResult | null>(null);
  const [round, setRound] = useState(0);

  const submit = useMutation({
    mutationFn: (answers: Parameters<typeof learningApi.submitPractice>[1]) =>
      learningApi.submitPractice(practiceId, answers),
    onSuccess: (res) => {
      setResult(res);
      window.scrollTo?.({ top: 0 });
      void queryClient.invalidateQueries({ queryKey: ownerKey });
      void queryClient.invalidateQueries({ queryKey: qk.course(courseId) });
      void queryClient.invalidateQueries({ queryKey: qk.dashboard });
      // After the last try the test is closed, so loading it again now would hide the result.
      void queryClient.invalidateQueries({
        queryKey: qk.practice(practiceId),
        refetchType: res.mustRewatch ? 'none' : 'active',
      });
      if (res.mustRewatch) void queryClient.invalidateQueries({ queryKey: ['me', 'lesson'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href={backHref}>{isModuleTest ? t('backToTest') : t('back')}</BackLink>
      <QueryBoundary query={query}>
        {(practice) => (
          <div className="space-y-6">
            <header className="flex items-start gap-4">
              <IconTile icon={ClipboardList} size="lg" className="hidden sm:flex" />
              <div className="min-w-0 flex-1 space-y-2">
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {practice.title}
                </h1>
                {practice.description ? (
                  <p className="text-muted-foreground">{practice.description}</p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {practice.attempts.length > 0 ? (
                    <Pill icon={RotateCcw}>
                      {t('attempts', { count: practice.attempts.length })}
                    </Pill>
                  ) : null}
                  {practice.triesLeft !== null && !result ? (
                    <Pill tone={practice.triesLeft === 1 ? 'warning' : 'primary'}>
                      {t('triesLeft', { count: practice.triesLeft })}
                    </Pill>
                  ) : null}
                </div>
              </div>
            </header>
            {result ? (
              <PracticeResultView
                result={result}
                questions={practice.questions}
                passScore={practice.passScore}
                actions={
                  <>
                    {result.mustRewatch ? null : (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setResult(null);
                          setRound((r) => r + 1);
                        }}
                      >
                        {t('result.retry')}
                      </Button>
                    )}
                    <Button asChild>
                      <Link href={backHref}>
                        {isModuleTest ? t('backToTest') : t('result.backToLesson')}
                      </Link>
                    </Button>
                  </>
                }
              />
            ) : (
              <PracticePlayer
                key={round}
                questions={practice.questions}
                submitting={submit.isPending}
                onSubmit={(answers) => submit.mutate(answers)}
              />
            )}
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}
