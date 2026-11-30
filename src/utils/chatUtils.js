// أدوات المحادثات (بدون أي اعتماد على React أو Firebase، قابلة للاختبار)

// معرّف المحادثة ثابت: محادثة واحدة لكل مستأجر لكل عقار
export const buildChatId = (propertyId, tenantId) => `${propertyId}_${tenantId}`;

// اسم حقل "آخر قراءة" الخاص بالمستخدم في المحادثة
export const getReadKey = (chat, uid) =>
  uid === chat?.tenantId ? "tenantReadAt" : "ownerReadAt";

// الطرف الآخر في المحادثة
export function getOtherParty(chat, uid) {
  if (uid === chat?.tenantId) {
    return { id: chat.ownerId, name: chat.ownerName || "المالك" };
  }

  return { id: chat?.tenantId, name: chat?.tenantName || "المستأجر" };
}

// هل في رسالة غير مقروءة بالنسبة لهذا المستخدم؟
export function isChatUnread(chat, uid) {
  if (!chat || !uid) return false;
  if (!chat.lastMessageAt || !chat.lastSenderId) return false;
  if (chat.lastSenderId === uid) return false;

  const readAt = chat[getReadKey(chat, uid)] || "";

  return String(chat.lastMessageAt) > String(readAt);
}

// المستلم عنده بالفعل رسالة غير مقروءة منّي (يعني وصله إشعار قبل كده، فلا نكرر الإشعار)
export function recipientHasPendingFromMe(chat, uid) {
  if (!chat || !chat.lastMessageAt || chat.lastSenderId !== uid) return false;

  const otherReadKey = uid === chat.tenantId ? "ownerReadAt" : "tenantReadAt";
  const otherReadAt = chat[otherReadKey] || "";

  return String(chat.lastMessageAt) > String(otherReadAt);
}

// وقت مختصر للعرض
export function formatChatTime(value, isArabic = true) {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();

  return date.toLocaleString(isArabic ? "ar-EG" : "en-US", sameDay
    ? { hour: "numeric", minute: "2-digit" }
    : { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

// رسالة كلها إيموجي (حتى 3)؟ نعرضها بحجم أكبر
export function isEmojiOnly(text) {
  const value = String(text || "").trim();

  if (!value) return false;

  const graphemes =
    typeof Intl !== "undefined" && Intl.Segmenter
      ? Array.from(
          new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value),
          (part) => part.segment
        )
      : Array.from(value);

  if (graphemes.length > 3) return false;

  return graphemes.every((grapheme) => /\p{Extended_Pictographic}/u.test(grapheme));
}
