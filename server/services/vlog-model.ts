import { demand } from '../core/errors.js';
import { animations, backgrounds, captionColors, filterGraphs, layouts, stickers, titleStyles, transitions,
  type CaptionLine, type CaptionStyle, type PlaceLabel, type Sticker } from './vlog-appearance.js';
import { fontFamilies } from './vlog-fonts.js';
const photoMotions = ['none', 'zoomIn', 'zoomOut', 'panLeft', 'panRight', 'panUp', 'panDown'] as const;
export type Clip = { itemId: string; kind: 'photo'|'video'; startSec: number; seconds: number; speed?: number; motion?: (typeof photoMotions)[number]; caption: string; captionLines?: CaptionLine[]; stickers?: Sticker[]; filter: string; frame: { fit: string; bg: string; crop?: {x:number;y:number;w:number;h:number} } };
export type Layout = { id?: string; rects: number[][]; rots?: readonly number[]; look?: 'polaroid' | 'card'; bg?: string };
export type Scene = {
 kind: 'title'|'place'; dayKey: string; placeKey?: string; seconds: number; mode?: string; transition: string;
 clips: Clip[]; template?: Layout; titleDate?: string; titleText?: string; titleStyle?: string;
 titleDay?: number; titleWeekday?: string; titlePhotoId?: string; endCard?: boolean;
 caption: string; captionStyle?: CaptionStyle; captionLines?: CaptionLine[]; stickers?: Sticker[];
 dateText?: string; placeText?: string; placeLabel?: PlaceLabel; fontId: string; captionPosition?: string;
};
export const musicIds = ['calm','dawn','sunbeam','slow','walk','morning','breeze','sky','evening','sunset','rain','memory','trip','drive','party','train','hop','playful','picnic','snack'] as const;
export const musicVolumes = { low: 0.25, mid: 0.55, high: 0.9 } as const;
export type Timeline = {
 aspect: 'portrait'|'landscape'; scenes: Scene[]; totalSec: number; itemCount: number;
 originalSound?: 'keep'|'mute'; music?: { id: (typeof musicIds)[number]; volume: keyof typeof musicVolumes };
};
const finite = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' });
const string = (v: unknown, max: number, optional = false) => (optional && v === undefined) || (typeof v === 'string' && [...segmenter.segment(v)].length <= max);
const uuid = (v: unknown) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(v);
function overlayValid(lines: CaptionLine[] | undefined, icons: Sticker[] | undefined, seconds: number) {
 if (lines !== undefined) demand(Array.isArray(lines) && lines.length <= 3 && lines.every((line) =>
  line && string(line.text, 40) && finite(line.from, 0, seconds)
  && finite(line.to, line.from + 0.049, seconds + 0.000001)), 'INVALID_VLOG');
 if (icons !== undefined) demand(Array.isArray(icons) && icons.length <= 3 && icons.every((icon) =>
  icon && stickers.includes(icon.emoji) && finite(icon.x, .05, .95) && finite(icon.y, .05, .95)
  && finite(icon.px, 24, 420)), 'INVALID_VLOG');
}
function canonicalLayout(layout: Layout | undefined, aspect: Timeline['aspect'], count: number): Layout {
 demand(layout && count >= 1 && count <= 5, 'INVALID_VLOG');
 if (layout.id !== undefined) {
  const preset = layouts.find((entry) => entry.id === layout.id);
  demand(preset && preset.cuts === count, 'INVALID_VLOG');
  const rects = preset.rects.map(([x, y, w, h]) => aspect === 'landscape' ? [y, x, h, w] : [x, y, w, h]);
  return { ...preset, rects };
 }
 demand(count >= 2 && Array.isArray(layout.rects) && layout.rects.length === count, 'INVALID_VLOG');
 for (const r of layout.rects) demand(Array.isArray(r) && r.length === 4 && r.every((n) => finite(n, 0, 1))
   && r[2] >= .05 && r[3] >= .05 && r[0] + r[2] <= 1.000001 && r[1] + r[3] <= 1.000001, 'INVALID_VLOG');
 return { rects: layout.rects };
}

