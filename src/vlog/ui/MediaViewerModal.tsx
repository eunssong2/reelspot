import { Modal, View, Text, Pressable } from 'react-native';
import { useEvent } from 'expo';
import { useState } from 'react';
import { useVideoPlayer, VideoView } from 'expo-video';
import { SafeAreaView } from 'react-native-safe-area-context';
import { authorizedImage } from './SafeImage';
import { ZoomPhoto } from '../../components/zoom-photo';
import { formatMoment } from '../../lib/preferences';
import type { PlaceRecordItem } from '../types';
export interface ViewerTarget { item: PlaceRecordItem; author: string; time: string }
function Video({ uri, onRetry }: { uri: string; onRetry: () => void }) {
  const player = useVideoPlayer(authorizedImage(uri), (p) => p.play());
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  if (status === 'error') return <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
    <Text accessibilityRole="alert">동영상을 재생하지 못했어요.</Text>
    <Pressable accessibilityRole="button" onPress={onRetry} style={{ minHeight: 48, justifyContent: 'center' }}><Text>다시 시도</Text></Pressable>
  </View>;
  return <VideoView player={player} style={{ flex: 1 }} nativeControls />;
}
export function MediaViewerModal({ target, onClose, action }: { target: ViewerTarget | null; onClose: () => void; action?: { label: string; onPress: () => void } }) {
  const [attempt, setAttempt] = useState(0);
  return <Modal visible={!!target} onRequestClose={onClose}><SafeAreaView style={{ flex: 1, backgroundColor: '#fff', padding: 16 }}>
    <Pressable style={{ minWidth: 48, minHeight: 48, justifyContent: 'center' }} accessibilityRole="button" onPress={onClose}><Text style={{ padding: 16 }}>닫기</Text></Pressable>
    {target && <><View style={{ flex: 1 }}>{target.item.videoSource ? <Video key={`${target.item.id}:${attempt}`} uri={target.item.videoSource} onRetry={() => setAttempt((i) => i + 1)} /> : <ZoomPhoto key={target.item.imageUrl} source={[authorizedImage(target.item.imageUrl)]} />}</View><Text>{target.author} · {Number.isFinite(Date.parse(target.time)) ? formatMoment(target.time) : target.time}</Text></>}
    {action && <Pressable style={{ minWidth: 48, minHeight: 48, justifyContent: 'center' }} accessibilityRole="button" onPress={action.onPress}><Text style={{ padding: 20 }}>{action.label}</Text></Pressable>}
  </SafeAreaView></Modal>;
}
