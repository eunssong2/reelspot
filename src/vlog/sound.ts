import { useEffect } from 'react';
import { useVideoPlayer } from 'expo-video';
import { MUSIC_TRACKS } from './musicTracks';

export type MusicId = string;
export const MUSIC_VOLUMES = [
  { id: 'low', label: '작게', value: 0.25 },
  { id: 'mid', label: '보통', value: 0.55 },
  { id: 'high', label: '크게', value: 0.9 },
] as const;
export type MusicVolume = (typeof MUSIC_VOLUMES)[number]['id'];
export type Music = { id: MusicId; volume: MusicVolume };

export function useBackgroundMusic(music: Music | undefined, playing: boolean) {
  const source = MUSIC_TRACKS.find((track) => track.id === music?.id)?.source ?? null;
  const level = MUSIC_VOLUMES.find((option) => option.id === music?.volume)?.value ?? 0.55;
  const player = useVideoPlayer(source, (current) => { current.loop = true; });
  useEffect(() => {
    if (!source) return;
    player.volume = level;
    if (playing) player.play();
    else player.pause();
  }, [player, source, level, playing]);
  return player;
}
