import { guarded } from '@/app/routeChunks';

export const loadCommandPalette = () => guarded(() => import('./CommandPalette'));
