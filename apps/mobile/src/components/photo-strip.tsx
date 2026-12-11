import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { MAX_PHOTOS } from '@diya/core';

import { T } from '@/components/ui';
import { haptic } from '@/lib/device';
import { pickPhotos } from '@/lib/photos';
import { C, F } from '@/theme';

/** Ask "camera or gallery?" and return the new photos (gallery can pick several at once). */
export async function addPhotosFlow(room: number): Promise<string[]> {
  if (room <= 0) {
    Alert.alert('That’s a full page', `Up to ${MAX_PHOTOS} photos a day. Remove one to add another.`);
    return [];
  }
  if (Platform.OS === 'web') return pickPhotos('library', room);
  return new Promise((resolve) =>
    Alert.alert(
      'Add photos',
      'They stay on this phone, never uploaded.',
      [
        { text: 'Take a photo', onPress: () => pickPhotos('camera', 1).then(resolve) },
        { text: room > 1 ? `Choose from gallery (up to ${room})` : 'Choose from gallery', onPress: () => pickPhotos('library', room).then(resolve) },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve([]) },
      ],
      { cancelable: true, onDismiss: () => resolve([]) },
    ),
  );
}

/** The day's photos as small thumbnails: tap × to remove, + to add more (up to MAX_PHOTOS). */
export function PhotoStrip({ photos, onAdd, onRemove }: { photos: string[]; onAdd: (uris: string[]) => void; onRemove: (uri: string) => void }) {
  const room = MAX_PHOTOS - photos.length;
  const add = async () => {
    haptic.tap();
    const got = await addPhotosFlow(room);
    if (got.length) {
      haptic.success();
      onAdd(got);
    }
  };
  const remove = (uri: string) =>
    Alert.alert('Remove this photo?', 'It’s deleted from this phone.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          haptic.tap();
          onRemove(uri);
        },
      },
    ]);

  if (!photos.length) {
    return (
      <Pressable onPress={add} style={styles.empty} accessibilityLabel="Add photos of today">
        <Ionicons name="images-outline" size={18} color={C.flame} />
        <T style={styles.emptyTxt}>Add photos of today</T>
        <T v="caption" style={{ fontSize: 12 }}>
          optional
        </T>
      </Pressable>
    );
  }
  return (
    <Animated.View entering={FadeIn.duration(200)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {photos.map((u) => (
          <Animated.View key={u} entering={ZoomIn.springify().damping(14)} style={styles.thumbWrap}>
            <Image source={{ uri: u }} style={styles.thumb} contentFit="cover" />
            <Pressable onPress={() => remove(u)} style={styles.x} hitSlop={8} accessibilityLabel="Remove photo">
              <Ionicons name="close" size={13} color="#fff" />
            </Pressable>
          </Animated.View>
        ))}
        {room > 0 ? (
          <Pressable onPress={add} style={[styles.thumb, styles.addTile]} accessibilityLabel="Add more photos">
            <Ionicons name="add" size={24} color={C.flame} />
            <T style={styles.addTxt}>Add</T>
          </Pressable>
        ) : null}
      </ScrollView>
      <T v="caption" style={{ marginTop: 6, fontSize: 12 }}>
        {photos.length} of {MAX_PHOTOS} photos · stays on this phone
      </T>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  empty: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,178,44,0.45)' },
  emptyTxt: { fontFamily: F.semibold, fontSize: 14, color: C.flame, flex: 1 },
  row: { gap: 10, paddingVertical: 6, paddingRight: 6 },
  thumbWrap: { width: 72, height: 88 },
  thumb: { width: 72, height: 88, borderRadius: 12 },
  x: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(17,14,36,0.9)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' },
  addTile: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,178,44,0.5)', backgroundColor: 'rgba(255,178,44,0.06)' },
  addTxt: { fontFamily: F.semibold, fontSize: 12, color: C.flame, marginTop: 2 },
});
