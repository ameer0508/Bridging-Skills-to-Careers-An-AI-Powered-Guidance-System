import { useQuery } from '@tanstack/react-query';
import { PROFILE_KEY, RECORD_KEY, userApi, type MeProfile, type UserRecord } from './userApi';

/** GET /users/me, cached with the profile pages under ['userProfile']. */
export const useProfile = () => useQuery<MeProfile>({ queryKey: PROFILE_KEY, queryFn: userApi.me, staleTime: 30_000 });

/** GET /users/me/record. Null when the server does not offer it yet. */
export const useUserRecord = (enabled = true) =>
  useQuery<UserRecord | null>({ queryKey: RECORD_KEY, queryFn: userApi.record, enabled, staleTime: 30_000, retry: false });
