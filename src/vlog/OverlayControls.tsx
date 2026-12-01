import React, { useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { clampPosition, type Sticker } from './appearance';
import { colors } from './tokens';

export function VlogChoices<Value extends string>({
  label, items, value, onChange,
}: { label: string; items: readonly { id: Value; label: string }[]; value: Value; onChange: (value: Value) => void }) {
  return <View style={{ gap: 4 }}>
    <Text style={{ color: colors.text, fontWeight: '700' }}>{label}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
      {items.map((item) => <Pressable key={item.id} accessibilityRole="radio" accessibilityLabel={`${label} ${item.label}`}
        accessibilityState={{ selected: item.id === value }} onPress={() => onChange(item.id)}
        style={{ minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8,
          borderRadius: 12, backgroundColor: item.id === value ? colors.primarySoft : colors.surface }}>
        <Text style={{ color: colors.text }}>{item.label}</Text>
      </Pressable>)}
    </View>
  </View>;
}

export function VlogNumber({ label, value, min, max, onChange, precision = 0 }: {
  label: string; value: number; min: number; max: number; onChange: (value: number) => void; precision?: number;
}) {
  const [draft, setDraft] = useState<string | undefined>();
  const formatted = (amount: number) => Number(amount.toFixed(precision)).toString();
  return <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
    <Text>{label}</Text>
    <TextInput value={draft ?? formatted(value)} accessibilityLabel={label} onChangeText={setDraft}
      keyboardType={precision ? 'decimal-pad' : 'number-pad'}
      style={{ color: colors.text, minHeight: 48, minWidth: 60, paddingHorizontal: 8, backgroundColor: colors.surface, borderRadius: 8 }}
      onEndEditing={({ nativeEvent }) => {
        const raw = nativeEvent.text.trim();
        const input = Number(raw);
        setDraft(undefined);
        if (raw && Number.isFinite(input)) onChange(Number(Math.max(min, Math.min(max, input)).toFixed(precision)));
      }} />
  </View>;
}

type Positioned = Pick<Sticker, 'x' | 'y' | 'px'>;
export function OverlayGesture({ value, width, height, sticker, onPreview, onApply }: {
  value: Positioned; width: number; height: number; sticker: boolean;
  onPreview: (value?: Positioned) => void; onApply: (value: Positioned) => void;
}) {
  const gesture = useRef<{ base: Positioned; latest?: Positioned; initialDistance?: number } | null>(null);
  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { gesture.current = { base: value }; },
    onPanResponderMove: (event, change) => {
      const state = gesture.current;
      if (!state || width <= 0 || height <= 0) return;
      const touches = event.nativeEvent.touches;
      let px = state.base.px;
      if (sticker && touches.length === 2) {
        const distance = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
        state.initialDistance ??= Math.max(1, distance);
        px = Math.min(420, Math.max(24, Math.round(state.base.px * distance / state.initialDistance)));
      }
      const next = { x: clampPosition(state.base.x + change.dx / width), y: clampPosition(state.base.y + change.dy / height), px };
      state.latest = next;
      onPreview(next);
    },
    onPanResponderRelease: () => {
      const latest = gesture.current?.latest;
      gesture.current = null;
      onPreview();
      if (latest) onApply(latest);
    },
    onPanResponderTerminate: () => { gesture.current = null; onPreview(); },
  });
  return <View accessible accessibilityLabel={sticker ? '스티커를 끌거나 두 손가락으로 확대' : '자막을 끌어 옮기기'}
    style={[StyleSheet.absoluteFill, { borderWidth: 1, borderColor: colors.primary }]} {...responder.panHandlers} />;
}
