import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, T } from '@/components/ui';
import { C, F, MAX_W } from '@/theme';

/**
 * Prominent disclosure for the AccessibilityService API (Google Play User Data policy).
 * Shown every time, BEFORE Diya opens Android's Accessibility settings:
 *  - says what is accessed, why, and that nothing leaves the phone
 *  - two clear buttons; only "Agree and continue" counts as consent
 *  - back / swipe-away = "No thanks" (never consent); nothing auto-dismisses or expires
 */
export function A11yDisclosure({ visible, onAgree, onDecline }: { visible: boolean; onAgree: () => void; onDecline: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onDecline} statusBarTranslucent presentationStyle="fullScreen">
      <View style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator>
          <View style={styles.badge}>
            <Ionicons name="accessibility" size={26} color={C.flame} />
          </View>
          <T style={styles.title}>Diya Lock needs the Accessibility permission</T>
          <T style={styles.lead}>Diya uses Android’s AccessibilityService API for Diya Lock. Please read how before you choose.</T>

          <Item icon="eye-outline" title="What Diya accesses">
            Only the name of the app that is open on your screen, each time you switch apps.
          </Item>
          <Item icon="lock-closed-outline" title="Why">
            To cover the apps you picked (like Instagram or YouTube) with Diya’s lock screen during the hours you set, until you finish your nightly diary, and to show your plan in the morning.
          </Item>
          <Item icon="close-circle-outline" title="What Diya does not do">
            It does not read, collect or store what you see or type in other apps (messages, passwords, photos), and it never taps or changes anything for you.
          </Item>
          <Item icon="phone-portrait-outline" title="Where it goes">
            Nowhere. This information is used only on your phone. It is never sent to our server or shared with anyone.
          </Item>
          <Item icon="toggle-outline" title="Your choice">
            You can turn it off at any time in Android Settings → Accessibility → Diya Lock. If you say no, Diya Lock stays off and the rest of Diya works as usual.
          </Item>

          <T style={styles.next}>If you agree, Diya opens Android’s Accessibility settings. Switch on “Diya Lock” and confirm.</T>
        </ScrollView>

        <View style={styles.buttons}>
          <Button kind="soft" title="No thanks" onPress={onDecline} style={{ flex: 1 }} />
          <Button title="Agree and continue" onPress={onAgree} style={{ flex: 1.4 }} />
        </View>
      </View>
    </Modal>
  );
}

function Item({ icon, title, children }: { icon: keyof typeof Ionicons.glyphMap; title: string; children: string }) {
  return (
    <View style={styles.item}>
      <Ionicons name={icon} size={20} color={C.flame} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <T style={styles.itemTitle}>{title}</T>
        <T style={styles.itemTxt}>{children}</T>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  body: { paddingHorizontal: 22, paddingBottom: 12, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  badge: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(255,178,44,0.14)', alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  title: { fontFamily: F.display, fontSize: 26, lineHeight: 32, color: C.text, marginTop: 16 },
  lead: { fontFamily: F.regular, fontSize: 15, lineHeight: 22, color: '#D9D2F5', marginTop: 8 },
  item: { flexDirection: 'row', gap: 12, marginTop: 18 },
  itemTitle: { fontFamily: F.semibold, fontSize: 15, color: C.text },
  itemTxt: { fontFamily: F.regular, fontSize: 14, lineHeight: 21, color: C.muted, marginTop: 2 },
  next: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 20, color: C.text, marginTop: 22, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)' },
  buttons: { flexDirection: 'row', gap: 10, paddingHorizontal: 22, paddingTop: 12, width: '100%', maxWidth: MAX_W, alignSelf: 'center', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
});
