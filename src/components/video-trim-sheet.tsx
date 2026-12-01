import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Button, P, Sheet, useAction } from './ui';

export type TrimTarget = { uri: string; name: string; durationMs?: number; clientFileId?: string; selectionIndex?: number };

export function VideoTrimSheet({ target, onClose, onApply }: {
  target: TrimTarget;
  onClose: () => void;
  onApply: (startMs: number, endMs: number) => Promise<void>;
}) {
  const [duration, setDuration] = useState((target.durationMs ?? 0) / 1000);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(Math.min(60, duration));
  const [playing, setPlaying] = useState(false);
  const [bound, setBound] = useState<'start' | 'end'>('start');
  const [trackWidth, setTrackWidth] = useState(0);
  const player = useVideoPlayer(target.uri, (video) => { video.timeUpdateEventInterval = 0.1; });
  const action = useAction({ inlineRetry: false });
  useEffect(() => {
    const source = player.addListener('sourceLoad', ({ duration: seconds }) => {
      if (seconds > 0) { setDuration(seconds); setEnd(Math.min(60, seconds)); }
    });
    return () => source.remove();
  }, [player]);
  useEffect(() => {
    const stop = player.addListener('timeUpdate', ({ currentTime }) => {
      if (playing && currentTime >= end) { player.pause(); player.currentTime = start; setPlaying(false); }
    });
    return () => stop.remove();
  }, [player, playing, start, end]);
  function setPoint(bound: 'start' | 'end', value: number) {
    if (action.busy) return;
    player.pause();
    setPlaying(false);
    if (bound === 'start') {
      const next = Math.max(0, Math.min(end - 0.5, value));
      setStart(next);
      setEnd(Math.min(end, next + 60));
      player.currentTime = next;
    } else {
      const next = Math.min(duration, Math.max(start + 0.5, value));
      setEnd(next);
      setStart(Math.max(start, next - 60));
      player.currentTime = Math.max(0, next - 0.1);
    }
  }
  return <Sheet visible title="동영상 구간 자르기" onClose={() => { if (!action.busy) onClose(); }}>
    <P>{target.name}</P>
    <VideoView player={player} nativeControls={false} style={{ width: '100%', height: 175, backgroundColor: '#171A20' }} />
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button secondary={bound !== 'start'} onPress={() => setBound('start')}>시작 위치</Button>
      <Button secondary={bound !== 'end'} onPress={() => setBound('end')}>끝 위치</Button>
    </View>
    <Pressable accessibilityRole="adjustable" accessibilityLabel={bound === 'start' ? '영상 시작 위치' : '영상 끝 위치'}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(bound === 'start' ? start : end) }}
      onAccessibilityAction={(event) => setPoint(bound, (bound === 'start' ? start : end) + (event.nativeEvent.actionName === 'increment' ? 1 : -1))}
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      onPress={(event) => { if (trackWidth) setPoint(bound, Math.round(event.nativeEvent.locationX / trackWidth * duration * 10) / 10); }}
      disabled={!duration || action.busy}
      style={{ height: 48, justifyContent: 'center', borderRadius: 8, backgroundColor: '#D8DCE2' }}>
      {duration > 0 && <View pointerEvents="none" style={{ position: 'absolute', left: `${start/duration*100}%`,
        width: `${(end-start)/duration*100}%`, height: '100%', backgroundColor: '#F1706B', borderRadius: 8 }} />}
    </Pressable>
    {(['start', 'end'] as const).map((bound) => {
      const name = bound === 'start' ? '시작' : '끝';
      return <View key={bound} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <P>{name} {(bound === 'start' ? start : end).toFixed(1)}초</P>
        <Button secondary disabled={!duration || action.busy} onPress={() => setPoint(bound, (bound === 'start' ? start : end) - 1)}>{name} −1초</Button>
        <Button secondary disabled={!duration || action.busy} onPress={() => setPoint(bound, (bound === 'start' ? start : end) + 1)}>{name} +1초</Button>
      </View>;
    })}
    <P>선택 구간 {(end - start).toFixed(1)}초 · 최대 60초</P>
    <Button secondary disabled={!end || action.busy} onPress={() => {
      if (playing) player.pause();
      else { player.currentTime = start; player.play(); }
      setPlaying(!playing);
    }}>{playing ? '미리보기 정지' : '구간 미리보기'}</Button>
    {action.errorView}
    <Button disabled={action.busy || end <= start} onPress={() => {
      player.pause(); setPlaying(false);
      void action.run(() => onApply(Math.round(start * 1000), Math.round(end * 1000)));
    }}>{action.busy ? '편집본을 준비하고 있어요…' : '이 구간 사용'}</Button>
    <Button secondary disabled={action.busy} onPress={onClose}>편집 취소</Button>
  </Sheet>;
}
