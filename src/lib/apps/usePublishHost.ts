import { useSyncExternalStore } from 'react';
import { publishHost } from './publish';

const noop = () => () => {};
/** The website's address for sites people put online. Same text on the server and the first paint, then the real host. */
export function usePublishHost(): string {
  return useSyncExternalStore(noop, publishHost, () => process.env.NEXT_PUBLIC_PUBLISH_HOST ?? 'jackai.si');
}
