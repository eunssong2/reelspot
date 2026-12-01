import { createContext, useContext, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { backgroundOf, captionDefaults, colorOf, entrance, isOverlayVisible, labelDefaults, labelY, PLACE_LABEL_FADE_SEC, placeLabelHoldSec, titleStyleOf } from './appearance';
import titleLayouts from './title-layouts.json';
import { SafeImage } from './ui/SafeImage';
import { useNaturalSize } from './imageSize';
import { ClipVideo } from './ClipVideo';
import { motionAt } from './motion';
import { AppHeader } from './ui/AppHeader';
import { ActionButton } from './ui/FormParts';
import { ScreenFrame } from './ui/ScreenFrame';
import { Toast } from './ui/Toast';
import type { Rect, Template } from './types';
import { colors, GUTTER, radius } from './tokens';
import { ASPECTS, aspectOf, filterOf, fontOf, type TimelineClip, type TimelineScene, type AspectId, type TransitionId } from './model';



interface FrameProps {
  title: string;
  /** 5단계 중 몇 번째인지, 뒤에 붙는 설명 */
  step: number;
  stepLabel: string;
  context?: string;
  onBack: () => void;
  onClose: () => void;
  children: ReactNode;
  /** 하단 고정 영역(버튼들) */
  footer?: ReactNode;
  toast?: string | null;
  scroll?: boolean;
  compact?: boolean;
  showNotices?: boolean;
  onBodyLayout?: (event: LayoutChangeEvent) => void;
}

export const StepNoticeContext = createContext<ReactNode>(null);
export function RecoveryNotice({ message, label, onPress }: { message: string; label: string; onPress: () => void }) {
  return <View style={{ padding: 12, gap: 8, marginBottom: 12, borderRadius: 12, backgroundColor: colors.surface }}>
    <Text accessibilityRole="alert" style={{ color: colors.text, fontSize: 14, lineHeight: 21 }}>{message}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={{ minHeight: 48, padding: 12, justifyContent: 'center', borderRadius: 8, backgroundColor: colors.primary }}>
      <Text style={{ color: colors.onPrimary, fontWeight: '700', fontSize: 14 }}>{label}</Text>
    </Pressable>
  </View>;
}

/** 브이로그 제작 화면 공통 틀: 뒤로가기·제목·닫기 + 단계 표시 + 본문 + 하단 버튼. */
export function StepFrame({ title, step, stepLabel, context, onBack, onClose, children, footer, toast, scroll = true, compact = false, showNotices = true, onBodyLayout }: FrameProps) {
  const notices = useContext(StepNoticeContext);
  return (
    <ScreenFrame>
      <AppHeader
        title={title}
        onBack={onBack}
        right={
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="닫기" hitSlop={8} style={styles.close}>
            <Text style={styles.closeText}>닫기</Text>
          </Pressable>
        }
      />
      {!compact && <View style={styles.progressWrap}>
        <Text style={styles.stepText}>
          {step} / 5 {stepLabel}
          {context ? ` · ${context}` : ''}
        </Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(step / 5) * 100}%` }]} />
        </View>
      </View>}
      {scroll ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {showNotices && notices}
          {children}
        </ScrollView>
      ) : (
        <View onLayout={onBodyLayout} style={[styles.content, styles.fill1, compact && { paddingTop: 4, paddingBottom: 4, gap: 4 }]}>
          {showNotices && notices}
          {children}
        </View>
      )}
      {footer ? <View style={[styles.footer, compact && { paddingTop: 4, paddingBottom: 4 }]}>{footer}</View> : null}
      <Toast message={toast ?? null} bottom={footer ? 110 : 40} />
    </ScreenFrame>
  );
}

/** 하단 주 버튼 + 선택적 보조 버튼 */
export function FooterButtons({
  label,
  onPress,
  disabled,
  secondaryLabel,
  onSecondary,
  loading,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
  loading?: boolean;
}) {
  return (
    <View style={styles.footerStack}>
      {secondaryLabel && onSecondary ? <ActionButton label={secondaryLabel} tone="secondary" onPress={onSecondary} /> : null}
      <ActionButton label={label} onPress={onPress} disabled={disabled} loading={loading} />
    </View>
  );
}

export function Heading({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={styles.heading}>
      <Text style={styles.headingTitle}>{title}</Text>
      {sub ? <Text style={styles.headingSub}>{sub}</Text> : null}
    </View>
  );
}

/** 안내가 필요한 빈 상태·오류 상태 카드 */
export function StateCard({ title, body, actions }: { title: string; body?: string; actions?: ReactNode }) {
  return (
    <View style={styles.state}>
      <Text style={styles.stateTitle}>{title}</Text>
      {body ? <Text style={styles.stateBody}>{body}</Text> : null}
      {actions ? <View style={styles.stateActions}>{actions}</View> : null}
    </View>
  );
}

// ---------- 장면 그리기 ----------

interface CanvasProps {
  scene: TimelineScene;
  width: number;
  /** 장면 안에서 흐른 시간(초). 이어 재생에서 어느 기록을 보여 줄지 정한다. */
  localSec?: number;
  /** 이어 재생에서 보여 줄 기록 번호를 직접 지정(편집 화면) */
  clipIndex?: number;
  /** 분할 장면에서 고른 칸(편집 화면). 테두리로 표시한다. */
  selectedCell?: number;
  targetCell?: number;
  onBeginCellDrag?: (index: number) => void;
  /** 분할 장면의 칸을 눌렀을 때(편집 화면) */
  onSelectCell?: (index: number) => void;
  playing?: boolean;
}

/**
 * 한 칸(또는 이어 재생 장면)의 사진·동영상 커버를 화면 틀에 놓는다: 직접 자른 영역, 채우기/맞춤, 여백, 색감 효과.
 * 장면 미리보기와 편집 화면이 같은 그림을 쓴다.
 */
export function ClipLayer({ clip, width, height, localSec = 0, playing }: {
  clip: TimelineClip; width: number; height: number; localSec?: number; playing?: boolean;
}) {
  const f = clip.frame;
  const css = filterOf(clip.filter).css;
  const contain = f.fit === 'contain';
  const nat = useNaturalSize(f.crop ? clip.image : undefined);
  const motion = motionAt(clip.motion, localSec / clip.seconds);
  const video = playing !== undefined && clip.kind === 'video' && clip.videoSource
    ? <ClipVideo key={clip.itemId} clip={clip} localSec={localSec} playing={playing} stretch={Boolean(f.crop && nat.known)} />
    : null;
  let photo;
  if (f.crop && nat.known) {
    // 자른 영역(rw×rh 화소)이 틀에 채우기/맞춤으로 들어가도록 사진 전체를 키우고 영역 중심을 틀 가운데에 둔다.
    const rw = f.crop.w * nat.w;
    const rh = f.crop.h * nat.h;
    const s = contain ? Math.min(width / rw, height / rh) : Math.max(width / rw, height / rh);
    const iw = nat.w * s;
    const ih = nat.h * s;
    photo = (
      <View style={{ position: 'absolute', width: iw, height: ih, left: width / 2 - (f.crop.x + f.crop.w / 2) * iw, top: height / 2 - (f.crop.y + f.crop.h / 2) * ih }}>
        <SafeImage source={clip.image} resizeMode="stretch" style={StyleSheet.absoluteFill} compact />
        {video}
      </View>
    );
  } else {
    photo = <>
      <SafeImage source={clip.image} resizeMode={contain ? 'contain' : 'cover'} style={StyleSheet.absoluteFill} compact />
      {video}
    </>;
  }
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, contain && { backgroundColor: f.bg === 'white' ? '#FFFFFF' : '#000000' }]}>
      {contain && f.bg === 'blur' ? (
        <View style={[StyleSheet.absoluteFill, { filter: 'blur(14px) brightness(0.8)', transform: [{ scale: 1.2 }] }]}>
          <SafeImage source={clip.image} style={StyleSheet.absoluteFill} compact />
        </View>
      ) : null}
      <View style={[StyleSheet.absoluteFill, css ? { filter: css } : undefined, clip.motion && {
        transform: [{ translateX: motion.tx * width }, { translateY: motion.ty * height }, { scale: motion.scale }],
      }]}>{photo}</View>
    </View>
  );
}

export const sceneClipAt = (scene: TimelineScene, localSec: number): number => {
  if (scene.mode !== 'sequence') return 0;
  let acc = 0;
  for (let i = 0; i < scene.clips.length; i += 1) {
    acc += scene.clips[i].seconds;
    if (localSec < acc) return i;
  }
  return Math.max(0, scene.clips.length - 1);
};

/**
 * 한 장면을 세로 9:16 화면으로 그린다. 미리보기·장면 편집·완성본 카드가 같은 그림을 쓴다.
 * 동영상은 커버 프레임으로 보여 준다(실제 재생은 최종 렌더링의 몫).
 */
type TitleLayout = {
  photo?: number[]; perforated?: boolean;
  decor: { x: number; y: number; w: number; h: number; fill?: string; stroke?: string; line?: number; radius?: number; opacity?: number; circle?: boolean }[];
  text: { value: string; x?: number; y: number; px: number; width?: number; color: string; opacity?: number }[];
};

function TitleCanvas({ scene, width, height }: { scene: TimelineScene; width: number; height: number }) {
  const theme = titleStyleOf(scene.titleStyle);
  const layout: TitleLayout = titleLayouts[theme.id];
  const ink: Record<string, string> = { accent: theme.accent, text: theme.text, sub: theme.sub, bg: theme.bg };
  const base = width / aspectOf(scene.aspect).width;
  const font = fontOf('gothic').style;
  const day = scene.titleDay ? `DAY ${scene.titleDay}` : '';
  const values: Record<string, string | undefined> = {
    day, number: scene.titleDay?.toString(), date: scene.titleDate, title: scene.titleText,
    dateWeekday: [scene.titleDate, scene.titleWeekday].filter(Boolean).join(' · '),
    dayDate: [day, scene.titleDate, scene.titleWeekday].filter(Boolean).join(' · '),
  };
  const [x, y, w, h] = layout.photo ?? [];
  return <View style={[styles.canvas, styles.titleCanvas, { width, height, backgroundColor: scene.titleStyle ? theme.bg : '#FDEDEB' }]}>
    {!!layout.photo && !!scene.titlePhoto && <SafeImage source={scene.titlePhoto}
      style={{ position: 'absolute', left: x * width, top: y * height, width: w * width, height: h * height }} />}
    {layout.perforated && Array.from({ length: 22 }, (_, i) => <View key={i}
      style={{ position: 'absolute', [i < 11 ? 'left' : 'right']: width * .035,
        top: height * (.06 + (i % 11) * .08), width: width * .04, height: height * .03, borderRadius: 3 * base, backgroundColor: '#2A2A2A' }} />)}
    {layout.decor.map((shape, index) => <View key={index} style={{
      position: 'absolute', left: shape.x * width, top: shape.y * height, width: shape.w * width, height: shape.h * height,
      backgroundColor: shape.fill ? (ink[shape.fill] ?? shape.fill) : 'transparent',
      borderColor: shape.stroke ? (ink[shape.stroke] ?? shape.stroke) : 'transparent',
      borderWidth: (shape.line ?? 0) * base,
      borderRadius: shape.circle ? Math.min(shape.w * width, shape.h * height) / 2 : (shape.radius ?? 0) * base,
      opacity: shape.opacity ?? 1,
    }} />)}
    {layout.text.map((line) => values[line.value] ? <Text key={line.value} allowFontScaling={false} numberOfLines={line.value === 'title' ? 2 : 1}
      style={[font, { position: 'absolute', left: (line.x ?? (1 - (line.width ?? .9)) / 2) * width, width: (line.width ?? .9) * width,
        top: line.y * height, fontSize: line.px * base, color: ink[line.color] ?? line.color, opacity: line.opacity ?? 1,
        textAlign: line.x === undefined ? 'center' : 'left', includeFontPadding: false }]}>
      {values[line.value]}
    </Text> : null)}
  </View>;
}

function cellFrame(template: Template | undefined, width: number, height: number) {
  const edge = template?.look ? Math.min(width, height) * .028 : 0;
  return { edge, bottom: template?.look === 'polaroid' ? height * .14 : edge };
}

export function SceneCanvas({ scene, width, localSec = 0, clipIndex, selectedCell, targetCell, onBeginCellDrag, onSelectCell, playing }: CanvasProps) {
  const height = width / aspectOf(scene.aspect).ratio;
  if (scene.kind === 'title') return <TitleCanvas scene={scene} width={width} height={height} />;
  const index = clipIndex ?? sceneClipAt(scene, localSec);
  const clip: TimelineClip | undefined = scene.clips[index];
  const clipTime = Math.max(0, localSec - scene.clips.slice(0, index).reduce((sum, item) => sum + item.seconds, 0));
  const partTime = scene.mode === 'split' ? localSec : clipTime;
  const legacyCaption = scene.mode === 'split' ? scene.caption : (clip?.caption ?? '');
  const lines = scene.mode === 'split' ? scene.captionLines : clip?.captionLines;
  const activeLines = lines?.filter((line) => isOverlayVisible(line.from, line.to, partTime));
  const words = activeLines ?? (legacyCaption ? [{ text: legacyCaption, from: 0 }] : []);
  const caption = scene.captionStyle ?? captionDefaults(scene.fontId, scene.captionPosition);
  const label = scene.placeLabel ?? labelDefaults;
  const emojis = scene.mode === 'split' ? scene.stickers : clip?.stickers;
  const font = fontOf(caption.fontId).style;
  const line = [scene.dateText, scene.placeText ? `${label.pin ? '📍 ' : ''}${scene.placeText}` : undefined].filter(Boolean).join(' · ');
  const base = width / aspectOf(scene.aspect).width;
  const labelAnimation = entrance(label.anim, playing === undefined ? 1 : localSec);
  const labelOpacity = label.onlyAtStart ? Math.max(0, 1 - Math.max(0, localSec - placeLabelHoldSec(scene.seconds)) / Math.min(scene.seconds, PLACE_LABEL_FADE_SEC)) : 1;
  const textWidth = (text: string, px: number) => Math.min(width*.94, Math.max(14, [...text].length * px + 24 * base));
  return (
    <View style={[styles.canvas, { width, height, backgroundColor: scene.template?.bg ?? '#000' }]}>
      {scene.mode === 'split' && scene.template ? (
        scene.template.rects.map((r: Rect, i) => {
          const c = scene.clips[i];
          const cellW = width * r[2];
          const cellH = height * r[3];
          const selected = selectedCell === i;
          const { edge, bottom } = cellFrame(scene.template, cellW, cellH);
          const cellStyle = { position: 'absolute' as const, left: `${r[0] * 100}%` as const, top: `${r[1] * 100}%` as const, width: `${r[2] * 100}%` as const, height: `${r[3] * 100}%` as const,
            backgroundColor: scene.template!.look ? '#fff' : 'transparent', transform: [{ rotate: `${scene.template!.rots?.[i] ?? 0}deg` }] };
          const cellBody = (
            <>
              <View style={[{ position: 'absolute', left: edge, right: edge, top: edge, bottom, overflow: 'hidden' }, selected && styles.cellSelected, targetCell === i && { borderWidth: 3, borderColor: colors.primary }]}>
                {c ? <ClipLayer clip={c} width={cellW - 2 * edge} height={cellH - edge - bottom} localSec={localSec} playing={playing} /> : null}
              </View>
              {c?.kind === 'video' && (playing === undefined || !c.videoSource) ? <Text style={styles.videoMark}>▶</Text> : null}
            </>
          );
          // 칸 선택을 쓰지 않는 곳(미리보기)에서는 button 이 아닌 View 로 그린다.
          // 비활성 button 이 칸마다 클릭을 막고, 바깥 재생 버튼 안에 button 이 중첩되는 문제가 있었다.
          return onSelectCell ? (
            <Pressable
              key={i}
              onTouchStart={() => onBeginCellDrag?.(i)}
              onPress={() => onSelectCell(i)}
              accessibilityRole="button"
              accessibilityLabel={`${i + 1}번 칸 선택`}
              style={cellStyle}
            >
              {cellBody}
            </Pressable>
          ) : (
            <View key={i} style={cellStyle}>
              {cellBody}
            </View>
          );
        })
      ) : clip ? (
        <>
          <ClipLayer clip={clip} width={width} height={height} localSec={clipTime} playing={playing} />
          {clip.kind === 'video' && (playing === undefined || !clip.videoSource) ? <Text style={styles.videoMark}>▶</Text> : null}
        </>
      ) : null}
      {line && labelOpacity > 0 ? <Text allowFontScaling={false} pointerEvents="none" style={[font, {
        position: 'absolute', top: labelY(label, words.length ? caption : undefined)*height,
        alignSelf: 'center', maxWidth: '94%', fontSize: 32 * base, color: label.bg === 'white' ? '#191F28' : '#fff',
        backgroundColor: backgroundOf(label.bg), textAlign: 'center', opacity: labelAnimation.opacity * labelOpacity,
        transform: [{ translateY: labelAnimation.dy*height }, { scale: labelAnimation.scale }],
      }]}>{line}</Text> : null}
      {words.filter((word) => word.text.trim()).map((word, i) => {
        const anim = entrance(caption.anim, playing === undefined ? 1 : partTime - word.from);
        const fontSize = caption.px * base;
        const boxWidth = textWidth(word.text, fontSize);
        return <Text key={i} allowFontScaling={false} pointerEvents="none" style={[font, {
          position: 'absolute', top: caption.y*height, left: Math.max(0, Math.min(width-boxWidth, width*caption.x-boxWidth/2)),
          width: boxWidth, fontSize, lineHeight: fontSize*1.25, color: colorOf(caption.color), backgroundColor: backgroundOf(caption.bg),
          textAlign: 'center', opacity: anim.opacity, transform: [{ translateY: anim.dy*height }, { scale: anim.scale }],
        }]}>{word.text}</Text>;
      })}
      {emojis?.map((item, i) => {
        const size = item.px*base;
        return <Text key={i} allowFontScaling={false} pointerEvents="none" style={{ position: 'absolute',
          left: width*item.x-size/2, top: height*item.y-size/2, fontSize: size, lineHeight: size*1.15, includeFontPadding: false }}>{item.emoji}</Text>;
      })}
    </View>
  );
}

interface StageProps {
  scene: TimelineScene;
  /** 바로 앞 장면(전환 중일 때만 필요) */
  prev?: TimelineScene;
  width: number;
  /** 장면 안에서 흐른 시간(초) */
  localSec: number;
  transition: TransitionId;
  /** 전환 진행도 0~1. 전환 중이 아니면 undefined */
  progress?: number;
  playing?: boolean;
}

/**
 * 미리보기 무대: 장면을 그리고, 장면이 바뀌는 순간에는 전환 효과를 보여 준다.
 * 들어오는 장면이 앞 장면 위에 얹히며 페이드(투명도)·슬라이드(옆에서 밀기)·확대(커지며 나타남)로 바뀐다.
 */
export function TransitionStage({ scene, prev, width, localSec, transition, progress, playing }: StageProps) {
  const height = width / aspectOf(scene.aspect).ratio;
  // prev 가 없으면(첫 장면 예시) 어두운 바탕 위로 장면이 들어온다.
  const active = transition !== 'none' && progress !== undefined && progress < 1;
  if (!active || progress === undefined) return <SceneCanvas scene={scene} width={width} localSec={localSec} playing={playing} />;
  const p = progress;
  const slideX = transition === 'slide' ? (1-p)*width : 0;
  const slideY = transition === 'slideUp' ? (1-p)*height : 0;
  const scale = transition === 'zoom' ? .70+.30*p : transition === 'zoomOut' ? 1.30-.30*p
    : transition === 'spin' ? .62+.38*p : transition === 'pop' ? .78+.22*p+Math.sin(p*Math.PI)*.12 : 1;
  const incoming = { opacity: ['slide', 'slideUp', 'wipe', 'iris'].includes(transition) ? 1 : p,
    transform: [{ translateX: slideX }, { translateY: slideY }, { scale }, { rotate: `${transition === 'spin' ? -28*(1-p) : 0}deg` }] };
  const outgoing = { transform: [{ translateX: transition === 'slide' ? -p*width : 0 }, { translateY: transition === 'slideUp' ? -p*height : 0 }] };
  const maskSize = Math.hypot(width, height) * p;
  return (
    <View style={{ width, height, overflow: 'hidden', borderRadius: 10, backgroundColor: colors.ink }}>
      {prev ? (
        <View style={[StyleSheet.absoluteFill, outgoing]}>
          <SceneCanvas scene={prev} width={width} localSec={prev.seconds} />
        </View>
      ) : null}
      <View style={[StyleSheet.absoluteFill, incoming, transition === 'blur' && { filter: `blur(${(1-p)*7}px)` }]}>
        <View style={transition === 'wipe' ? { width: width*p, height, overflow: 'hidden' } : transition === 'iris'
          ? { overflow: 'hidden', width: maskSize, height: maskSize, borderRadius: maskSize/2, left: (width-maskSize)/2, top: (height-maskSize)/2 } : undefined}>
          <View style={transition === 'iris' ? { left: (maskSize-width)/2, top: (maskSize-height)/2 } : undefined}>
            <SceneCanvas scene={scene} width={width} localSec={localSec} playing={playing} />
          </View>
        </View>
      </View>
      {(transition === 'flash' || transition === 'dip') &&
        <View pointerEvents="none" style={[StyleSheet.absoluteFill,
          { backgroundColor: transition === 'flash' ? '#fff' : '#000', opacity: 1-Math.abs(p*2-1) }]} />}
    </View>
  );
}

/** 화면 비율(세로/가로) 선택. 템플릿 배치가 비율에 따라 달라지므로 템플릿을 고르기 전에 정한다. */
export function AspectPicker({ value, onChange, compact }: { value?: AspectId; onChange: (id: AspectId) => void; compact?: boolean }) {
  const current = aspectOf(value).id;
  return (
    <View style={styles.aspectBox}>
      {compact ? null : <Text style={styles.aspectTitle}>화면 비율</Text>}
      <View style={styles.aspectRow}>
        {ASPECTS.map((a) => {
          const on = current === a.id;
          return (
            <Pressable
              key={a.id}
              onPress={() => onChange(a.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.aspectChip, compact && styles.aspectChipCompact, on && styles.aspectChipOn]}
            >
              <View style={[styles.aspectIcon, a.id === 'landscape' ? styles.aspectIconWide : styles.aspectIconTall, on && styles.aspectIconOn]} />
              <Text style={[styles.aspectLabel, on && styles.aspectLabelOn]}>{a.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** 템플릿 모양대로 이미지를 채워 보여 주는 작은 카드 그림(템플릿 선택 화면) */
export function LayoutThumb({ rects, template, images, width, ratio = 9 / 16 }: { rects: Rect[]; template?: Template; images: (string | number)[]; width: number; ratio?: number }) {
  const height = width / ratio;
  return (
    <View style={[styles.canvas, { width, height, backgroundColor: template?.bg ?? colors.surface }]}>
      {rects.map((r, i) => {
        const { edge, bottom } = cellFrame(template, width*r[2], height*r[3]);
        return (
        <View
          key={i}
          style={{ position: 'absolute', left: `${r[0] * 100}%`, top: `${r[1] * 100}%`, width: `${r[2] * 100}%`, height: `${r[3] * 100}%`, backgroundColor: template?.look ? "white" : "transparent", transform: [{ rotate: `${template?.rots?.[i] ?? 0}deg` }] }}
        >
          {images[i] !== undefined ? <SafeImage source={images[i]} style={{ position: "absolute", left: edge, top: edge, width: width*r[2]-2*edge, height: height*r[3]-edge-bottom }} compact /> : null}
        </View>
      ); })}
    </View>
  );
}

const styles = StyleSheet.create({
  close: { minWidth: 48, alignItems: 'center', minHeight: 48, justifyContent: 'center', paddingHorizontal: 6 },
  closeText: { fontSize: 13, fontWeight: '600', color: colors.textSub },
  progressWrap: { paddingHorizontal: GUTTER, gap: 6, paddingBottom: 6 },
  stepText: { fontSize: 12, fontWeight: '800', color: colors.primary },
  track: { height: 3, borderRadius: 2, backgroundColor: colors.surface, overflow: 'hidden' },
  fill: { height: 3, backgroundColor: colors.primary },
  fill1: { flex: 1 },
  content: { paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 24, gap: 12 },
  footer: { paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 14 },
  footerStack: { gap: 8 },
  heading: { gap: 4, marginBottom: 2 },
  headingTitle: { fontSize: 22, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  headingSub: { fontSize: 13, color: colors.textSub },
  state: { backgroundColor: colors.surface, borderRadius: radius.card, padding: 20, gap: 8, alignItems: 'center' },
  stateTitle: { fontSize: 16, fontWeight: '800', color: colors.text, textAlign: 'center' },
  stateBody: { fontSize: 13, lineHeight: 19, color: colors.textSub, textAlign: 'center' },
  stateActions: { alignSelf: 'stretch', gap: 8, marginTop: 8 },
  aspectBox: { gap: 8 },
  aspectTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  aspectRow: { flexDirection: 'row', gap: 8 },
  aspectChip: { flex: 1, minHeight: 56, borderRadius: radius.item, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  aspectChipCompact: { minHeight: 48 },
  aspectChipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  aspectIcon: { borderWidth: 2, borderColor: colors.textMuted, borderRadius: 3 },
  aspectIconTall: { width: 12, height: 20 },
  aspectIconWide: { width: 22, height: 13 },
  aspectIconOn: { borderColor: colors.primary },
  aspectLabel: { fontSize: 14, fontWeight: '700', color: colors.textSub },
  aspectLabelOn: { color: colors.primary },
  cellSelected: { borderWidth: 2, borderColor: colors.primary },
  canvas: { backgroundColor: colors.surfaceStrong, borderRadius: 10, overflow: 'hidden' },
  titleCanvas: { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', padding: 14, gap: 8 },
  titleDate: { fontSize: 14, fontWeight: '800', color: colors.primary },
  titleName: { fontSize: 20, fontWeight: '800', color: colors.text, textAlign: 'center' },
  videoMark: { position: 'absolute', right: 6, top: 6, fontSize: 10, color: colors.onPrimary, backgroundColor: 'rgba(25,31,40,0.55)', paddingHorizontal: 5, borderRadius: 8, overflow: 'hidden' },
  overlay: { position: 'absolute', left: 8, right: 8, bottom: 10, backgroundColor: 'rgba(25,31,40,0.75)', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 8, alignItems: 'center', gap: 2 },
  overlayLine: { fontSize: 9, color: colors.onPrimary, opacity: 0.85 },
  overlayCaption: { fontSize: 12, color: colors.onPrimary, textAlign: 'center' },
});
