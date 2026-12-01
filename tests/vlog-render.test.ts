import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderTimeline } from '../server/worker/vlog-render.js';
import { validateTimeline } from '../server/services/vlog-model.js';
import { tool } from '../server/worker/media.js';
import { titleStyles } from '../server/services/vlog-appearance.js';

test('chained transitions retain the full video and audio, fonts, emoji and crop in both orientations', {skip:process.env.MEDIA_TESTS!=='1',timeout:120000}, async(t)=>{
  const dir=await mkdtemp(join(tmpdir(),'vlog-render-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const photo=join(dir,'photo.jpg'), video=join(dir,'video.mp4');
  await tool('convert',['-size','160x120','xc:blue',photo]);
  await tool('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=red:s=160x120:r=30','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','1','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',video]);
  const sources:Record<string,{path:string;kind:string}>={},scenes:any[]=[];
  for(const [i,transition] of ['none','fade','slide','zoom'].entries()){
    const id=randomUUID(),kind=i%2?'video':'photo';sources[id]={path:kind==='photo'?photo:video,kind};
    scenes.push({kind:'place',dayKey:'s/2026-11-06',placeKey:randomUUID(),seconds:1,mode:'sequence',transition,
      clips:[{itemId:id,kind,startSec:0,seconds:1,caption:'우리의 하루 🌼 <친구> & 가족',filter:['none','bright','gray','dark'][i],frame:{fit:i===3?'fill':'contain',bg:['black','white','blur','black'][i],crop:i===2?{x:.1,y:.1,w:.8,h:.8}:undefined}}],
      caption:'',fontId:['gothic','round','hand','gothic'][i],captionPosition:['top','center','bottom','top'][i]});
  }
  for(const aspect of ['portrait','landscape'] as const){
    const timeline=validateTimeline({aspect,scenes,itemCount:4,totalSec:4});
    const output=await renderTimeline(timeline,sources,join(dir,aspect),async()=>{},async()=>false);
    const probe=JSON.parse(await tool('ffprobe',['-v','error','-show_streams','-of','json',output]));
    const v=probe.streams.find((s:any)=>s.codec_type==='video'),a=probe.streams.find((s:any)=>s.codec_type==='audio');
    assert.equal(v.width,aspect==='portrait'?1080:1920);assert.equal(v.r_frame_rate,'30/1');
    // Container duration alone can hide a truncated video track behind a longer audio track.
    assert.ok(Math.abs(Number(v.duration)-4)<.05,JSON.stringify(v));
    assert.ok(Math.abs(Number(a.duration)-4)<.05,JSON.stringify(a));
    const last=join(dir,`${aspect}-last.png`);
    await tool('ffmpeg',['-v','error','-y','-ss','3.8','-i',output,'-frames:v','1',last]);
    assert.ok((await stat(last)).size>100);
  }
  const long=validateTimeline({aspect:'portrait',scenes:[{...scenes[0],seconds:10,clips:[{...scenes[0].clips[0],seconds:10}]}],itemCount:1,totalSec:10});
  const started=Date.now();
  await assert.rejects(renderTimeline(long,sources,join(dir,'cancelled'),async()=>{},async()=>Date.now()-started>50));
  assert.ok(Date.now()-started<10000,'cancellation must terminate active encoding');
});

test('renders a rotated polaroid, timed captions, emoji and all expanded transitions to MP4', { skip: process.env.MEDIA_TESTS !== '1', timeout: 180000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'vlog-expanded-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const photo = join(dir, 'photo.jpg');
  await tool('convert', ['-size', '96x120', 'xc:cornflowerblue', photo]);
  const presets = ['fade', 'slideUp', 'zoomOut', 'flash', 'dip', 'blur', 'spin', 'pop', 'wipe', 'iris'];
  const sources: Record<string, { path: string; kind: string }> = {};
  const scenes = presets.map((transition, i) => {
    const itemId = randomUUID();
    sources[itemId] = { path: photo, kind: 'photo' };
    return {
      kind: 'place', dayKey: 'test-day', placeKey: randomUUID(), seconds: .6, mode: 'split', transition,
      template: { id: 'p1-tilt' }, fontId: 'gothicTitle', caption: '',
      clips: [{ itemId, kind: 'photo', startSec: 0, seconds: .6, caption: '',
        filter: ['warm','cool','film','vintage','vivid','fade','cinema','noir','dream','sunset'][i], frame: { fit: 'fill', bg: 'black' } }],
      ...(i === 0 ? {
        captionStyle: { fontId: 'gothicTitle', color: 'mint', bg: 'white', anim: 'pop', px: 83, x: .5, y: .67 },
        captionLines: [{ text: '오늘의 기록', from: 0, to: .3 }, { text: '두 번째', from: .3, to: .6 }],
        stickers: [{ emoji: '☕', px: 124, x: .37, y: .35 }],
        placeText: '산책', placeLabel: { pos: 'top', bg: 'dim', pin: true, anim: 'up', onlyAtStart: true },
      } : {}),
    };
  });
  const timeline = validateTimeline({ aspect: 'landscape', scenes: [
    { kind: 'title', dayKey: 'test-day', seconds: 3, transition: 'none', clips: [], caption: '', fontId: 'gothic', titleStyle: 'poster', titlePhotoId: scenes[0].clips[0].itemId, titleText: '포스터' },
    ...scenes,
  ], itemCount: scenes.length, totalSec: 9 });
  const output = await renderTimeline(timeline, sources, join(dir, 'render'), async () => {}, async () => false);
  const probe = JSON.parse(await tool('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', output]));
  assert.equal(probe.streams[0].width, 1920);
  assert.ok(Math.abs(Number(probe.streams[0].duration) - 9) < .06);
});

