const block = (...lines: string[][]) => lines.map((group) => group.join('\n')).join('\n\n');
const times = (n: number, module: string) => Array.from({ length: n }, () => module);

const FEROX_LOWS = times(3, 'Magnetic Field Stabilizer II');
const FEROX_MIDS = [
  '10MN Afterburner II',
  ...times(2, 'Large Shield Extender II'),
  ...times(2, 'Multispectrum Shield Hardener II'),
];
const FEROX_HIGHS = times(7, '250mm Railgun II');
const FEROX_RIGS = times(3, 'Medium Core Defense Field Extender I');

export const DOCTRINE_EFT: Record<string, string> = {
  'Ferox Railguns': block(
    ['[Ferox, Ferox Railguns]', 'Damage Control II', ...FEROX_LOWS],
    FEROX_MIDS,
    FEROX_HIGHS,
    FEROX_RIGS
  ),
  'Scimitar Shield': block(
    ['[Scimitar, Scimitar Shield]', 'Damage Control II'],
    ['10MN Afterburner II', ...times(2, 'Multispectrum Shield Hardener II')],
    times(4, 'Large Remote Shield Booster II')
  ),
  'Sabre Bubbles': block(
    ['[Sabre, Sabre Bubbles]', 'Damage Control II'],
    ['1MN Afterburner II', 'Medium Shield Extender II'],
    ['Interdiction Sphere Launcher I']
  ),
  'Vulture Links': block(
    ['[Vulture, Vulture Links]', 'Damage Control II'],
    ['10MN Afterburner II', 'Large Shield Extender II'],
    times(2, 'Shield Command Burst II')
  ),
};

export const PARTIAL_EFT: Record<string, string> = {
  'Ferox Railguns': block(
    ['[Ferox, Ferox cheap]', 'Damage Control II', ...FEROX_LOWS.slice(1)],
    FEROX_MIDS,
    FEROX_HIGHS,
    FEROX_RIGS.slice(1)
  ),
  'Scimitar Shield': block(
    ['[Scimitar, Scimi short]', 'Damage Control II'],
    ['10MN Afterburner II', ...times(2, 'Multispectrum Shield Hardener II')],
    times(3, 'Large Remote Shield Booster II')
  ),
};

export const OFF_DOCTRINE = {
  shipTypeId: 24698,
  eft: block(
    ['[Drake, Bring what you have]', 'Damage Control II'],
    ['10MN Afterburner II', 'Large Shield Extender II'],
    times(5, 'Heavy Missile Launcher II')
  ),
};
