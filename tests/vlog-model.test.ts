import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { validateTimeline } from '../server/services/vlog-model.js';
const clip = () => ({ itemId: randomUUID(), kind: 'photo', startSec: 0, seconds: 2, caption: '안녕', filter: 'none', frame: { fit: 'contain', bg: 'blur' } });
const timeline = () => ({ aspect: 'portrait', scenes: [{ kind: 'place', dayKey: `${randomUUID()}/2026-11-06`, placeKey: randomUUID(), seconds: 2, mode: 'sequence', transition: 'fade', clips: [clip()], caption: '', fontId: 'hand' }], totalSec: 2, itemCount: 1 });
test('render input accepts Korean captions and rejects unsafe/inconsistent timelines', () => {
  assert.equal(validateTimeline(timeline()).totalSec, 2);
  for (const mutate of [
    (t:any) => { t.scenes[0].clips[0].itemId = 'https://example.invalid/private'; },
    (t:any) => { t.scenes[0].clips[0].filter = 'none;movie=/etc/passwd'; },
    (t:any) => { t.scenes[0].fontId = '../../secret'; },
    (t:any) => { t.scenes[0].clips[0].frame.crop = {x: .9, y: 0, w: .5, h: 1}; },
    (t:any) => { t.scenes[0].clips[0].seconds = NaN; },
    (t:any) => { t.totalSec = 1; },
    (t:any) => { t.itemCount = 0; },
    (t:any) => { t.scenes[0].clips.push(t.scenes[0].clips[0]); },
    (t:any) => { t.scenes[0].captionPosition = 'outside'; },
    (t:any) => { t.scenes[0].mode = 'split'; t.scenes[0].template = {rects: [[0,0,1,1]]}; },
  ]) {
    const t = timeline(); mutate(t); assert.throws(() => validateTimeline(t), {code: 'INVALID_VLOG'});
  }
});
test('split cells must fit the frame and have equal durations', () => {
  const t:any=timeline(), s=t.scenes[0]; s.mode='split'; s.clips.push(clip()); s.template={rects:[[0,0,.5,1],[.5,0,.5,1]]}; t.itemCount=2;
  assert.equal(validateTimeline(t).itemCount,2);
  s.clips[1].seconds=1; assert.throws(()=>validateTimeline(t),{code:'INVALID_VLOG'});
  s.clips[1].seconds=2; s.template.rects[1][2]=1; assert.throws(()=>validateTimeline(t),{code:'INVALID_VLOG'});
});
test('caption limit counts composed emoji and Korean graphemes, matching the editor', () => {
  const t=timeline();t.scenes[0].caption='👨‍👩‍👧‍👦'.repeat(40);
  assert.equal(validateTimeline(t).itemCount,1);
  t.scenes[0].caption+='가';assert.throws(()=>validateTimeline(t),{code:'INVALID_VLOG'});
});

test('rendering advanced edits canonicalizes layouts and bounds text, icons, and title photos', () => {
  const data: any = timeline();
  const scene = data.scenes[0];
  const photo = scene.clips[0];
  scene.mode = 'split';
  scene.template = { id: 'p1-tilt', rects: [[12, 12, 12, 12]], rots: [999] };
  scene.transition = 'iris';
  photo.filter = 'sunset';
  scene.captionStyle = { fontId: 'quirkOrbit', color: 'mint', bg: 'white', anim: 'up', px: 48, x: .5, y: .8 };
  scene.captionLines = [{ text: '첫 자막', from: 0, to: 1 }, { text: '두 번째 자막', from: 1, to: 2 }];
  scene.stickers = [{ emoji: '☕', x: .5, y: .3, px: 120 }];
  data.scenes.unshift({ kind: 'title', dayKey: scene.dayKey, titleStyle: 'poster', titlePhotoId: photo.itemId, titleDate: '2026.11.06', titleWeekday: '금요일', seconds: 3, transition: 'none', fontId: 'gothic', clips: [], caption: '' });
  data.totalSec = 5;
  const validated = validateTimeline(data);
  assert.deepEqual(validated.scenes[1].template?.rots, [-3]);
  assert.equal(validated.scenes[0].titleWeekday, '금요일');
  assert.equal(validated.scenes[1].template?.rects[0][0], .1);
  for (const mutate of [
    (value: any) => { value.scenes[0].titlePhotoId = randomUUID(); },
    (value: any) => { value.scenes[0].endCard = true; },
    (value: any) => { value.scenes[0].titleWeekday = 'Monday'; },
    (value: any) => { value.scenes[1].captionStyle.px = 1000; },
    (value: any) => { value.scenes[1].captionLines[0].to = 3; },
    (value: any) => { value.scenes[1].stickers[0].emoji = 'NOT_A_STICKER'; },
  ]) {
    const invalid = structuredClone(data);
    mutate(invalid);
    assert.throws(() => validateTimeline(invalid), { code: 'INVALID_VLOG' });
  }
});
