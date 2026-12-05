import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { MIRA } from '../../world/cast';
import { openScene, type SceneOptions } from '../../world/scene';
import { characterSkills } from '../../world/skills';

export const AT = Date.parse('2026-12-03T19:20:00Z');

const data = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../public/data/${file}`, import.meta.url), 'utf8'));

const MASTERIES =
  data<Record<string, { skillTypeID: number; level: number }[][]>>('masteries.json');

type SkillLevel = ReturnType<typeof characterSkills>['skills'][number]['trained_skill_level'];

const GOLD_HULLS = ['Bantam', 'Badger', 'Tayra', 'Caldari Shuttle'];

function goldNeeds(): Map<number, SkillLevel> {
  const tree = data<{ ships: { typeID: number; name: string }[] }>('shipTree.json');
  const need = new Map<number, SkillLevel>();
  for (const ship of tree.ships.filter((s) => GOLD_HULLS.includes(s.name))) {
    for (const tier of MASTERIES[String(ship.typeID)] ?? []) {
      for (const row of tier)
        need.set(
          row.skillTypeID,
          Math.max(need.get(row.skillTypeID) ?? 0, row.level) as SkillLevel
        );
    }
  }
  return need;
}

export function miraSkills() {
  const base = characterSkills(MIRA.id);
  const need = goldNeeds();
  const SP_AT = [0, 250, 1415, 8000, 45255, 256000];
  const byId = new Map(base.skills.map((skill) => [skill.skill_id, skill]));
  for (const [skillId, level] of need) {
    const own = byId.get(skillId);
    if (own && own.trained_skill_level >= level) continue;
    const rank = own ? own.skillpoints_in_skill / SP_AT[own.trained_skill_level]! : 1;
    byId.set(skillId, {
      skill_id: skillId,
      trained_skill_level: level,
      active_skill_level: level,
      skillpoints_in_skill: Math.round(SP_AT[level]! * rank),
    });
  }
  const skills = [...byId.values()];
  return {
    ...base,
    skills,
    total_sp: skills.reduce((sum, skill) => sum + skill.skillpoints_in_skill, 0),
  };
}

async function installMira(page: Page): Promise<void> {
  await page.route(`https://esi.evetech.net/**/characters/${MIRA.id}/skills*`, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' },
      body: JSON.stringify(miraSkills()),
    });
  });
}

export async function openB21(
  page: Page,
  path: string,
  options: Omit<SceneOptions, 'active'> = {}
): Promise<void> {
  await openScene(page, path, { at: AT, active: 'mira', install: installMira }, options);
}
