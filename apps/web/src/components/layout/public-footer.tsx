import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Brand } from '@/components/layout/brand';

export async function PublicFooter() {
  const t = await getTranslations('publicLayout');
  const groups = [
    {
      title: t('footerLearn'),
      links: [
        { href: '/courses', label: t('courses') },
        { href: '/directions', label: t('directions') },
        { href: '/teachers', label: t('teachers') },
      ],
    },
    {
      title: t('footerHelp'),
      links: [
        { href: '/faq', label: t('faq') },
        { href: '/verify', label: t('verify') },
        { href: '/cabinet/support/new', label: t('reportProblem') },
      ],
    },
    {
      title: t('footerAccount'),
      links: [
        { href: '/login', label: t('login') },
        { href: '/cabinet', label: t('cabinet') },
      ],
    },
  ];

  return (
    <footer className="bg-brand-navy border-brand-gold mt-auto border-t-4 text-[oklch(0.8_0.03_255)]">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Link href="/" className="block w-fit rounded-xl text-white">
            <Brand nameClassName="max-w-44" />
          </Link>
          <p className="max-w-xs text-sm leading-relaxed">{t('footerTagline')}</p>
        </div>
        {groups.map((g) => (
          <div key={g.title}>
            <h2 className="text-brand-gold mb-4 text-sm font-bold uppercase tracking-wider">
              {g.title}
            </h2>
            <ul className="space-y-2.5 text-sm">
              {g.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="transition-colors hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs">
        {t('copyright', { year: new Date().getFullYear() })}
      </div>
    </footer>
  );
}
