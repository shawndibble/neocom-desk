import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuGroup, MenuHint, MenuItem, Toast } from '@/components/ui';
import { colonyTemplate, colonyTemplateJson } from '@/engine/pi/colonyTemplate';
import type { CharacterPlanet, CharacterPlanetDetail } from '@/esi/endpoints';
import { writeToClipboard } from '@/lib/clipboard';
import { slugifyForFilename } from '@/lib/csv';
import { downloadTextFile } from '@/lib/download';
import type { PiData } from '@/sde/types';
import { PLANET_TYPE_ID } from '../planetTypeIcons';

export function colonyTemplateFile({
  planet,
  detail,
  pi,
  radiusKm,
  name,
}: {
  planet: CharacterPlanet;
  detail: CharacterPlanetDetail;
  pi: PiData;
  radiusKm: number | null;
  name: string;
}): string | null {
  const template = colonyTemplate(detail, pi, {
    comment: name,
    commandCenterLevel: planet.upgrade_level,
    radiusKm,
    planetTypeId: PLANET_TYPE_ID[planet.planet_type],
  });
  return template && colonyTemplateJson(template);
}

export function downloadColonyTemplate(name: string, json: string) {
  downloadTextFile(`${slugifyForFilename(name)}.json`, json, 'application/json');
}

export function useColonyTemplate({
  planet,
  detail,
  pi,
  radiusKm,
  productName,
}: {
  planet: CharacterPlanet;
  detail: CharacterPlanetDetail | null;
  pi: PiData | null;
  radiusKm: number | null;
  productName: string | null;
}) {
  const { t } = useTranslation();
  const hintId = useId();
  const [copy, setCopy] = useState<{ failed: boolean; count: number } | null>(null);
  const name = t('piColonies.template.name', {
    product: productName ?? t(`pi.planetType.${planet.planet_type}`),
    level: planet.upgrade_level,
  });
  const json = detail && pi ? colonyTemplateFile({ planet, detail, pi, radiusKm, name }) : null;
  const report = (failed: boolean) =>
    setCopy((prev) => ({ failed, count: (prev?.count ?? 0) + 1 }));

  const menuGroup = json && (
    <MenuGroup id="copy">
      <MenuItem
        aria-describedby={hintId}
        onSelect={() =>
          void writeToClipboard(json).then(
            () => report(false),
            () => report(true)
          )
        }
      >
        {t('piColonies.template.copy')}
      </MenuItem>
      <MenuItem aria-describedby={hintId} onSelect={() => downloadColonyTemplate(name, json)}>
        {t('piColonies.template.download')}
      </MenuItem>
      <MenuHint id={hintId}>{t('piColonies.template.hint')}</MenuHint>
    </MenuGroup>
  );

  const toast = copy && (
    <Toast
      message={t(copy.failed ? 'piColonies.template.copyFailed' : 'piColonies.template.copied')}
      instance={copy.count}
      tone={copy.failed ? 'danger' : undefined}
      onClose={() => setCopy(null)}
    />
  );

  return { menuGroup, toast };
}
