import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Chip, P, Sheet, s } from '../components/ui';
import type { StepCtx } from './ctx';
import { MUSIC_MOODS, MUSIC_TRACKS, musicLabel } from './musicTracks';
import { MUSIC_VOLUMES, useBackgroundMusic } from './sound';

export function SoundOptions({ ctx }: { ctx: StepCtx }) {
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState<(typeof MUSIC_MOODS)[number]>('잔잔');
  const [playingId, setPlayingId] = useState('');
  const { music } = ctx.draft;
  const muted = ctx.draft.originalSound === 'mute';
  const volume = music?.volume ?? 'mid';
  useBackgroundMusic(playingId ? { id: playingId, volume } : undefined, open && Boolean(playingId));

  return <>
    <Button secondary onPress={() => setOpen(true)}>소리·배경 음악 · {muted ? '원음 음소거' : '원음 유지'} · {musicLabel(music?.id)}</Button>
    <Sheet visible={open} title="소리·배경 음악" onClose={() => {
      setPlayingId('');
      setOpen(false);
    }}>
      <P>동영상 원음</P>
      <View style={s.row}>
        <Chip selected={!muted} onPress={() => ctx.update((d) => ({ ...d, originalSound: 'keep' }))}>원음 유지</Chip>
        <Chip selected={muted} onPress={() => ctx.update((d) => ({ ...d, originalSound: 'mute' }))}>음소거</Chip>
      </View>
      <P>배경 음악</P>
      <Chip selected={!music} onPress={() => {
        setPlayingId('');
        ctx.update((d) => ({ ...d, music: undefined }));
      }}>배경 음악 없음</Chip>
      <ScrollView horizontal contentContainerStyle={s.row}>
        {MUSIC_MOODS.map((value) => <Chip key={value} selected={value === mood} onPress={() => {
          setPlayingId('');
          setMood(value);
        }}>{value}</Chip>)}
      </ScrollView>
      {MUSIC_TRACKS.filter((track) => track.mood === mood).map((track) => (
        <View key={track.id} style={s.row}>
          <Chip selected={music?.id === track.id}
            onPress={() => ctx.update((d) => ({ ...d, music: { id: track.id, volume } }))}>
            {track.label}
          </Chip>
          <Chip selected={playingId === track.id} onPress={() => setPlayingId((id) => id === track.id ? '' : track.id)}>
            {playingId === track.id ? `${track.label} 듣기 중지` : `${track.label} 미리 듣기`}
          </Chip>
        </View>
      ))}
      {music && <>
        <P>음악 음량</P>
        <View style={s.row}>{MUSIC_VOLUMES.map((option) => (
          <Chip key={option.id} selected={volume === option.id}
            onPress={() => ctx.update((d) => ({ ...d, music: { id: music.id, volume: option.id } }))}>
            {option.label}
          </Chip>
        ))}</View>
      </>}
    </Sheet>
  </>;
}
