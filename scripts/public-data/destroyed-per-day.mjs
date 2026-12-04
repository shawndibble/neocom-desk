import { runPublicDestroyedPerDay } from '../../functions/lib/publicDataDestroyedPerDay.js';

await runPublicDestroyedPerDay(process.env);
