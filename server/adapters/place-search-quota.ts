import { one, tx } from '../core/db.js';
import { demand } from '../core/errors.js';

function confirmedResetAt() {
  const value = process.env.KAKAO_PLACES_RESET_CONFIRMED_AT;
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value))
    return null;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) ? time : null;
}

export const kakaoPlaceSearchQuota = {
  async ensureAvailable() {
    const resetAt = confirmedResetAt();
    await tx(async (db) => {
      const { provider_blocked_at: blockedAt, checked_at: checkedAt } = await one(db,
        'SELECT provider_blocked_at, now() AS checked_at FROM kakao_place_search_quota WHERE singleton');
      demand(!blockedAt || (resetAt && resetAt > blockedAt && resetAt <= checkedAt),
        'PROVIDER_QUOTA_EXCEEDED', 429);
    });
  },
  async block() {
    await tx((db) => db.query('UPDATE kakao_place_search_quota SET provider_blocked_at=clock_timestamp() WHERE singleton'));
  },
};
