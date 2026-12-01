import type { FontId } from './model';

export type TitleStyleId = 'soft' | 'frame' | 'daynum' | 'polaroid' | 'ticket' | 'split' | 'film' | 'poster' | 'neon' | 'stamp' | 'pastel' | 'paper';

/** 제목 화면의 큰 구성. 같은 구성이라도 색(bg·accent·text·sub)은 모양마다 다르다. */


export interface TitleStylePreset {
  id: TitleStyleId;
  label: string;
  /** 바탕색 */
  bg: string;
  /** 포인트 색(날짜·장식) */
  accent: string;
  /** 제목 글자색 */
  text: string;
  /** 보조 글자색(요일·부제) */
  sub: string;
  /** 그날의 첫 사진을 쓰는 모양인지(사진이 없으면 바탕색으로 대신한다) */
  photo?: boolean;
}

/**
 * 날짜 제목 화면(과 끝 화면)의 모양 목록. 영상 전체에 하나를 고른다.
 * 구성(배치·장식)은 TitleCard 가 id 별로 그린다.
 */
export const TITLE_STYLES: TitleStylePreset[] = [
  { id: 'soft', label: '기본', bg: '#FDECEA', accent: '#F1706B', text: '#191F28', sub: '#8B95A1' },
  { id: 'frame', label: '액자', bg: '#FFF6E6', accent: '#B8793A', text: '#4A3420', sub: '#A88B6A' },
  { id: 'daynum', label: '큰 숫자', bg: '#FFF1EE', accent: '#F1706B', text: '#3A2420', sub: '#B07A74' },
  { id: 'polaroid', label: '폴라로이드', bg: '#161616', accent: '#F1706B', text: '#222222', sub: '#8B8B8B', photo: true },
  { id: 'ticket', label: '티켓', bg: '#CFEDE3', accent: '#2E8B73', text: '#143D33', sub: '#5E9B8B' },
  { id: 'split', label: '반반', bg: '#FFF6E6', accent: '#F1706B', text: '#3A2420', sub: '#B07A74' },
  { id: 'film', label: '필름', bg: '#0B0B0B', accent: '#BDBDBD', text: '#FFFFFF', sub: '#8A8A8A' },
  { id: 'poster', label: '포스터', bg: '#222222', accent: '#FFFFFF', text: '#FFFFFF', sub: '#E3E3E3', photo: true },
  { id: 'neon', label: '네온', bg: '#1B1038', accent: '#5CF2FF', text: '#FF7AD9', sub: '#A99BD6' },
  { id: 'stamp', label: '스탬프', bg: '#F5EEE0', accent: '#C0504D', text: '#3B2B26', sub: '#9A8B7E' },
  { id: 'pastel', label: '파스텔', bg: '#FFE8F0', accent: '#F27AA5', text: '#5A2A3C', sub: '#B07990' },
  { id: 'paper', label: '심플', bg: '#FFFFFF', accent: '#9AA3AD', text: '#191F28', sub: '#9AA3AD' },
];
export const titleStyleOf = (id?: TitleStyleId): TitleStylePreset => TITLE_STYLES.find((t) => t.id === id) ?? TITLE_STYLES[0];

export const CAPTION_BGS: { id: CaptionBg; label: string; desc: string }[] = [
  { id: 'none', label: '없음', desc: '글자에 그림자만 넣어 읽히게 해요' },
  { id: 'dim', label: '반투명', desc: '사진이 비치는 어두운 띠' },
  { id: 'solid', label: '검정', desc: '꽉 찬 검정 바탕' },
  { id: 'white', label: '흰색', desc: '꽉 찬 흰 바탕' },
];

