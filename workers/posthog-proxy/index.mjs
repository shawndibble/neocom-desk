import { handleRequest } from './posthogProxy.mjs';

export default {
  fetch: (request) => handleRequest(request),
};
