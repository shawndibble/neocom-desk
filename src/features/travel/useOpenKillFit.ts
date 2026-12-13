import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Fitting } from '@/engine/fittings/types';
import { fittingEditLocationFor } from '@/features/fittings/fittingEditLink';

export function useOpenKillFit() {
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  async function open(fitting: Fitting) {
    setFailed(false);
    const to = await fittingEditLocationFor(fitting);
    if (to) navigate(to);
    else setFailed(true);
  }
  return { open, failed };
}
