export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}
export type SendPush = (messages: PushMessage[]) => Promise<void>;

/** Expo push service: one API for Android (FCM) and iOS (APNs). Max 100 per request. */
export const expoPush: SendPush = async (messages) => {
  for (let i = 0; i < messages.length; i += 100) {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages.slice(i, i + 100).map((m) => ({ sound: 'default', ...m }))),
      signal: AbortSignal.timeout(10000),
    }).catch(() => {});
  }
};