export const CAPTION_COLORS = [
  { id: 'white', label: '흰색', hex: '#FFFFFF' },
  { id: 'black', label: '검정', hex: '#191F28' },
  { id: 'coral', label: '코랄', hex: '#F1706B' },
  { id: 'yellow', label: '노랑', hex: '#FFE14D' },
  { id: 'orange', label: '주황', hex: '#FF9F43' },
  { id: 'red', label: '빨강', hex: '#FF4D4D' },
  { id: 'pink', label: '분홍', hex: '#FF8FB8' },
  { id: 'purple', label: '보라', hex: '#B28DFF' },
  { id: 'sky', label: '하늘', hex: '#6EC6FF' },
  { id: 'navy', label: '남색', hex: '#1E3A8A' },
  { id: 'mint', label: '민트', hex: '#7FE5C4' },
  { id: 'lime', label: '연두', hex: '#B6F04F' },
  { id: 'gold', label: '금색', hex: '#E6B84A' },
  { id: 'cream', label: '크림', hex: '#FFF3D6' },
  { id: 'gray', label: '회색', hex: '#9AA3AD' },
] as const;
export type CaptionBg = 'none' | 'dim' | 'solid' | 'white';
export type CaptionColor = (typeof CAPTION_COLORS)[number]['id'];
export type Animation = 'none' | 'fade' | 'up' | 'pop';
export type CaptionLine = { text: string; from: number; to: number };
export type CaptionStyle = {
  fontId: FontId; color: CaptionColor; bg: CaptionBg; anim: Animation;
  px: number; x: number; y: number;
};
export type PlaceLabel = { pos: 'top' | 'bottom'; bg: CaptionBg; pin: boolean; anim: Animation; onlyAtStart: boolean };
export const STICKERS = ['📍', '❤️', '✨', '🌊', '🌸', '🍀', '☀️', '🌙', '🔥', '🎉', '📸', '🍜', '☕', '🍺', '🚗', '✈️', '🐾', '😊', '😂', '👍'] as const;
export type Sticker = { emoji: (typeof STICKERS)[number]; x: number; y: number; px: number };
const STICKER_POSITIONS = [[.82,.18],[.18,.82],[.18,.18],[.82,.82],[.5,.18],[.5,.82],[.82,.5],[.18,.5],[.5,.5]];
export const STICKER_SIZES = [{ id: '72', label: '작게' }, { id: '120', label: '보통' }, { id: '180', label: '크게' }] as const;
export function newSticker(emoji: Sticker['emoji'], existing: Sticker[]): Sticker {
  const [x,y] = STICKER_POSITIONS.find(([x,y]) => existing.every((sticker) => Math.hypot(sticker.x-x, sticker.y-y) >= .16)) ?? STICKER_POSITIONS[0];
  return { emoji, x, y, px: 120 };
}
export const animationOptions = [
  { id: 'none', label: '없음' }, { id: 'fade', label: '페이드' },
  { id: 'up', label: '아래에서 위로' }, { id: 'pop', label: '팝' },
] as const;

export const captionDefaults = (fontId: FontId, position?: 'top' | 'center' | 'bottom'): CaptionStyle => ({
  fontId, color: 'white', bg: 'dim', anim: 'none', px: 48, x: 0.5, y: position === 'top' ? 0.1 : position === 'center' ? 0.49 : 0.86,
});
export const labelDefaults: PlaceLabel = { pos: 'bottom', bg: 'dim', pin: false, anim: 'none', onlyAtStart: false };
export const PLACE_LABEL_FADE_SEC = 0.4;
export const placeLabelHoldSec = (sceneSeconds: number) => Math.min(2.5, Math.max(0, sceneSeconds - PLACE_LABEL_FADE_SEC));

export function backgroundOf(bg: CaptionBg) {
  return { none: 'transparent', dim: 'rgba(0,0,0,0.5)', solid: '#000000', white: '#FFFFFF' }[bg];
}
export const colorOf = (id: CaptionColor) => CAPTION_COLORS.find((color) => color.id === id)?.hex ?? '#FFFFFF';
export const clampPosition = (value: number) => Math.max(0.05, Math.min(0.95, value));
export const isOverlayVisible = (from: number, to: number, time: number) => time >= from && time < to;
export function boundCaptionLines(lines: CaptionLine[] | undefined, seconds: number) {
  return lines?.map((line) => {
    const from = Math.min(line.from, Math.max(0, seconds - 0.05));
    return { text: line.text, from, to: Math.min(seconds, Math.max(from + 0.05, line.to)) };
  });
}
export function splitCaptionTime(lines: CaptionLine[], seconds: number) {
  return lines.map((line, i) => ({ ...line, from: seconds * i / lines.length, to: seconds * (i + 1) / lines.length }));
}

export function labelY(label: PlaceLabel, caption?: CaptionStyle) {
  if (label.pos === 'top') return caption && caption.y <= 0.20 ? Math.min(0.27, caption.y + 0.07) : 0.06;
  return caption && caption.y >= 0.70 ? Math.min(0.93, caption.y + 0.07) : 0.78;
}

export function entrance(anim: Animation, seconds: number) {
  const progress = Math.min(1, Math.max(0, seconds / 0.32));
  return {
    opacity: anim === 'none' ? 1 : progress,
    dy: anim === 'up' ? (1 - progress) * 0.025 : 0,
    scale: anim === 'pop' ? 0.75 + 0.25 * progress : 1,
  };
}
