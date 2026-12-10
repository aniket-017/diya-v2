import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Directory, File, Paths } from 'expo-file-system';

import { uid } from './store';

/**
 * Photo of the day. Photos are copied into Diya's private folder on this phone
 * and are never uploaded (like the diary text).
 */
const dir = () => new Directory(Paths.document, 'photos');

export async function pickPhoto(source: 'camera' | 'library'): Promise<string | null> {
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return null;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [4, 5], exif: false };
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.[0]?.uri) return null;
    const uri = res.assets[0].uri;
    if (Platform.OS === 'web') return uri;
    const d = dir();
    if (!d.exists) d.create({ intermediates: true, idempotent: true });
    const ext = (uri.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z]/g, '').slice(0, 4) || 'jpg';
    const target = new File(d, `${uid()}.${ext}`);
    new File(uri).copy(target);
    return target.uri;
  } catch {
    return null;
  }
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
