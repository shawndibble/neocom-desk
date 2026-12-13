import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { encodeFittingShare } from '@/engine/fittings/fittingShare';
import { fittingToShareInput } from '@/engine/fittings/shareMapper';
import type { Fitting } from '@/engine/fittings/types';
import { fittingEditLocation } from '@/features/fittings/fittingRoutes';

export function useOpenKillFit() {
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  async function open(fitting: Fitting) {
    setFailed(false);
    try {
      const encoded = await encodeFittingShare(fittingToShareInput(fitting));
      if (encoded.ok) navigate(fittingEditLocation(encoded.payload));
      else setFailed(true);
    } catch {
      setFailed(true);
    }
  }
  return { open, failed };
}
