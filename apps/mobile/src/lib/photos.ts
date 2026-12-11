import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Directory, File, Paths } from 'expo-file-system';

import { uid } from './store';

/**
 * Photo of the day. Photos are copied into Diya's private folder on this phone
 * and are never uploaded (like the diary text).
 */
const dir = () => new Directory(Paths.document, 'photos');

/** Copy a picked image into Diya's private folder (web keeps the blob URL). */
function keep(uri: string): string {
  if (Platform.OS === 'web') return uri;
  const d = dir();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  const ext = (uri.split('?')[0].split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z]/g, '').slice(0, 4) || 'jpg';
  const target = new File(d, `${uid()}.${ext}`);
  new File(uri).copy(target);
  return target.uri;
}

/**
 * Take one photo, or pick up to `max` from the gallery at once.
 * Returns the saved copies ([] if cancelled).
 */
export async function pickPhotos(source: 'camera' | 'library', max = 6): Promise<string[]> {
  if (max <= 0) return [];
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return [];
      const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [4, 5], exif: false });
      if (res.canceled || !res.assets?.[0]?.uri) return [];
      return [keep(res.assets[0].uri)];
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      exif: false,
      allowsMultipleSelection: max > 1,
      selectionLimit: max,
      orderedSelection: true,
      // cropping only works for one photo at a time
      allowsEditing: max === 1,
      aspect: [4, 5],
    });
    if (res.canceled || !res.assets?.length) return [];
    const out: string[] = [];
    for (const a of res.assets.slice(0, max)) {
      try {
        out.push(keep(a.uri));
      } catch {}
    }
    return out;
  } catch {
    return [];
  }
}

/** @deprecated single-photo helper, kept for older callers */
export async function pickPhoto(source: 'camera' | 'library'): Promise<string | null> {
  return (await pickPhotos(source, 1))[0] ?? null;
}

export function deletePhoto(uri?: string) {
  if (!uri || Platform.OS === 'web') return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}

/** Used by "Erase all data". */
export function deleteAllPhotos() {
  if (Platform.OS === 'web') return;
  try {
    const d = dir();
    if (d.exists) d.delete();
  } catch {}
}
