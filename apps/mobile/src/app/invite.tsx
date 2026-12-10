import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Diya } from '@/components/diya';
import { Backdrop, Button, Card, T } from '@/components/ui';
import { api } from '@/lib/api';
import { img } from '@/lib/assets';
import { useStore } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

/** Invite a friend (share a link) or join with a friend's code. */
export default function Invite() {
  const insets = useSafeAreaInsets();
  const name = useStore((s) => s.name);
  const inviteCode = useStore((s) => s.inviteCode);
  const setInviteCode = useStore((s) => s.setInviteCode);
  const setPair = useStore((s) => s.setPair);
  const startDemo = useStore((s) => s.startDemo);
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(params.code ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const online = api.enabled();

  useEffect(() => {
    if (!inviteCode && online) api.createInvite(name).then((c) => c && setInviteCode(c)).catch(() => {});
  }, [inviteCode, online, name, setInviteCode]);

  const shown = inviteCode ?? 'DIYA-····';
  const link = `https://diya.jasdigitaltechnologies.com/i/${inviteCode ?? ''}`;

  const share = () =>
    Share.share({ message: `🪔 Let’s keep a diya lit together! I write one line a day on Diya, and our flame grows only if we both write. Join me: ${link}` }).catch(() => {});

  const join = async () => {
    setErr('');
    setBusy(true);
    try {
      const r = await api.acceptInvite(code.trim().toUpperCase(), name);
      setPair({ id: r.pairId, friend: { id: r.friendId, name: r.friendName, litDays: [] }, refills: [], createdAt: Date.now() });
      router.back();
    } catch (e) {
      setErr(online ? 'That code didn’t work. Check it and try again.' : 'Pairing needs the Diya server (coming online soon).');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.root}>
      <Backdrop />
      <View style={[styles.wrap, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 20 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={C.muted} />
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Diya source={img.jodi} size={170} />
          <T v="title" style={{ textAlign: 'center', marginTop: 10 }}>
            Light it together
          </T>
          <T v="body" style={{ color: C.muted, textAlign: 'center', marginTop: 6, maxWidth: 320 }}>
            Send your link to one best friend. Your words stay private; you share only the flame.
          </T>
        </View>

        <Card style={{ marginTop: 22, alignItems: 'center' }}>
          <T v="label">Your invite code</T>
          <T style={styles.code}>{shown}</T>
          <Button title="Share invite link" onPress={share} icon={<Ionicons name="logo-whatsapp" size={19} color="#2A1606" />} style={{ alignSelf: 'stretch' }} />
        </Card>

        <T v="label" style={{ marginTop: 22, marginBottom: 10, textAlign: 'center' }}>
          Got a code from a friend?
        </T>
        <View style={styles.joinRow}>
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder="DIYA-XXXX"
            placeholderTextColor={C.dim}
            autoCapitalize="characters"
            style={styles.input}
          />
          <Button kind="soft" title="Join" loading={busy} disabled={code.trim().length < 4} onPress={join} style={{ width: 100 }} />
        </View>
        {err ? (
          <T v="caption" style={{ color: '#FF9C8A', marginTop: 8, textAlign: 'center' }}>
            {err}
          </T>
        ) : null}

        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() => {
            startDemo();
            router.back();
          }}
          style={{ alignSelf: 'center', padding: 10 }}
        >
          <T v="caption" style={{ color: C.flame }}>
            Just exploring? Try with a demo friend →
          </T>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  wrap: { flex: 1, width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 20 },
  code: { fontFamily: F.display, fontSize: 34, color: C.text, letterSpacing: 2, marginVertical: 12 },
  joinRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: {
    flex: 1,
    minWidth: 0,
    height: 58,
    borderRadius: 999,
    paddingHorizontal: 22,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    color: C.text,
    outlineStyle: 'none' as never,
    fontFamily: F.semibold,
    fontSize: 16,
    letterSpacing: 1,
  },
});
