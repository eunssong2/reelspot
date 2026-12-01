import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import React, { useState, useRef, useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router, useLocalSearchParams, useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useFocusLoad } from '../../lib/effects';
import { formatMoment } from '../../lib/preferences';
import { API, currentSession, api } from '../../lib/api';
import { Button, P, Sheet, useAction, confirm } from '../../components/ui';
import { ZoomPhoto } from '../../components/zoom-photo';
import { usePhoneSave } from '../../components/phone-save';
import { useAppToast } from '../../components/toast-provider';
function Video({ uri }: { uri: string }) {
  const player = useVideoPlayer(
    {
      uri,
      useCaching: true,
      headers: { Authorization: `Bearer ${currentSession()?.accessToken}` },
    },
    (p) => {
      p.loop = false;
      p.play();
    },
  );
  const [error, setError] = useState('');
  useEffect(() => {
    const sub = player.addListener('statusChange', (event) => {
      setError(
        event.status === 'error'
          ? '영상을 불러오지 못했습니다. 네트워크 또는 파일 접근 상태를 확인해 주세요.'
          : '',
      );
    });
    return () => {
      sub.remove();
    };
  }, [player]);
  return (
    <>
      <VideoView player={player} style={{ flex: 1 }} nativeControls />
      {error && <View><P>{error}</P><Button secondary onPress={() => {
        setError('');
        void player.replaceAsync({ uri, headers: { Authorization: `Bearer ${currentSession()?.accessToken}` } }).then(() => player.play()).catch(() => setError('동영상을 재생하지 못했어요. 다시 시도해 주세요.'));
      }}>다시 시도</Button></View>}
    </>
  );
}
export default function Record() {
  const {
    id,
    context = 'shared',
    metadata,
    allowSave = 'true',
  } = useLocalSearchParams<{
    id: string;
    context?: string;
    kind?: string;
    authorUserId?: string;
    metadata?: string;
    allowSave?: string;
  }>();
  const focused = useIsFocused();
  const [actual, setActual] = useState<any>(null),
    [menu, setMenu] = useState(false),
    a = useAction(),
    removal = useAction({ inlineRetry: false }),
    saver = usePhoneSave(),
    toast = useAppToast();
  /** QA-05: delete only. The list and counts are read again when the previous screen regains focus. */
  async function remove() {
    await removal.run(async () => {
      const r = await api('/media/deletions', { mediaIds: [id] });
      // A failed delete must not look like success; the record stays as it is.
      if (r.results?.some((x: any) => x.status === 'failed')) throw new Error('삭제하지 못했어요. 다시 시도해 주세요.');
      toast('삭제했습니다.');
      router.back();
    });
  }
  useFocusLoad(() => {
    let live = true;
    setActual(null);
    a.run(async () => {
      const r = await api(`/media/${id}?context=${context}`);
      if (live) setActual(r);
    });
    return () => {
      live = false;
    };
  }, [id, context]);
  let info: any = {};
  try {
    info = JSON.parse(metadata ?? '{}');
  } catch {
    /* Invalid route metadata is ignored. */
  }
  if (actual) info = actual.media;
  const uri = `${API}/v1/media/${id}/content?variant=view&context=${context}&cacheScope=${currentSession()?.userId}&cacheVersion=${actual?.media.version ?? ''}`;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#141416' }}>
      <StatusBar style="light" />
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="기록 메뉴"
          onPress={() => setMenu(true)}
          style={{ padding: 14 }}
        >
          <Text style={{ color: 'white', fontSize: 22 }}>⋯</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="감상 닫기"
          onPress={() => router.back()}
          style={{ padding: 14 }}
        >
          <Text style={{ color: 'white', fontSize: 22 }}>×</Text>
        </Pressable>
      </View>
      {focused &&
        actual &&
        (actual.media.kind === 'video' ? <Video uri={uri} /> : <ZoomPhoto source={[{ uri, headers: { Authorization: `Bearer ${currentSession()?.accessToken}` } }]} />)}
      {!actual && <View style={{ flex: 1 }}>{a.errorView}</View>}
      <View style={{ padding: 20 }}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: 'white' }}>
          {info.displayName ?? '내 기록'} · {formatMoment(info.sortAt ?? info.completedAt)}
        </Text>
        {!!info.description && (
          <Text style={{ fontSize: 12, lineHeight: 19, color: '#D1D6DB', marginTop: 6 }}>
            {info.description}
          </Text>
        )}
      </View>
      <Sheet visible={menu} title="기록 메뉴" onClose={() => setMenu(false)}>
        <P>
          {info.recordDate} · {info.visitName || '장소 미지정'}
        </P>
        {!!info.retentionLastDate && <P>{info.retentionLastDate}까지 보관</P>}
        {allowSave === 'true' && actual?.canSave && (
          <Button
            disabled={saver.busy}
            onPress={() => {
              setMenu(false);
              void saver.start([id]);
            }}
          >
            휴대폰에 저장
          </Button>
        )}
        {/* Own records only; the server checks the author again. Works after leaving the group too. */}
        {!!actual && actual.media.authorUserId === currentSession()?.userId && (
          <Button
            tone="danger"
            disabled={removal.busy}
            onPress={() => {
              setMenu(false);
              confirm('삭제하시겠습니까?', '휴대폰에 저장한 사진·동영상은 지워지지 않아요.', () => void remove(), { confirm: '예', cancel: '취소' });
            }}
          >
            삭제
          </Button>
        )}
        {actual?.media.authorUserId !== currentSession()?.userId && (
          <Button
            secondary
            onPress={() => {
              setMenu(false);
              router.push({
                pathname: '/report',
                params: { targetType: 'media', targetId: id, userId: actual?.media.authorUserId },
              });
            }}
          >
            신고
          </Button>
        )}
        {a.errorView}
      </Sheet>
      {saver.view}
      {!!removal.error && (
        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          <Text accessibilityRole="alert" style={{ color: '#FFB4AE', fontSize: 14 }}>{removal.error}</Text>
        </View>
      )}
    </SafeAreaView>
  );
}
