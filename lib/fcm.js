// Server-side FCM push notification helper for form responses.
import { FieldValue } from 'firebase-admin/firestore';
import { adminMessaging, db } from './firebaseAdmin';

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

/**
 * Sends a Firebase Cloud Messaging push notification to all registered devices
 * of a form owner when a new response arrives.
 */
export async function sendNewResponsePush({
  ownerId,
  formId,
  formTitle,
  responseId = '',
  totalCount = 1,
}) {
  if (!ownerId) return { sent: 0 };

  const userRef = db().collection('users').doc(ownerId);
  const userSnap = await userRef.get();
  if (!userSnap.exists) return { sent: 0 };

  const userData = userSnap.data() || {};
  const tokenSet = new Set();
  if (Array.isArray(userData.fcmTokens)) {
    for (const t of userData.fcmTokens) {
      if (typeof t === 'string' && t.trim()) tokenSet.add(t.trim());
    }
  }
  if (typeof userData.fcmToken === 'string' && userData.fcmToken.trim()) {
    tokenSet.add(userData.fcmToken.trim());
  }

  const tokens = [...tokenSet];
  if (!tokens.length) return { sent: 0 };

  const safeTitle = String(formTitle || 'Softmax Form').slice(0, 120);
  const countNum = Number.isFinite(Number(totalCount)) ? Number(totalCount) : 1;
  const bodyText = `You now have ${countNum} ${countNum === 1 ? 'response' : 'responses'}.`;

  const res = await adminMessaging().sendEachForMulticast({
    tokens,
    notification: {
      title: `New response on ${safeTitle}`,
      body: bodyText,
    },
    data: {
      type: 'new_response',
      formId: String(formId || ''),
      responseId: String(responseId || ''),
      formTitle: safeTitle,
      totalCount: String(countNum),
    },
    android: {
      priority: 'high',
      notification: {
        channelId: 'softmax_responses',
        sound: 'default',
      },
    },
    apns: {
      payload: {
        aps: {
          sound: 'default',
        },
      },
    },
  });

  const stale = [];
  res.responses.forEach((r, idx) => {
    if (!r.success && r.error && INVALID_TOKEN_CODES.has(r.error.code)) {
      stale.push(tokens[idx]);
    }
  });
  if (stale.length) {
    await userRef
      .update({ fcmTokens: FieldValue.arrayRemove(...stale) })
      .catch(() => {});
  }

  return { sent: res.successCount };
}
