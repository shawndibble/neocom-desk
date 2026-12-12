import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { sharedPopTitle } from '@/features/character/calendarSharedPops';
import { loadSharedPopsRead } from '@/features/character/calendarSharedPopsRead';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { dismissStartPop, linkStartPop, useStartPopLinks, type StartPopLink } from './startPopLink';
import type { InfoSurvey } from './SurveyInfoPanel';
import { dismissPopLink, useDismissedPopLinks } from './surveyPref';
import { usePopLinkPrompt, type PopLinkOption } from './usePopLinkPrompt';

interface PromptProps {
  survey: InfoSurvey;
  characterId: number;
  oreNames: readonly string[];
  onStored: () => void;
}

const rowClassName = 'mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm';

export function SurveyPopLinkPrompt({ moon, ...props }: PromptProps & { moon: boolean }) {
  const start = useStartPopLinks((s) => s.bySurvey[props.survey.id]);
  if (start?.status === 'taken' || start?.status === 'replaceFailed') {
    return (
      <ReplacePopScanPrompt
        link={start}
        surveyId={props.survey.id}
        characterId={props.characterId}
      />
    );
  }
  if (start && start.status !== 'fallback') return null;
  return moon ? <CandidatePopPrompt {...props} /> : null;
}

function ReplacePopScanPrompt({
  link,
  surveyId,
  characterId,
}: {
  link: StartPopLink;
  surveyId: string;
  characterId: number;
}) {
  const { t } = useTranslation();
  const loader = useCallback(() => loadSharedPopsRead(Date.now()), []);
  const load = useKeyedLoad(link.popId, loader);
  if (load.status === 'loading') return null;
  const entry =
    load.status === 'ready' ? load.data.entries?.find((e) => e.pop.id === link.popId) : undefined;
  return (
    <div className={rowClassName}>
      <span>
        {entry
          ? t('survey.popLink.replacePrompt', {
              title: sharedPopTitle(entry),
              corp: entry.corporation.name,
            })
          : t('survey.popLink.replacePromptUnnamed')}
      </span>
      <Button size="sm" variant="accent" onClick={() => void dismissStartPop(surveyId)}>
        {t('survey.popLink.dismiss')}
      </Button>
      <Button
        size="sm"
        onClick={() => void linkStartPop(link.popId, surveyId, characterId, { replace: true })}
      >
        {t('survey.popLink.assign')}
      </Button>
      {link.status === 'replaceFailed' && <InlineError>{t('survey.popLink.failed')}</InlineError>}
    </div>
  );
}

function CandidatePopPrompt({ survey, characterId, oreNames, onStored }: PromptProps) {
  const surveyId = survey.id;
  const { t } = useTranslation();
  const hydrated = useHydratedStore(useDismissedPopLinks);
  const dismissed = useDismissedPopLinks((s) => s.value);
  const setDismissed = useDismissedPopLinks((s) => s.setValue);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const prompt = usePopLinkPrompt({
    survey,
    characterId,
    oreNames,
    enabled: hydrated && !dismissed.includes(surveyId),
    onStored,
  });
  if (!prompt || prompt.options.length === 0) return null;

  const { options } = prompt;
  const target: PopLinkOption | undefined = prompt.strong ?? options.find((o) => o.id === picked);
  const submit = async () => {
    if (!target) return;
    setBusy(true);
    try {
      await prompt.link(target);
    } finally {
      setBusy(false);
    }
  };
  const label = (o: PopLinkOption) =>
    t('survey.popLink.option', { title: o.title, corp: o.corporation });

  return (
    <div className={rowClassName}>
      {prompt.strong ? (
        <span>
          {t('survey.popLink.prompt', {
            title: prompt.strong.title,
            corp: prompt.strong.corporation,
          })}
        </span>
      ) : (
        <>
          <span>{t('survey.popLink.pickPrompt')}</span>
          <Select value={picked ?? undefined} onValueChange={setPicked}>
            <SelectTrigger aria-label={t('survey.popLink.pick')} size="sm" className="min-w-0">
              <SelectValue placeholder={t('survey.popLink.pick')} />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {label(o)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      )}
      <Button size="sm" variant="accent" disabled={!target || busy} onClick={() => void submit()}>
        {t('survey.popLink.link')}
      </Button>
      <Button size="sm" onClick={() => void setDismissed(dismissPopLink(dismissed, surveyId))}>
        {t(prompt.strong ? 'survey.popLink.notThisOne' : 'survey.popLink.notThese')}
      </Button>
      {prompt.linkFailed && <InlineError>{t('survey.popLink.failed')}</InlineError>}
    </div>
  );
}
