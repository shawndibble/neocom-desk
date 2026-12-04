import { handleRequest } from './fittingPreview.mjs';

export default {
  fetch: (request) => handleRequest(request),
};
