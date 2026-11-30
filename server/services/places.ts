import { searchPlaces } from '../adapters/places.js';
import type { Actor } from '../core/context.js';
import { hash } from '../core/crypto.js';
import { one, tx, type DB } from '../core/db.js';
import { demand } from '../core/errors.js';
import { text } from '../core/policy.js';
import { groupAccess } from './access.js';

export async function searchGroupPlaces(actor: Actor, query: Record<string, any>) {
  async function authorize(db: DB) {
    const user = await one(db, 'SELECT status FROM users WHERE id=$1 FOR UPDATE', [actor.id]);
    demand(user?.status === 'active', 'ACCESS_REVOKED', 403);
    await groupAccess({ db, actor }, query.groupId);
  }
  await tx(authorize);
  const keyword = text(query.query ?? '', 100, !['restaurant', 'cafe', 'lodging', 'tourism'].includes(query.category));
  // Provider calls and quota reservations must not run again on a serializable transaction retry.
  const result = await searchPlaces({ ...query, query: keyword });
  return tx(async (db) => {
    await authorize(db);
    for (const place of result.places) {
      const existing = await one(db, 'SELECT 1 FROM places WHERE group_id=$1 AND provider=$2 AND provider_place_id=$3',
        [query.groupId, result.provider, place.id]);
      if (!existing) await db.query(
        'INSERT INTO places(group_id,provider,provider_place_id,name,address,latitude,longitude,normalized_fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        [query.groupId, result.provider, place.id, place.name, place.address, place.lat, place.lng, hash(`${result.provider}:${place.id}`)],
      );
    }
    return result;
  });
}
