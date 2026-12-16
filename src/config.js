// Solo Marco's own cloud (a separate Supabase project, never Eytan's Marco cloud).
// Empty = no cloud yet: the app works fully on this phone, only nudges are off.
// The anon/publishable key is public by design; never put a service or secret key here.
export const CLOUD = {
  url: '',   // e.g. https://xxxx.supabase.co
  key: '',   // the project's publishable (anon) key
};
export const FN = CLOUD.url ? `${CLOUD.url}/functions/v1/nudges` : '';
