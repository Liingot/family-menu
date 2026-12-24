import { handleApiRequest } from '../../server/router.js';

export function onRequest(context) {
  return handleApiRequest(context);
}