/** Validate all render inputs before using any of them in a filter graph. URLs are never read. */
export function validateTimeline(value: unknown): Timeline {
 const t = value as Timeline;
 demand(t && ['portrait','landscape'].includes(t.aspect) && Array.isArray(t.scenes) && t.scenes.length>0 && t.scenes.length<=100, 'INVALID_VLOG');
 demand(t.originalSound === undefined || ['keep', 'mute'].includes(t.originalSound), 'INVALID_VLOG');
 if (t.music !== undefined) {
  demand(t.music && musicIds.includes(t.music.id) && Object.hasOwn(musicVolumes, t.music.volume), 'INVALID_VLOG');
 }
 let total=0, count=0; const ids = new Set<string>();
 for (const s of t.scenes) {
  demand(s && ['title','place'].includes(s.kind) && finite(s.seconds,.05,180) && Object.hasOwn(transitions, s.transition) && Object.hasOwn(fontFamilies, s.fontId), 'INVALID_VLOG');
  demand(typeof s.dayKey==='string' && s.dayKey.length<=80 && Array.isArray(s.clips), 'INVALID_VLOG');
  demand(string(s.caption,40) && string(s.dateText,30,true) && string(s.placeText,100,true) && string(s.titleDate,30,true) && string(s.titleText,100,true), 'INVALID_VLOG');
  demand(s.captionPosition===undefined || ['top','center','bottom'].includes(s.captionPosition), 'INVALID_VLOG');
  overlayValid(s.captionLines, s.stickers, s.seconds);
  if (s.captionStyle !== undefined) {
   const style = s.captionStyle;
   demand(style && Object.hasOwn(fontFamilies, style.fontId) && Object.hasOwn(captionColors, style.color)
     && Object.hasOwn(backgrounds, style.bg) && animations.includes(style.anim)
     && finite(style.x, .05, .95) && finite(style.y, .05, .95) && finite(style.px, 24, 120), 'INVALID_VLOG');
  }
  if (s.placeLabel !== undefined) {
   const label = s.placeLabel;
   demand(label && ['top','bottom'].includes(label.pos) && Object.hasOwn(backgrounds, label.bg)
     && animations.includes(label.anim) && typeof label.pin === 'boolean' && typeof label.onlyAtStart === 'boolean', 'INVALID_VLOG');
  }
  if (s.kind==='title') {
   demand(Number.isInteger(s.seconds) && s.seconds >= 1 && s.seconds <= 5 && s.clips.length === 0, 'INVALID_VLOG');
   demand(s.endCard === undefined || (s.endCard === true && s.seconds === 2 && !s.titlePhotoId), 'INVALID_VLOG');
   demand(s.titleStyle === undefined || titleStyles.some((style) => style.id === s.titleStyle), 'INVALID_VLOG');
   demand(s.titleDay === undefined || Number.isInteger(s.titleDay) && finite(s.titleDay, 1, 100), 'INVALID_VLOG');
   demand(s.titleWeekday === undefined || (typeof s.titleWeekday === 'string' && /^[일월화수목금토]요일$/.test(s.titleWeekday) && s.titleDate && !s.endCard), 'INVALID_VLOG');
   if (s.titlePhotoId !== undefined) demand(uuid(s.titlePhotoId), 'INVALID_VLOG');
  } else {
   demand(uuid(s.placeKey) && ['sequence','split'].includes(s.mode ?? '') && s.clips.length>0 && s.clips.length<=10, 'INVALID_VLOG');
   if (s.mode === 'split') s.template = canonicalLayout(s.template, t.aspect, s.clips.length);
   let duration=0;
   for(const c of s.clips) {
    demand(c && typeof c === 'object', 'INVALID_VLOG');
    demand(c.speed === undefined || (c.kind === 'video' && s.mode === 'sequence' && [0.5, 1, 1.5, 2].includes(c.speed)), 'INVALID_VLOG');
    demand(c.motion === undefined || c.kind === 'photo' && photoMotions.includes(c.motion), 'INVALID_VLOG');
    const sourceSeconds = c.seconds * (c.speed ?? 1);
    demand(uuid(c.itemId) && !ids.has(c.itemId) && ['photo','video'].includes(c.kind) && finite(c.startSec,0,60) && finite(c.seconds,.05,120) && finite(sourceSeconds,.05,c.kind==='photo' && s.clips.every(x=>x.kind==='photo')?10:60) && string(c.caption,40) && Object.hasOwn(filterGraphs, c.filter),'INVALID_VLOG');
    demand(c.frame && ['fill','contain'].includes(c.frame.fit) && ['black','white','blur'].includes(c.frame.bg),'INVALID_VLOG');
    overlayValid(c.captionLines, c.stickers, c.seconds);
    if(c.frame.crop) { const r=c.frame.crop; demand(finite(r.x,0,1)&&finite(r.y,0,1)&&finite(r.w,.05,1)&&finite(r.h,.05,1)&&r.x+r.w<=1.000001&&r.y+r.h<=1.000001,'INVALID_VLOG'); }
    if(s.mode==='split') demand(Math.abs(c.seconds-s.seconds)<.001,'INVALID_VLOG');
    if(c.kind==='photo') demand(c.startSec===0,'INVALID_VLOG');
    duration+=c.seconds; ids.add(c.itemId); count++;
   }
   if(s.mode==='sequence') demand(Math.abs(duration-s.seconds)<.001,'INVALID_VLOG');
  }
  total+=s.seconds;
 }
 demand(count>0 && count<=50 && total<=180 && finite(t.totalSec,.05,180) && Math.abs(total-t.totalSec)<.001 && t.itemCount===count,'INVALID_VLOG');
 for (const scene of t.scenes) {
  if (scene.titlePhotoId) demand(t.scenes.some((place) => place.kind === 'place' && place.dayKey === scene.dayKey
    && place.clips.some((clip) => clip.kind === 'photo' && clip.itemId === scene.titlePhotoId)), 'INVALID_VLOG');
 }
 return t;
}
