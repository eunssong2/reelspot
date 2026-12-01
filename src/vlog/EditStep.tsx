import { useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { OverlayGesture, VlogChoices, VlogNumber } from './OverlayControls';
import { animationOptions, boundCaptionLines, CAPTION_BGS, CAPTION_COLORS, captionDefaults, labelDefaults, newSticker, splitCaptionTime, STICKERS, STICKER_SIZES,
  type CaptionLine, type CaptionStyle, type Sticker } from './appearance';
import { applyFont, copyCaptions, undoCaptionCopy, type CaptionCopy } from './edits';
import { SafeImage } from './ui/SafeImage';
import { ActionButton } from './ui/FormParts';
import { colors, GUTTER, radius, shadow } from './tokens';
import { shortDotDateLabel } from './date';
import { locate, selectedPlaces, type StepCtx } from './ctx';
import {
  aspectOf,
  BG_OPTIONS,
  FILTERS,
  clampFrame,
  FONTS,
  FONT_GROUPS,
  fitWidth,
  FONT_SAMPLE,
  TRANSITIONS,
  type TransitionId,
  MAX_PHOTO_SEC,
  MIN_PHOTO_SEC,
  PHOTO_SEQUENCE_SEC,
  PHOTO_SPLIT_SEC,
  VIDEO_SPEEDS,
  clampPhotoSec,
  defaultSetting,
  fontOf,
  fontGroup,
  isPhotoOnly,
  videoLength,
  moveItem,
  splitTemplatesFor,
  resolveMedia,
  type FilterId,
  type FontId,
  type PlaceSetting,
} from './model';
import { FooterButtons, Heading, SceneCanvas, StateCard, StepFrame, StepNoticeContext, TransitionStage } from './parts';
import { MOTIONS, motionOf } from './motion';
import { useSplitCellDrag } from './useSplitCellDrag';

/** 한 장소의 설정을 고친다. 고치면 "이 장소 완료"는 풀린다. */
const patch = (ctx: StepCtx, placeKey: string, change: Partial<PlaceSetting>) =>
  ctx.update((d) => ({
    ...d,
    settings: { ...d.settings, [placeKey]: { ...(d.settings[placeKey] ?? defaultSetting()), ...change, done: false } },
  }));

/** 4단계: 장면 순서·자막·날짜/장소명 표시·글씨체를 정하고 장소를 완료한다. */
export function EditStep({ ctx, placeKey }: { ctx: StepCtx; placeKey?: string }) {
  const { width, height, fontScale = 1 } = useWindowDimensions();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [editorHeight, setEditorHeight] = useState<number>();
  const notices = useContext(StepNoticeContext);
  const settingsScroll = useRef<ScrollView>(null);
  const captionY = useRef(0);
  const captionBodyY = useRef(0);
  const captionFocused = useRef(false);
  const captionJustOpened = useRef(false);
  const revealCaption = () => {
    if (captionFocused.current) settingsScroll.current?.scrollTo({ y: captionY.current + captionBodyY.current, animated: true });
  };
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => { setKeyboardOpen(true); });
    const hide = Keyboard.addListener('keyboardDidHide', () => { setKeyboardOpen(false); });
    return () => { show.remove(); hide.remove(); };
  }, []);
  const [rangeTime, setRangeTime] = useState<number | null>(null);
  const [dragging, setDragging] = useState<'caption' | number | null>(null);
  const [overlayPreview, setOverlayPreview] = useState<Pick<Sticker, 'x' | 'y' | 'px'>>();
  const [activeSticker, setActiveSticker] = useState(0);
  const [stickersOpen, setStickersOpen] = useState(false);
  const [copyUndo, setCopyUndo] = useState<{ place: string; source: string; changes: CaptionCopy[] }>();
  const sceneRequested = useRef<{ started: number; seconds: number }>(null);
  useEffect(() => {
    if (rangeTime === null) return;
    const timer = setInterval(() => {
      const reference = sceneRequested.current;
      if (!reference) return;
      const elapsed = (Date.now()-reference.started)/1000;
      setRangeTime(elapsed < reference.seconds ? elapsed : null);
    }, 60);
    return () => clearInterval(timer);
  }, [rangeTime === null]);
  const [clipIndex, setClipIndex] = useState(0);
  // 분할 장면에서 고른 칸(0부터)
  const [cell, setCell] = useState(0);
  const [orderOpen, setOrderOpen] = useState(false);
  const [fontOpen, setFontOpen] = useState(false);
  // 아코디언: 한 번에 하나만 펼친다(null 이면 모두 접힘).
  const [openSec, setOpenSec] = useState<string | null>(null);
  const toggleSec = (id: string) => setOpenSec((cur) => (cur === id ? null : id));
  // 전환 효과를 골랐을 때 이 미리보기에서 예시로 한 번 보여 주기 위한 진행도(0~1, 재생 중이 아니면 null)
  const [demo, setDemo] = useState<{ id: TransitionId; p: number } | null>(null);
  const demoTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopDemo = () => {
    if (demoTimer.current) clearInterval(demoTimer.current);
    demoTimer.current = null;
  };
  useEffect(() => stopDemo, []);
  const playDemo = (id: TransitionId) => {
    stopDemo();
    if (id === 'none') return setDemo(null);
    let p = 0;
    setDemo({ id, p });
    demoTimer.current = setInterval(() => {
      p += 0.05;
      if (p >= 1) {
        stopDemo();
        setDemo(null);
      } else setDemo({ id, p });
    }, 40);
  };
  const found = locate(ctx.days, placeKey);
  const scene = ctx.timeline.scenes.find((s) => s.placeKey === placeKey);

  const maxW = Math.min(width, 430) - GUTTER * 2;
  const aspect = aspectOf(scene?.aspect);
  const preferredPreviewW = fitWidth(aspect.id, Math.min(keyboardOpen ? 40 : height < 700 ? 85 : 130, maxW * 0.5), maxW);
  // 제목과 하단 버튼 사이의 실제 높이에서 여백을 빼고, 절반 이상을 편집에 남긴다.
  const previewW = editorHeight === undefined
    ? preferredPreviewW
    : Math.max(1, Math.min(preferredPreviewW, (editorHeight - 48) * aspect.ratio / 2));
  const cellDrag = useSplitCellDrag({
    rects: scene?.template?.rects,
    width: previewW,
    height: previewW / aspect.ratio,
    enabled: scene?.mode === 'split' && (scene.clips.length ?? 0) > 1 && !keyboardOpen && !demo && dragging === null && rangeTime === null,
    onSwap: (from, to) => {
      if (!scene || !placeKey) return;
      const a = scene.clips[from].itemId, b = scene.clips[to].itemId;
      ctx.update((draft) => {
        const ids = [...(draft.mediaIds[placeKey] ?? [])];
        const first = ids.indexOf(a), second = ids.indexOf(b);
        if (first < 0 || second < 0) return draft;
        [ids[first], ids[second]] = [ids[second], ids[first]];
        return { ...draft, mediaIds: { ...draft.mediaIds, [placeKey]: ids },
          settings: { ...draft.settings, [placeKey]: { ...(draft.settings[placeKey] ?? defaultSetting()), done: false } } };
      });
      setCell(to);
    },
  });

  if (!found || !scene) {
    return (
      <StepFrame title="장면 순서·자막" step={4} stepLabel="편집" onBack={ctx.back} onClose={ctx.close}>
        <StateCard title="편집할 장면이 없어요" body="이 장소에서 사진이나 동영상을 한 개 이상 골라 주세요." />
      </StepFrame>
    );
  }

  const key = found.place.key;
  const setting = ctx.draft.settings[key] ?? defaultSetting();
  const transition = setting.transition ?? ctx.draft.transition ?? 'none';
  const split = scene.mode === 'split';
  const media = resolveMedia(ctx.draft, found.place).media;
  const idx = Math.min(clipIndex, scene.clips.length - 1);
  const captionKey = split ? 'all' : (scene.clips[idx]?.itemId ?? 'all');

  const filterKey = split ? 'all' : (scene.clips[idx]?.itemId ?? 'all');
  const setFilter = (id: FilterId) => patch(ctx, key, { filters: { ...(setting.filters ?? {}), [filterKey]: id } });
  // 화면 맞춤·자르기는 사진·동영상 한 장씩 정한다(분할은 미리보기에서 칸을 눌러 고른다).
  const curClip = split ? scene.clips[Math.min(cell, scene.clips.length - 1)] : scene.clips[idx];
  const setFrame = (change: Partial<NonNullable<typeof curClip>['frame']>) => {
    if (!curClip) return;
    patch(ctx, key, { frames: { ...(setting.frames ?? {}), [curClip.itemId]: clampFrame({ ...curClip.frame, ...change }) } });
  };
  const partLength = split ? scene.seconds : scene.clips[idx]?.seconds ?? 1;
  const partOffset = split ? 0 : scene.clips.slice(0, idx).reduce((sum, clip) => sum+clip.seconds, 0);
  const captionStyle = ctx.draft.captionStyle ?? captionDefaults(setting.fontId, setting.captionPosition);
  const lines = boundCaptionLines(setting.captionLines?.[captionKey], partLength) ??
    [{ text: setting.captions[captionKey] ?? '', from: 0, to: partLength }];
  const stickers = setting.stickers?.[captionKey] ?? [];
  const pickedSticker = stickers[activeSticker];
  const addSticker = (emoji: Sticker['emoji']) => {
    if (stickers.length >= 3) return;
    setStickersOpen(false);
    setRangeTime(null);
    stopDemo();
    setDemo(null);
    setActiveSticker(stickers.length);
    setDragging(stickers.length);
    patch(ctx, key, { stickers: { ...setting.stickers, [captionKey]: [...stickers, newSticker(emoji, stickers)] } });
  };
  const placeLabel = ctx.draft.placeLabel ?? labelDefaults;
  const setGlobal = (changes: Partial<typeof ctx.draft>) => ctx.update((draft) => {
    const settings = { ...draft.settings };
    for (const { place } of selectedPlaces(draft, ctx.days))
      settings[place.key] = { ...(settings[place.key] ?? defaultSetting()), done: false };
    return { ...draft, ...changes, settings };
  });
  const setCaptionStyle = (changes: Partial<CaptionStyle>) => setGlobal({ captionStyle: { ...captionStyle, ...changes } });
  const setCaptionLines = (next: CaptionLine[]) => patch(ctx, key, { captionLines: { ...setting.captionLines, [captionKey]: next } });
  const setLine = (index: number, changes: Partial<CaptionLine>) => setCaptionLines(lines.map((line, i) => i === index ? { ...line, ...changes } : line));
  const setSticker = (index: number, changes: Partial<Sticker>) =>
    patch(ctx, key, { stickers: { ...setting.stickers, [captionKey]: stickers.map((sticker, i) => i === index ? { ...sticker, ...changes } : sticker) } });
  const jump = (index: number) => {
    setClipIndex(index); setRangeTime(null); setDragging(null); setOverlayPreview(undefined); setActiveSticker(0);
  };
  const copyLater = () => {
    const changes = copyCaptions(lines, scene.clips.slice(idx + 1), setting.captionLines);
    setCopyUndo({ place: key, source: captionKey, changes });
    patch(ctx, key, { captionLines: { ...setting.captionLines, ...Object.fromEntries(changes.map(({ id, applied }) => [id, applied])) } });
  };
  const undoCopy = () => {
    if (copyUndo?.place !== key || copyUndo.source !== captionKey) return;
    patch(ctx, key, { captionLines: undoCaptionCopy(setting.captionLines, copyUndo.changes) });
    setCopyUndo(undefined);
  };
  const playClip = () => {
    if (rangeTime !== null) { setRangeTime(null); return; }
    stopDemo(); setDemo(null); setDragging(null);
    sceneRequested.current = { started: Date.now(), seconds: partLength };
    setRangeTime(0);
  };
  const presented = overlayPreview && dragging !== null
    ? dragging === 'caption'
      ? { ...scene, captionStyle: { ...captionStyle, ...overlayPreview } }
      : split
        ? { ...scene, stickers: stickers.map((sticker, i) => i === dragging ? { ...sticker, ...overlayPreview } : sticker) }
        : { ...scene, clips: scene.clips.map((clip, i) => i === idx
          ? { ...clip, stickers: stickers.map((sticker, n) => n === dragging ? { ...sticker, ...overlayPreview } : sticker) } : clip) }
    : scene;

  // 사진만 고른 장면에서만 초를 직접 고른다. 분할은 장면 전체 길이, 이어 재생은 사진 한 장의 길이다.
  const photoSec = split ? clampPhotoSec(setting.lengthSec ?? PHOTO_SPLIT_SEC) : clampPhotoSec(setting.photoSec ?? PHOTO_SEQUENCE_SEC);
  const setPhotoSec = (v: number) => patch(ctx, key, split ? { lengthSec: clampPhotoSec(v) } : { photoSec: clampPhotoSec(v) });

  // 이어 재생 중인 동영상 한 개의 사용 길이·구간(단일 동영상 포함). 분할 장면은 공통 길이 화면에서 맞춘다.
  const curMedia = !split ? media[idx] : undefined;
  const curVideo = curMedia && curMedia.item.kind === 'video' && (curMedia.seconds ?? 0) > 0 ? curMedia : undefined;
  const curLen = curVideo ? videoLength(curVideo, setting) : 0;
  const setVideoLen = (v: number) => {
    if (!curVideo) return;
    const orig = curVideo.seconds ?? 0;
    const len = Math.max(1, Math.min(orig, v));
    const id = curVideo.item.id;
    // 길이를 줄이면 사용 구간이 원본 밖으로 나가지 않게 시작 위치도 맞춘다.
    patch(ctx, key, {
      videoLen: { ...(setting.videoLen ?? {}), [id]: len },
      videoStart: { ...setting.videoStart, [id]: Math.min(setting.videoStart[id] ?? 0, Math.max(0, orig - len)) },
    });
  };

  const reorder = (from: number, to: number) => {
    const ids = moveItem(media.map((m) => m.item.id), from, to);
    ctx.update((d) => ({
      ...d,
      mediaIds: { ...d.mediaIds, [key]: ids },
      settings: { ...d.settings, [key]: { ...(d.settings[key] ?? defaultSetting()), done: false } },
    }));
  };

  const complete = () => {
    ctx.update((d) => ({ ...d, settings: { ...d.settings, [key]: { ...(d.settings[key] ?? defaultSetting()), done: true } } }));
    // 아직 끝내지 않은 다음 장소가 있으면 그 장소의 사진·동영상 선택으로, 없으면 전체 구성으로 간다.
    const all = selectedPlaces(ctx.draft, ctx.days);
    const at = all.findIndex((x) => x.place.key === key);
    const rest = [...all.slice(at + 1), ...all.slice(0, at)];
    const nextPlace = rest.find((x) => !(ctx.draft.settings[x.place.key]?.done));
    if (nextPlace) ctx.replace({ step: 'media', placeKey: nextPlace.place.key });
    else ctx.replace({ step: 'compose' });
  };

  const canvasW = fitWidth(scene.aspect, Math.min(130, maxW * 0.5), maxW);
  const previewScale = previewW / canvasW;
  const places = selectedPlaces(ctx.draft, ctx.days);
  const nextPlace = places[places.findIndex(({ place }) => place.key === key)+1];
  const modeLabel = split ? `${scene.clips.length}분할 · 칸 배치 편집 ›` : '이어 재생 · 순서 편집 ›';
  const dateStr = found.day.date.replace(/-/g, '.');
  const sceneAction = [styles.sceneAction, { flexBasis: 120 * fontScale + 16 }];

  return (
    <StepFrame
      title="장면 순서·자막"
      step={4}
      stepLabel="편집"
      context={`${shortDotDateLabel(found.day.date)} · ${found.place.place.name}`}
      onBack={ctx.back}
      onClose={ctx.close}
      toast={ctx.toastMessage}
      scroll={false}
      compact={keyboardOpen}
      showNotices={false}
      onBodyLayout={({ nativeEvent }) => setEditorHeight(nativeEvent.layout.height)}
      footer={<FooterButtons label="이 장소 완료" onPress={complete} />}
    >
      <View style={styles.center}>
        <View ref={cellDrag.preview} collapsable={false} {...cellDrag.panHandlers} testID="vlog-edit-preview" style={{ width: previewW, height: previewW / aspectOf(scene.aspect).ratio, overflow: 'hidden' }}>
        <View style={{ width: canvasW, transform: [{ scale: previewScale }], transformOrigin: 'top left' }}>
        {demo ? (
          // 전환 예시: 앞 장면(첫 장면이면 어두운 바탕)에서 이 장면으로 넘어오는 모습
          <TransitionStage
            scene={scene}
            prev={ctx.timeline.scenes[ctx.timeline.scenes.indexOf(scene) - 1]}
            width={canvasW}
            localSec={split ? 0 : scene.clips.slice(0, idx).reduce((s, c) => s + c.seconds, 0)}
            transition={demo.id}
            progress={demo.p}
          />
        ) : (
          <SceneCanvas scene={presented} width={canvasW} localSec={partOffset + (rangeTime ?? 0)}
            playing={rangeTime !== null} clipIndex={split ? undefined : idx}
            selectedCell={split ? cell : undefined} targetCell={cellDrag.target} onBeginCellDrag={cellDrag.begin}
            onSelectCell={split && dragging === null && rangeTime === null ? setCell : undefined} />
        )}
        </View>
        {dragging !== null && (dragging === 'caption' || stickers[dragging]) && <OverlayGesture
          value={dragging === 'caption' ? captionStyle : stickers[dragging]} sticker={dragging !== 'caption'}
          width={previewW} height={previewW/aspectOf(scene.aspect).ratio} onPreview={setOverlayPreview}
          onApply={(value) => {
            if (dragging === 'caption') setCaptionStyle(value);
            else setSticker(dragging, value);
          }} />}
        </View>
      </View>

      <ScrollView ref={settingsScroll} testID="vlog-edit-settings" onLayout={revealCaption}
        keyboardShouldPersistTaps="handled" style={styles.settings} contentContainerStyle={styles.settingsContent}>
      {notices}
      {!keyboardOpen && <Pressable style={{ minWidth: 48, minHeight: 48, justifyContent: 'center' }} onPress={() => setOrderOpen(true)} accessibilityRole="button" hitSlop={8} disabled={media.length < 2}>
        <Heading title={media.length < 2 ? '단일 재생' : modeLabel} />
      </Pressable>}

      {!keyboardOpen && <View style={styles.sceneActions}>
        <View style={styles.sceneActionRow}>
          <ActionButton label={rangeTime === null ? '▶ 장면 재생' : '장면 정지'} tone="secondary" onPress={playClip} style={sceneAction} />
          {!!splitTemplatesFor(media.length).length && <ActionButton label="템플릿 바꾸기" tone="secondary"
            onPress={() => ctx.go({ step: 'template', placeKey: key, editTool: true })} style={sceneAction} />}
        </View>
        {ctx.history && <View style={styles.sceneActionRow}>
          <ActionButton label="되돌리기" disabled={!ctx.history.canUndo} tone="secondary" onPress={ctx.history.undo} style={sceneAction} />
          <ActionButton label="다시 적용" disabled={!ctx.history.canRedo} tone="secondary" onPress={ctx.history.redo} style={sceneAction} />
        </View>}
      </View>}
      {!keyboardOpen && (split ? (
        <View style={styles.navRow}>
          <Text style={styles.navText}>장면 1 / 1  {scene.seconds}초</Text>
          {media.some((m) => m.item.kind === 'video') ? (
            <Pressable style={{ minWidth: 48, minHeight: 48, justifyContent: 'center' }} onPress={() => ctx.go({ step: 'length', placeKey: key, editTool: true })} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.link}> · 길이 변경 ›</Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.navRow}>
          <Pressable onPress={() => jump(Math.max(0, idx - 1))} disabled={idx === 0} accessibilityRole="button" hitSlop={8} style={[styles.navButton, idx === 0 && styles.off]}>
            <Text style={styles.link}>‹ 이전</Text>
          </Pressable>
          <Text style={styles.navText}>  장면 {idx + 1} / {scene.clips.length}  </Text>
          <Pressable
            onPress={() => jump(Math.min(scene.clips.length - 1, idx + 1))}
            disabled={idx >= scene.clips.length - 1}
            accessibilityRole="button"
            hitSlop={8}
            style={[styles.navButton, idx >= scene.clips.length - 1 && styles.off]}
          >
            <Text style={styles.link}>다음 ›</Text>
          </Pressable>
        </View>
      ))}

      {!keyboardOpen && !split && scene.clips.length > 1 && <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        {scene.clips.map((clip, index) => <Pressable key={clip.itemId} accessibilityRole="tab" accessibilityState={{ selected: idx === index }}
          accessibilityLabel={`장면 ${index + 1}`} onPress={() => jump(index)} style={{ width: 54, height: 48, borderWidth: 2, borderColor: idx === index ? colors.primary : 'transparent' }}>
          <SafeImage source={clip.image} style={StyleSheet.absoluteFill} />
        </Pressable>)}
      </ScrollView>}
      {nextPlace && <ActionButton label="다음 장소 편집" tone="secondary" onPress={() => ctx.replace({
        step: resolveMedia(ctx.draft, nextPlace.place).media.length ? 'edit' : 'media', placeKey: nextPlace.place.key,
      })} />}
      <Accordion
        id="caption"
        onBodyLayout={(event) => {
          captionBodyY.current = event.nativeEvent.layout.y;
          if (captionJustOpened.current) {
            captionJustOpened.current = false;
            settingsScroll.current?.scrollTo({ y: captionY.current, animated: true });
          } else revealCaption();
        }}
        onLayout={(event) => { captionY.current = event.nativeEvent.layout.y; revealCaption(); }}
        open={openSec === 'caption'}
        onToggle={(id) => { captionJustOpened.current = openSec !== id; toggleSec(id); }}
        title={split ? '이 장면 자막 (선택) · 분할 화면 전체에 1개' : '이 장면 자막 (선택)'}
        summary={lines.find((line) => line.text.trim())?.text || '없음'}
      >
        {lines.map((line, index) => <View key={index} style={{ gap: 3 }}>
          <TextInput onFocus={() => { captionFocused.current = true; revealCaption(); }}
            onBlur={() => { captionFocused.current = false; }} value={line.text}
            onChangeText={(text) => setLine(index, { text })} placeholder={index ? `자막 ${index+1}` : '자막을 입력하세요'}
            placeholderTextColor={colors.textMuted} maxLength={40} style={styles.input}
            accessibilityLabel={index === 0 ? '이 장면 자막' : `자막 ${index+1}`} />
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <VlogNumber label={`자막 ${index+1} 시작(초)`} value={line.from} min={0} max={Math.max(0, line.to-.1)} precision={2} onChange={(from) => setLine(index, { from })} />
            <VlogNumber label={`자막 ${index+1} 끝(초)`} value={line.to} min={line.from+.05} max={partLength} precision={2} onChange={(to) => setLine(index, { to })} />
            {lines.length > 1 && <ActionButton label={`자막 ${index+1} 지우기`} tone="secondary" onPress={() => setCaptionLines(lines.filter((_, i) => i !== index))} />}
          </View>
        </View>)}
        {lines.length < 3 && <ActionButton label="자막 줄 추가" tone="secondary"
          onPress={() => setCaptionLines(splitCaptionTime([...lines, { text: '', from: 0, to: partLength }], partLength))} />}
        {lines.length > 1 && <ActionButton label="자막 구간 균등 분할" tone="secondary" onPress={() => setCaptionLines(splitCaptionTime(lines, partLength))} />}
        {copyUndo?.place === key && copyUndo.source === captionKey
          ? <ActionButton label="뒤 장면 적용 취소" tone="secondary" onPress={undoCopy} />
          : !split && idx < scene.clips.length-1 && <ActionButton label="뒤 장면에도 자막 넣기" tone="secondary" onPress={copyLater} />}
      </Accordion>

      {media.some((item) => item.item.kind === 'photo') && <Accordion
        id="photo-motion" title="사진 움직임" summary={motionOf(setting.motion ?? ctx.draft.motion).label}
        open={openSec === 'photo-motion'} onToggle={() => toggleSec('photo-motion')}>
        <View style={styles.transBox}>
          {MOTIONS.map((motion) => {
            const selected = (setting.motion ?? ctx.draft.motion ?? 'none') === motion.id;
            return <Pressable key={motion.id} accessibilityRole="radio" accessibilityState={{ selected }}
              onPress={() => patch(ctx, key, { motion: motion.id })}
              style={[styles.transChip, selected && styles.transChipOn]}>
              <Text style={[styles.transLabel, selected && styles.transLabelOn]}>{motion.label}</Text>
            </Pressable>;
          })}
        </View>
      </Accordion>}
      {curVideo ? <>
        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.label}>동영상 길이</Text>
            <Text style={styles.value}>
              원본 {curVideo.seconds}초 중 {curLen}초 사용
              {(setting.videoStart[curVideo.item.id] ?? 0) > 0 ? ` · ${setting.videoStart[curVideo.item.id]}초부터` : ''}
            </Text>
            {(curVideo.seconds ?? 0) > curLen ? (
              <Pressable style={{ minWidth: 48, minHeight: 48, justifyContent: 'center' }} onPress={() => ctx.go({ step: 'trim', placeKey: key, editTool: true, clipId: curVideo.item.id })} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.link}>구간 이동 ›</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.stepBtns}>
            <Pressable onPress={() => setVideoLen(curLen - 1)} disabled={curLen <= 1} accessibilityRole="button" accessibilityLabel="1초 줄이기" style={[styles.mini, curLen <= 1 && styles.off]}>
              <Text style={styles.miniText}>−</Text>
            </Pressable>
            <Text style={styles.secValue}>{curLen}초</Text>
            <Pressable onPress={() => setVideoLen(curLen + 1)} disabled={curLen >= (curVideo.seconds ?? 0)} accessibilityRole="button" accessibilityLabel="1초 늘리기" style={[styles.mini, curLen >= (curVideo.seconds ?? 0) && styles.off]}>
              <Text style={styles.miniText}>+</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.transBox}>
          <Text style={styles.label}>재생 속도</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {VIDEO_SPEEDS.map((speed) => {
              const selected = (setting.videoSpeed?.[curVideo.item.id] ?? 1) === speed;
              return <Pressable key={speed} accessibilityRole="radio" accessibilityState={{ selected }}
                onPress={() => patch(ctx, key, { videoSpeed: { ...setting.videoSpeed, [curVideo.item.id]: speed } })}
                style={[styles.transChip, selected && styles.transChipOn]}>
                <Text style={[styles.transLabel, selected && styles.transLabelOn]}>{speed}배</Text>
              </Pressable>;
            })}
          </View>
        </View>
      </> : null}

      {isPhotoOnly(media) && media.length > 0 ? (
        <View style={styles.toggleRow}>
          <View style={styles.toggleText}>
            <Text style={styles.label}>사진 길이</Text>
            <Text style={styles.value}>{split ? '분할 화면이 함께 보이는 시간' : '사진 한 장을 보여 주는 시간'} · 장면 {scene.seconds}초</Text>
          </View>
          <View style={styles.stepBtns}>
            <Pressable onPress={() => setPhotoSec(photoSec - 1)} disabled={photoSec <= MIN_PHOTO_SEC} accessibilityRole="button" accessibilityLabel="1초 줄이기" style={[styles.mini, photoSec <= MIN_PHOTO_SEC && styles.off]}>
              <Text style={styles.miniText}>−</Text>
            </Pressable>
            <Text style={styles.secValue}>{photoSec}초</Text>
            <Pressable onPress={() => setPhotoSec(photoSec + 1)} disabled={photoSec >= MAX_PHOTO_SEC} accessibilityRole="button" accessibilityLabel="1초 늘리기" style={[styles.mini, photoSec >= MAX_PHOTO_SEC && styles.off]}>
              <Text style={styles.miniText}>+</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Accordion
        id="filter"
        open={openSec === 'filter'}
        onToggle={toggleSec}
        title={`색감 효과 ${split ? '(분할 장면 전체)' : '(지금 보는 장면)'}`}
        summary={FILTERS.find((f) => f.id === (setting.filters?.[filterKey] ?? 'none'))?.label ?? ''}
      >
        <View style={styles.transRow}>
          {FILTERS.map((f) => {
            const on = (setting.filters?.[filterKey] ?? 'none') === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setFilter(f.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={[styles.transChip, on && styles.transChipOn]}
              >
                <Text style={[styles.transLabel, on && styles.transLabelOn]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.value}>원본 파일은 바뀌지 않고, 영상으로 만들 때만 적용돼요.</Text>
      </Accordion>

      {curClip ? (
        <Accordion
          id="fit"
          open={openSec === 'fit'}
          onToggle={toggleSec}
          title={`화면 맞춤 ${split ? `(${Math.min(cell, scene.clips.length - 1) + 1}번 칸)` : '(지금 보는 장면)'}`}
          summary={curClip.frame.fit === 'fill' ? '채우기' : '맞춤'}
        >
          {split ? <Text style={styles.value}>위 미리보기에서 칸을 눌러 고른 뒤 조절하세요.</Text> : null}
          <View style={styles.transRow}>
            {([['fill', '채우기'], ['contain', '맞춤']] as const).map(([id, label]) => {
              const on = curClip.frame.fit === id;
              return (
                <Pressable key={id} onPress={() => setFrame({ fit: id })} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.transChip, on && styles.transChipOn]}>
                  <Text style={[styles.transLabel, on && styles.transLabelOn]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          {curClip.frame.fit === 'contain' ? (
            <>
              <Text style={styles.value}>여백 모양</Text>
              <View style={styles.transRow}>
                {BG_OPTIONS.map((b) => {
                  const on = curClip.frame.bg === b.id;
                  return (
                    <Pressable key={b.id} onPress={() => setFrame({ bg: b.id })} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.transChip, on && styles.transChipOn]}>
                      <Text style={[styles.transLabel, on && styles.transLabelOn]}>{b.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </Accordion>
      ) : null}

      <Accordion
        id="show"
        open={openSec === 'show'}
        onToggle={toggleSec}
        title="날짜·장소명 표시"
        summary={`날짜 ${setting.showDate ? '켬' : '끔'} · 장소명 ${setting.showPlace ? '켬' : '끔'}`}
      >
      <Row label="날짜 표시" value={dateStr}>
        <Switch style={{ minWidth: 48, minHeight: 48 }} value={setting.showDate} onValueChange={(v) => patch(ctx, key, { showDate: v })} trackColor={{ true: colors.primary }} accessibilityLabel="날짜 표시" />
      </Row>
      <Row label="장소명 표시" value={found.place.place.name}>
        <Switch style={{ minWidth: 48, minHeight: 48 }} value={setting.showPlace} onValueChange={(v) => patch(ctx, key, { showPlace: v })} trackColor={{ true: colors.primary }} accessibilityLabel="장소명 표시" />
      </Row>
      <VlogChoices label="장소 라벨 위치" value={placeLabel.pos} items={[{id:'top',label:'위'},{id:'bottom',label:'아래'}]} onChange={(pos) => setGlobal({ placeLabel: { ...placeLabel, pos } })} />
      <VlogChoices label="장소 라벨 배경" value={placeLabel.bg} items={CAPTION_BGS} onChange={(bg) => setGlobal({ placeLabel: { ...placeLabel, bg } })} />
      <VlogChoices label="장소 라벨 등장" value={placeLabel.anim} items={animationOptions} onChange={(anim) => setGlobal({ placeLabel: { ...placeLabel, anim } })} />
      <Row label="장소명 앞에 핀 표시" value=""><Switch accessibilityLabel="장소명 앞에 핀 표시" value={placeLabel.pin}
        onValueChange={(pin) => setGlobal({ placeLabel: { ...placeLabel, pin } })} /></Row>
      <Row label="장면 시작에만 표시" value=""><Switch accessibilityLabel="장면 시작에만 장소 라벨 표시" value={placeLabel.onlyAtStart}
        onValueChange={(onlyAtStart) => setGlobal({ placeLabel: { ...placeLabel, onlyAtStart } })} /></Row>
      </Accordion>

      <Accordion id="caption-look" title="자막 모양" summary="위치·크기·색" open={openSec === 'caption-look'} onToggle={toggleSec}>
        <VlogChoices label="자막 위치" items={[{id:'top',label:'위'},{id:'center',label:'가운데'},{id:'bottom',label:'아래'}] as const}
          value={captionStyle.y < .25 ? 'top' : captionStyle.y > .7 ? 'bottom' : 'center'}
          onChange={(position) => setCaptionStyle({ x: .5, y: captionDefaults(setting.fontId, position).y })} />
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <ActionButton label="−2" accessibilityLabel="글자 2px 줄이기" tone="secondary" disabled={captionStyle.px <= 24}
            onPress={() => setCaptionStyle({ px: Math.max(24, captionStyle.px - 2) })} />
          <VlogNumber label="자막 크기(px)" value={captionStyle.px} min={24} max={120} onChange={(px) => setCaptionStyle({ px })} />
          <ActionButton label="+2" accessibilityLabel="글자 2px 늘리기" tone="secondary" disabled={captionStyle.px >= 120}
            onPress={() => setCaptionStyle({ px: Math.min(120, captionStyle.px + 2) })} />
        </View>
        <VlogChoices label="자막 글자색" value={captionStyle.color} items={CAPTION_COLORS} onChange={(color) => setCaptionStyle({ color })} />
        <VlogChoices label="자막 배경" value={captionStyle.bg} items={CAPTION_BGS} onChange={(bg) => setCaptionStyle({ bg })} />
        <VlogChoices label="자막 등장" value={captionStyle.anim} items={animationOptions} onChange={(anim) => setCaptionStyle({ anim })} />
        <ActionButton label={dragging === 'caption' ? '자막 위치 조절 완료' : '미리보기에서 자막 끌기'} tone="secondary"
          onPress={() => { setRangeTime(null); setDragging(dragging === 'caption' ? null : 'caption'); }} />
      </Accordion>

      <Accordion id="stickers" title="스티커" summary={`${stickers.length}/3`} open={openSec === 'stickers'} onToggle={toggleSec}>
        <ActionButton label={`스티커 추가 · ${stickers.length}/3개`} tone="secondary" disabled={stickers.length >= 3} onPress={() => setStickersOpen(true)} />
        {!!stickers.length && <VlogChoices label="스티커 선택" value={String(activeSticker)}
          items={stickers.map((sticker, index) => ({ id: String(index), label: `${index+1} ${sticker.emoji}` }))}
          onChange={(index) => { setActiveSticker(Number(index)); setDragging(null); }} />}
        {pickedSticker && <>
          <VlogChoices label="스티커 크기" value={String(pickedSticker.px)} items={STICKER_SIZES}
            onChange={(id) => setSticker(activeSticker, { px: Number(id) })} />
          <VlogNumber label="스티커 크기(px)" value={pickedSticker.px} min={24} max={420} onChange={(px) => setSticker(activeSticker, { px })} />
          <ActionButton label={dragging === activeSticker ? '옮기기 끝내기' : '스티커 옮기기'} tone="secondary"
            onPress={() => { setRangeTime(null); setDragging(dragging === activeSticker ? null : activeSticker); }} />
          <ActionButton label="이 스티커 지우기" tone="secondary" onPress={() => {
            setDragging(null); setActiveSticker(0);
            patch(ctx, key, { stickers: { ...setting.stickers, [captionKey]: stickers.filter((_, i) => i !== activeSticker) } });
          }} />
        </>}
      </Accordion>

      <Pressable onPress={() => setFontOpen(true)} accessibilityRole="button" style={styles.fontRow}>
        <Text style={styles.label}>글씨체</Text>
        <Text style={styles.link}>{fontOf(captionStyle.fontId).label} ›</Text>
      </Pressable>

      <Accordion
        id="transition"
        open={openSec === 'transition'}
        onToggle={toggleSec}
        title="장면 전환 (이 장면이 시작될 때)"
        summary={TRANSITIONS.find((x) => x.id === transition)?.label ?? ''}
      >
        <View style={styles.transRow}>
          {TRANSITIONS.map((tr) => {
            const on = transition === tr.id;
            return (
              <Pressable
                key={tr.id}
                onPress={() => {
                  patch(ctx, key, { transition: tr.id });
                  playDemo(tr.id);
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${tr.label} ${tr.desc}`}
                style={[styles.transChip, on && styles.transChipOn]}
              >
                <Text style={[styles.transLabel, on && styles.transLabelOn]}>{tr.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable style={{ minWidth: 48, minHeight: 48, justifyContent: 'center' }} onPress={() => playDemo(transition)} disabled={transition === 'none'} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.link, transition === 'none' && styles.off]}>▶ 전환 미리보기 다시 보기</Text>
        </Pressable>
        <Text style={styles.value}>
          {TRANSITIONS.find((x) => x.id === transition)?.desc}
          {ctx.timeline.scenes[0]?.placeKey === key ? ' · 첫 장면은 앞 장면이 없어 전환이 보이지 않아요.' : ''}
        </Text>
      </Accordion>

      </ScrollView>

      <OrderSheet
        visible={orderOpen}
        onClose={() => setOrderOpen(false)}
        items={media.map((m) => ({ id: m.item.id, image: m.item.imageUrl, kind: m.item.kind }))}
        onMove={reorder}
      />
      <FontSheet
        visible={fontOpen}
        current={captionStyle.fontId}
        sceneText={lines.find((line) => line.text.trim())?.text || FONT_SAMPLE}
        onClose={() => setFontOpen(false)}
        onApply={(fontId) => {
          setFontOpen(false);
          ctx.update((draft) => ({
            ...applyFont(draft, selectedPlaces(draft, ctx.days).map(({ place }) => place.key), fontId),
            captionStyle: { ...captionStyle, fontId },
          }));
        }}
      />
      <Modal visible={stickersOpen} transparent animationType="fade" onRequestClose={() => setStickersOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setStickersOpen(false)} accessibilityLabel="닫기" />
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>스티커 고르기 · {stickers.length}/3개</Text>
            <View style={[styles.transRow, { flexWrap: 'wrap' }]}>{STICKERS.map((emoji) => <Pressable key={emoji} accessibilityRole="button"
              accessibilityLabel={`${emoji} 스티커 추가`} disabled={stickers.length >= 3} onPress={() => addSticker(emoji)}
              style={[styles.transChip, { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' }]}>
              <Text style={{ fontSize: 24 }}>{emoji}</Text>
            </Pressable>)}</View>
          </View>
        </View>
      </Modal>
    </StepFrame>
  );
}

/** 접고 펼치는 설정 묶음. 접힌 상태에서도 지금 고른 값을 요약으로 보여 준다. */
function Accordion({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
  onLayout,
  onBodyLayout,
}: {
  onBodyLayout?: import('react-native').ViewProps['onLayout'];
  onLayout?: import('react-native').ViewProps['onLayout'];
  id: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: (id: string) => void;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.acc} onLayout={onLayout}>
      <Pressable onPress={() => onToggle(id)} accessibilityRole="button" accessibilityLabel={title} accessibilityValue={{ text: summary }} accessibilityState={{ expanded: open }} style={styles.accHead}>
        <View style={styles.accTitleBox}>
          <Text style={styles.label}>{title}</Text>
          {open ? null : (
            <Text style={styles.value} numberOfLines={1}>
              {summary}
            </Text>
          )}
        </View>
        <Text accessible={false} importantForAccessibility="no" style={styles.link}>{open ? '▲' : '▼'}</Text>
      </Pressable>
      {open ? <View style={styles.accBody} onLayout={onBodyLayout}>{children}</View> : null}
    </View>
  );
}

function Row({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleText}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** 칸 배치·재생 순서를 위아래로 바꾸는 하단 시트. 원본 기록 순서는 바뀌지 않는다. */
function OrderSheet({
  visible,
  onClose,
  items,
  onMove,
}: {
  visible: boolean;
  onClose: () => void;
  items: { id: string; image: string | number; kind: 'photo' | 'video' }[];
  onMove: (from: number, to: number) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="닫기" />
      <View style={styles.sheetWrap} pointerEvents="box-none">
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>순서 바꾸기</Text>
          <Text style={styles.value}>이어 재생은 재생 순서, 분할은 칸 위치(왼쪽 위부터)가 바뀌어요.</Text>
          {items.map((it, i) => (
            <View key={it.id} style={styles.orderRow}>
              <Text style={styles.orderNo}>{i + 1}</Text>
              <View style={styles.orderThumb}>
                <SafeImage source={it.image} style={StyleSheet.absoluteFill} compact />
              </View>
              <Text style={styles.orderKind}>{it.kind === 'video' ? '동영상' : '사진'}</Text>
              <Pressable onPress={() => onMove(i, i - 1)} disabled={i === 0} accessibilityRole="button" accessibilityLabel="위로" style={[styles.mini, i === 0 && styles.off]}>
                <Text style={styles.miniText}>↑</Text>
              </Pressable>
              <Pressable onPress={() => onMove(i, i + 1)} disabled={i === items.length - 1} accessibilityRole="button" accessibilityLabel="아래로" style={[styles.mini, i === items.length - 1 && styles.off]}>
                <Text style={styles.miniText}>↓</Text>
              </Pressable>
            </View>
          ))}
          <ActionButton label="완료" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

/** 영상 전체에 적용할 글씨체를 고르고 현재 글씨체와 비교한다. */
function FontSheet({
  visible,
  current,
  sceneText,
  onClose,
  onApply,
}: {
  visible: boolean;
  current: FontId;
  sceneText: string;
  onClose: () => void;
  onApply: (font: FontId) => void;
}) {
  const [picked, setPicked] = useState<FontId>(current);
  const [group, setGroup] = useState(fontGroup(current));
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onShow={() => { setPicked(current); setGroup(fontGroup(current)); }}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="닫기" />
      <View style={styles.sheetWrap} pointerEvents="box-none">
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>자막 글씨체</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {([{ id: current, label: '지금' }, { id: picked, label: '바꾼 뒤' }]).map(({ id, label }) => <View key={label} style={{ flex: 1 }}>
              <Text style={styles.value}>{label} · {fontOf(id).label}</Text>
              <View style={styles.sample}>
                <Text style={[styles.sampleText, fontOf(id).style]}>{sceneText}</Text>
              </View>
            </View>)}
          </View>
          <VlogChoices label="글씨체 묶음" value={group} items={FONT_GROUPS.map((id) => ({ id, label: id }))} onChange={setGroup} />
          <ScrollView key={group} style={{ maxHeight: 250 }}>{FONTS.filter((f) => fontGroup(f.id) === group).map((f) => (
            <Pressable
              key={f.id}
              onPress={() => setPicked(f.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected: picked === f.id }}
              style={[styles.fontOption, picked === f.id && styles.fontOptionOn]}
            >
              <Text style={[styles.fontOptionText, picked === f.id && { color: colors.primary }]}>
                {f.label}   <Text style={f.style}>{FONT_SAMPLE}</Text>
              </Text>
              <Text style={styles.fontMark}>{picked === f.id ? '✓' : '○'}</Text>
            </Pressable>
          ))}</ScrollView>
          <ActionButton label="모든 장면에 적용" onPress={() => onApply(picked)} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  settings: { flex: 1, minHeight: 0 },
  settingsContent: { gap: 4, paddingBottom: 24 },
  sceneActions: { gap: 8 },
  sceneActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sceneAction: { flexGrow: 1, flexShrink: 1, maxWidth: '100%', paddingHorizontal: 8 },
  navButton: { minHeight: 48, minWidth: 48, justifyContent: 'center' },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  navText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  link: { fontSize: 13, fontWeight: '700', color: colors.primary },
  off: { opacity: 0.35 },
  transBox: { gap: 8 },
  // 카드 대신 가로로 꽉 찬 구분선만 둔다.
  acc: { borderBottomWidth: 1, borderBottomColor: colors.surface },
  accHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52 },
  accTitleBox: { flex: 1, gap: 2 },
  accBody: { gap: 8, paddingBottom: 14 },
  transRow: { flexDirection: 'row', gap: 6 },
  transChip: { flex: 1, minHeight: 48, borderRadius: radius.item, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  transChipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  transLabel: { fontSize: 13, fontWeight: '700', color: colors.textSub },
  transLabelOn: { color: colors.primary },
  stepBtns: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  secValue: { minWidth: 36, textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.text },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48 },
  toggleText: { flex: 1, gap: 2 },
  label: { fontSize: 14, fontWeight: '800', color: colors.text },
  value: { fontSize: 12, color: colors.textSub },
  input: { backgroundColor: colors.surface, borderRadius: radius.item, paddingHorizontal: 16, minHeight: 52, fontSize: 15, color: colors.text },
  fontRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(25,31,40,0.4)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 430, backgroundColor: colors.bg, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, padding: 20, gap: 10, boxShadow: shadow.float },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  sample: { backgroundColor: colors.ink, borderRadius: radius.item, padding: 16, alignItems: 'center' },
  sampleText: { fontSize: 16, color: colors.onPrimary },
  fontOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, borderRadius: radius.item, borderWidth: 1.5, borderColor: 'transparent', paddingHorizontal: 14, minHeight: 48 },
  fontOptionOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  fontOptionText: { fontSize: 13, fontWeight: '700', color: colors.text },
  fontMark: { fontSize: 15, color: colors.primary },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  orderNo: { width: 20, fontSize: 14, fontWeight: '800', color: colors.primary, textAlign: 'center' },
  orderThumb: { width: 48, height: 48, borderRadius: 8, overflow: 'hidden', backgroundColor: colors.surface },
  orderKind: { flex: 1, fontSize: 13, color: colors.textSub },
  mini: { width: 48, height: 48, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  miniText: { fontSize: 16, fontWeight: '800', color: colors.text },
});