test('a sticker stays visible in the encoded MP4 instead of depending on server emoji fonts', { skip: process.env.MEDIA_TESTS !== '1', timeout: 60000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'vlog-sticker-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const photo = join(dir, 'black.jpg');
  await tool('convert', ['-size', '96x160', 'xc:black', photo]);
  const itemId = randomUUID();
  const timeline = validateTimeline({ aspect: 'portrait', itemCount: 1, totalSec: .5, scenes: [{
    kind: 'place', dayKey: 'example', seconds: .5, placeKey: randomUUID(), mode: 'sequence', transition: 'none', fontId: 'gothic', caption: '',
    clips: [{ itemId, kind: 'photo', startSec: 0, seconds: .5, caption: '', filter: 'none', frame: { fit: 'fill', bg: 'black' },
      stickers: [{ emoji: '✨', x: .5, y: .5, px: 120 }] }],
  }] });
  const output = await renderTimeline(timeline, { [itemId]: { path: photo, kind: 'photo' } }, join(dir, 'render'), async () => {}, async () => false);
  const region = join(dir, 'center.png');
  await tool('ffmpeg', ['-v', 'error', '-y', '-ss', '0.2', '-i', output, '-vf', 'crop=140:140:470:890', '-frames:v', '1', region]);
  const light = Number(await tool('convert', [region, '-colorspace', 'gray', '-format', '%[fx:mean]', 'info:']));
  assert.ok(light > .08, `The center of the render should contain a visible sticker (luma ${light})`);
});

test('all title styles render and a short place label fades before the scene ends', { skip: process.env.MEDIA_TESTS !== '1', timeout: 120000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'vlog-title-label-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const photo = join(dir, 'black.jpg');
  await tool('convert', ['-size', '96x160', 'xc:black', photo]);
  const itemId = randomUUID();
  const titleScenes = titleStyles.map(({ id: titleStyle }) => ({
    kind: 'title', dayKey: 'test', seconds: 1, transition: 'none', fontId: 'gothic', caption: '', clips: [],
    titleStyle, titleText: '우리의 하루', titleWeekday: '금요일', titleDate: '2026.11.06', titleDay: 1,
  }));
  const timeline = validateTimeline({ aspect: 'portrait', itemCount: 1, totalSec: titleScenes.length + 1, scenes: [...titleScenes, {
    kind: 'place', dayKey: 'test', seconds: 1, placeKey: randomUUID(), mode: 'sequence', transition: 'none', fontId: 'system', caption: '',
    placeText: '장소 이름', placeLabel: { onlyAtStart: true, anim: 'none', pos: 'top', bg: 'white', pin: false },
    clips: [{ itemId, kind: 'photo', startSec: 0, seconds: 1, caption: '', filter: 'none', frame: { fit: 'fill', bg: 'black' } }],
  }] });
  const render = join(dir, 'render');
  const video = await renderTimeline(timeline, { [itemId]: { path: photo, kind: 'photo' } }, render, async () => {}, async () => false);
  const titles = await Promise.all(titleStyles.map((_, i) => readFile(join(render, `overlay-${i}-2.svg`), 'utf8')));
  assert.equal(new Set(titles).size, titleStyles.length);
  assert.match(titles[titleStyles.findIndex(({ id }) => id === 'frame')], /금요일/);
  assert.match(titles[titleStyles.findIndex(({ id }) => id === 'daynum')], /DAY 1/);
  async function labelBrightness(time: number) {
    const png = join(dir, `label-${time}.png`);
    await tool('ffmpeg', ['-v', 'error', '-y', '-ss', String(titleStyles.length + time), '-i', video, '-vf', 'crop=180:40:450:116', '-frames:v', '1', png]);
    return Number(await tool('convert', [png, '-colorspace', 'gray', '-format', '%[fx:mean]', 'info:']));
  }
  const [early, late] = await Promise.all([labelBrightness(.2), labelBrightness(.9)]);
  assert.ok(early > .6 && late < early * .5, `Label luma should fade in the last 0.4 seconds: ${early} → ${late}`);
});
