// Solo Marco's cloud: the Marco Supabase project, but only its solo_* tables and the solo-nudges function.
// Empty = no cloud yet: the app works fully on this phone, only nudges are off.
// The anon/publishable key is public by design; never put a service or secret key here.
export const CLOUD = {
  url: 'https://tuzpclofiakkoyxuteae.supabase.co',
  key: 'sb_publishable_ySLoZW8tMNbtflEjxf09qQ_UJjl1_qt',   // public by design (same as the Marco app)
};
export const FN = CLOUD.url ? `${CLOUD.url}/functions/v1/solo-nudges` : '';
export const FN_BACKUP = CLOUD.url ? `${CLOUD.url}/functions/v1/solo-backup` : '';
export const FN_CHAT = CLOUD.url ? `${CLOUD.url}/functions/v1/solo-chat` : '';
