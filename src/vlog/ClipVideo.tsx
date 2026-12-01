import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { API, currentSession } from '../lib/api';
import type { TimelineClip } from './model';

type Props = {
  clip: TimelineClip; localSec: number; playing: boolean; stretch: boolean;
};

export function ClipVideo(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return <ClipPlayer key={attempt} {...props} onRetry={() => setAttempt((value) => value + 1)} />;
}

function ClipPlayer({ clip, localSec, playing, stretch, onRetry }: Props & { onRetry: () => void }) {
  const [hasFrame, setHasFrame] = useState(false);
  const uri = clip.videoSource;
  const token = currentSession()?.accessToken;
  const source = useMemo(() => uri?.startsWith(`${API}/v1/media/`) && token
    ? { uri, headers: { Authorization: `Bearer ${token}` } }
    : null, [uri, token]);
  const player = useVideoPlayer(source, (current) => {
    current.muted = true;
    current.timeUpdateEventInterval = 0.03;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const speed = clip.speed ?? 1;
  const end = clip.startSec + clip.seconds * speed;
  const atEnd = localSec >= clip.seconds - 0.03;
  useEffect(() => {
    const subscription = player.addListener('timeUpdate', ({ currentTime }) => {
      if (currentTime >= end) player.pause();
    });
    return () => subscription.remove();
  }, [player, end]);
  useEffect(() => {
    if (status !== 'readyToPlay') return;
    const expected = clip.startSec + Math.max(0, Math.min(clip.seconds - 0.03, localSec)) * speed;
    if (player.currentTime < clip.startSec - 0.02 || player.currentTime >= end || Math.abs(player.currentTime - expected) > (playing ? 0.35 : 0.06)) player.currentTime = expected;
  }, [player, status, clip.startSec, clip.seconds, localSec, speed, playing, end]);
  useEffect(() => {
    if (status !== 'readyToPlay') return;
    player.playbackRate = speed;
    if (playing && !atEnd) player.play(); else player.pause();
  }, [player, status, speed, playing, atEnd]);
  if (source && status === 'error') return (
    <View style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: 'center' }]} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel="동영상 재생 다시 시도" onPress={(event) => { event.stopPropagation(); onRetry(); }}
        style={{ minWidth: 48, minHeight: 48, justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#222D', borderRadius: 8 }}>
        <Text style={{ color: '#FFF', textAlign: 'center' }}>다시 시도</Text>
      </Pressable>
    </View>
  );
  if (!source || status !== 'readyToPlay') return null;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: hasFrame ? 1 : 0 }]}>
    <VideoView player={player} nativeControls={false} surfaceType="textureView"
      onFirstFrameRender={() => setHasFrame(true)}
      contentFit={stretch ? 'fill' : clip.frame.fit === 'contain' ? 'contain' : 'cover'} style={StyleSheet.absoluteFill} />
  </View>;
}
