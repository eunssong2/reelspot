import { one, tx } from '../core/db.js';
import { demand } from '../core/errors.js';

function requestLimit(value: string | undefined) {
  if (!value || !/^[1-9]\d*$/.test(value)) return undefined;
  const limit = Number(value);
  if (limit <= 2_147_483_647) return limit;
}

function confirmedResetAt() {
  const value = process.env.KAKAO_PLACES_RESET_CONFIRMED_AT;
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value))
    return null;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) ? time : null;
}

export const kakaoPlaceSearchQuota = {
  async reserve() {
    const daily = requestLimit(process.env.KAKAO_PLACES_DAILY_LIMIT);
    const monthly = requestLimit(process.env.KAKAO_PLACES_MONTHLY_LIMIT);
    demand(process.env.KAKAO_PLACES_FREE_QUOTA_CONFIRMED === 'true' && daily && monthly && daily <= monthly,
      'PLACE_SEARCH_NOT_ENABLED', 503);
    const resetAt = confirmedResetAt();
    await tx(async (db) => {
      const quota = await one(db, `SELECT *, CURRENT_DATE AS today,
        date_trunc('month', CURRENT_DATE)::date AS this_month, now() AS checked_at
        FROM kakao_place_search_quota WHERE singleton FOR UPDATE`);
      const { provider_blocked_at: blockedAt } = quota;
      demand(!blockedAt || (resetAt && resetAt > blockedAt && resetAt <= quota.checked_at),
        'PROVIDER_QUOTA_EXCEEDED', 429);
      const dayRequests = quota.day_start === quota.today ? quota.day_requests : 0;
      const monthRequests = quota.month_start === quota.this_month ? quota.month_requests : 0;
      demand(dayRequests < daily && monthRequests < monthly, 'PROVIDER_QUOTA_EXCEEDED', 429);
      await db.query(`UPDATE kakao_place_search_quota
        SET day_start=$1, day_requests=$2, month_start=$3, month_requests=$4 WHERE singleton`,
        [quota.today, dayRequests + 1, quota.this_month, monthRequests + 1]);
    });
  },
  async block() {
    await tx((db) => db.query('UPDATE kakao_place_search_quota SET provider_blocked_at=clock_timestamp() WHERE singleton'));
  },
};
