import { selectedPlaces, type StepCtx } from './ctx';
import {
  buildTimeline, defaultSetting, draftProblem, limitProblem, resolveMedia,
  type VlogDay, type VlogDraft,
} from './model';

const RECORDS_PER_PLACE = 5;

export function quickBuild(original: VlogDraft, days: VlogDay[]) {
  const places = selectedPlaces(original, days);
  const draft: VlogDraft = {
    ...original,
    placeKeys: { ...original.placeKeys },
    mediaIds: { ...original.mediaIds },
    settings: { ...original.settings },
    dayTitleCard: { ...original.dayTitleCard },
    transition: original.transition ?? 'fade',
    motion: original.motion ?? 'zoomIn',
    endCard: original.endCard ?? true,
  };
  for (const key of draft.dayKeys) draft.dayTitleCard![key] ??= true;
  let skipped = 0;
  for (const { place } of places) {
    const setting = draft.settings[place.key] ?? defaultSetting();
    draft.settings[place.key] = { ...setting, done: true };
    if ((original.mediaIds[place.key] ?? []).length) continue;
    const ids: string[] = [];
    for (const media of place.media) {
      if (ids.length === RECORDS_PER_PLACE) break;
      draft.mediaIds[place.key] = [...ids, media.item.id];
      if (limitProblem(buildTimeline(draft, { days }))) skipped++;
      else ids.push(media.item.id);
    }
    draft.mediaIds[place.key] = ids;
  }
  for (const dayKey of draft.dayKeys) {
    draft.placeKeys[dayKey] = (draft.placeKeys[dayKey] ?? []).filter((key) => draft.mediaIds[key]?.length > 0);
  }
  draft.dayKeys = draft.dayKeys.filter((key) => draft.placeKeys[key].length > 0);
  return { draft, skipped };
}

export function runQuickBuild(ctx: StepCtx) {
  const livePlaces = selectedPlaces(ctx.draft, ctx.days);
  const pickedCount = ctx.draft.dayKeys.reduce((sum, dayKey) => sum + (ctx.draft.placeKeys[dayKey]?.length ?? 0), 0);
  if (livePlaces.length !== pickedCount || livePlaces.some(({ place }) => resolveMedia(ctx.draft, place).missing)) {
    return ctx.toast('삭제된 기록을 다시 선택해 주세요.');
  }
  const { draft, skipped } = quickBuild(ctx.draft, ctx.days);
  const problem = draftProblem(draft, ctx.days);
  if (problem) return ctx.toast(problem);
  ctx.update(() => draft);
  if (skipped) ctx.toast(`길이·개수 한도 때문에 ${skipped}개는 담지 못했어요`);
  ctx.go({ step: 'generate' });
}
