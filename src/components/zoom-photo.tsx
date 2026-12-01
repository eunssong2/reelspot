import { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { P } from './ui';

export function ZoomPhoto({ source }: { source: ImageSourcePropType }) {
  const [error, setError] = useState('');
  const { height } = useWindowDimensions();
  const [zoom, setZoom] = useState(1);
  const [scale] = useState(() => new Animated.Value(1)),
    [offset] = useState(() => new Animated.ValueXY());
  const lastTap = useRef(0);
  const initial = useRef(0),
    baseZoom = useRef(1),
    currentZoom = useRef(1);
  const responder = useMemo(() => {
    // PanResponder stores these callbacks; the ref is read only by gesture events.
    // eslint-disable-next-line react-hooks/refs
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        if (e.nativeEvent.touches.length === 1) {
          const now = e.nativeEvent.timestamp;
          if (lastTap.current > 0 && now - lastTap.current < 300) {
            currentZoom.current = currentZoom.current > 1 ? 1 : 2;
            scale.setValue(currentZoom.current); setZoom(currentZoom.current); offset.setValue({ x: 0, y: 0 });
          }
          lastTap.current = now;
        }
        if (e.nativeEvent.touches.length === 2) {
          const [a, b] = e.nativeEvent.touches;
          baseZoom.current = currentZoom.current;
          initial.current = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
        }
      },
      onPanResponderMove: (e, g) => {
        if (e.nativeEvent.touches.length === 2) {
          const [a, b] = e.nativeEvent.touches;
          currentZoom.current = Math.max(
            1,
            Math.min(
              4,
              (baseZoom.current * Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)) /
                (initial.current || 1),
            ),
          );
          scale.setValue(currentZoom.current);
        } else offset.setValue({ x: g.dx, y: g.dy });
      },
      onPanResponderRelease: () => setZoom(Math.round(currentZoom.current * 10) / 10),
    });
  }, [scale, offset]);
  return (
    <View style={{ flex: 1, justifyContent: 'center', overflow: 'hidden' }}>
      {error && <P>{error}</P>}
      {/* RN 0.86 Android forwards authenticated image headers for array sources. */}
      <Animated.Image
        onLoad={() => setError('')}
        onError={() =>
          setError('사진을 불러오지 못했습니다. 네트워크 또는 파일 접근 상태를 확인해 주세요.')
        }
        source={source}
        style={{
          width: '100%',
          height: height * 0.72,
          transform: [...offset.getTranslateTransform(), { scale }],
        }}
        resizeMode="contain"
        {...responder.panHandlers}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 10,
          alignSelf: 'center',
          flexDirection: 'row',
          gap: 20,
          alignItems: 'center',
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="축소"
          onPress={() => {
            const z = Math.max(1, zoom - 1);
            currentZoom.current = z;
            setZoom(z);
            scale.setValue(z);
            offset.setValue({ x: 0, y: 0 });
          }}
          style={{ padding: 12, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: '#29292B' }}
        >
          <Text style={{ color: 'white' }}>−</Text>
        </Pressable>
        <Text style={{ color: 'white', fontSize: 12 }}>{zoom}배</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="확대"
          onPress={() => {
            const z = Math.min(4, zoom + 1);
            currentZoom.current = z;
            setZoom(z);
            scale.setValue(z);
          }}
          style={{ padding: 12, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: '#29292B' }}
        >
          <Text style={{ color: 'white' }}>＋</Text>
        </Pressable>
      </View>
    </View>
  );
}
