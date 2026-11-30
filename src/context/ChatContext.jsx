import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "../firebase/firebase.js";
import { useAuth } from "./AuthContext.jsx";
import { sendPush } from "../services/sendPush.js";
import {
  buildChatId,
  getReadKey,
  isChatUnread,
  recipientHasPendingFromMe,
} from "../utils/chatUtils.js";

const ChatContext = createContext(null);

const MAX_MESSAGE_LENGTH = 1000;

const readCachedName = () => {
  try {
    const user = JSON.parse(localStorage.getItem("baytakUser"));
    return user?.fullName || user?.name || "";
  } catch {
    return "";
  }
};

export function ChatProvider({ children }) {
  const { user } = useAuth();
  const uid = user?.uid || null;

  const [chats, setChats] = useState([]);
  const [chatsLoaded, setChatsLoaded] = useState(false);

  // محادثاتي (كمستأجر أو كمالك) بشكل لحظي
  useEffect(() => {
    if (!uid) {
      setChats([]);
      setChatsLoaded(false);
      return undefined;
    }

    const unsubscribe = onSnapshot(
      query(collection(db, "chats"), where("participants", "array-contains", uid)),
      (snapshot) => {
        const list = snapshot.docs
          .map((docSnap) => ({ ...docSnap.data(), id: docSnap.id }))
          .sort((a, b) =>
            String(b.lastMessageAt || b.createdAt || "").localeCompare(
              String(a.lastMessageAt || a.createdAt || "")
            )
          );

        setChats(list);
        setChatsLoaded(true);
      },
      (error) => {
        console.error("خطأ في جلب المحادثات:", error);
        setChatsLoaded(true);
      }
    );

    return unsubscribe;
  }, [uid]);

  const unreadChatsCount = useMemo(
    () => chats.filter((chat) => isChatUnread(chat, uid)).length,
    [chats, uid]
  );

  // يفتح محادثة المستأجر مع مالك العقار (وينشئها لو لسه مش موجودة)
  const getOrCreateChat = useCallback(
    async (property) => {
      if (!uid) return { success: false, message: "سجّل الدخول أولاً." };

      if (!property?.id || !property.ownerId) {
        return { success: false, message: "لا يمكن مراسلة مالك هذا العقار حالياً." };
      }

      if (String(property.ownerId) === uid) {
        return { success: false, message: "هذا عقارك أنت." };
      }

      const chatId = buildChatId(property.id, uid);
      const chatRef = doc(db, "chats", chatId);

      try {
        const existing = await getDoc(chatRef);

        if (!existing.exists()) {
          const now = new Date().toISOString();

          await setDoc(chatRef, {
            propertyId: String(property.id),
            propertyTitle: property.title || "",
            ownerId: String(property.ownerId),
            ownerName: property.ownerName || "",
            tenantId: uid,
            tenantName: readCachedName(),
            participants: [String(property.ownerId), uid],
            lastMessage: "",
            lastMessageAt: "",
            lastSenderId: "",
            ownerReadAt: "",
            tenantReadAt: "",
            createdAt: now,
          });
        }

        return { success: true, chatId };
      } catch (error) {
        console.error("تعذر فتح المحادثة:", error);
        return { success: false, message: "تعذر فتح المحادثة. حاول مرة أخرى." };
      }
    },
    [uid]
  );

  // إرسال رسالة (الرسالة + تحديث المحادثة + إشعار للطرف الآخر في عملية واحدة)
  const sendMessage = useCallback(
    async (chat, text) => {
      // نقص بالحروف الكاملة (وليس وحدات UTF-16) حتى لا يُقطع إيموجي في المنتصف
      const message = Array.from(String(text || "").trim())
        .slice(0, MAX_MESSAGE_LENGTH)
        .join("");

      if (!uid || !chat?.id || !message) {
        return { success: false };
      }

      const now = new Date().toISOString();
      const otherId = uid === chat.tenantId ? chat.ownerId : chat.tenantId;
      const myName = readCachedName() || "مستخدم";

      try {
        const batch = writeBatch(db);

        batch.set(doc(collection(db, "chats", chat.id, "messages")), {
          senderId: uid,
          text: message,
          createdAt: now,
        });

        batch.update(doc(db, "chats", chat.id), {
          lastMessage: Array.from(message).slice(0, 120).join(""),
          lastMessageAt: now,
          lastSenderId: uid,
          [getReadKey(chat, uid)]: now,
        });

        // إشعار واحد فقط لكل "دفعة" رسائل غير مقروءة (لتفادي إغراق الطرف الآخر)
        let notificationRef = null;

        if (!recipientHasPendingFromMe(chat, uid)) {
          notificationRef = doc(collection(db, "notifications"));

          batch.set(notificationRef, {
            userId: String(otherId),
            fromUserId: uid,
            type: "chat_message",
            requestId: chat.id,
            propertyId: String(chat.propertyId || ""),
            propertyTitle: chat.propertyTitle || "",
            actorName: myName,
            appointment: "",
            read: false,
            createdAt: now,
          });
        }

        await batch.commit();

        if (notificationRef) sendPush(notificationRef.id);

        return { success: true };
      } catch (error) {
        console.error("تعذر إرسال الرسالة:", error);
        return { success: false };
      }
    },
    [uid]
  );

  // تحديد المحادثة كمقروءة
  const markChatRead = useCallback(
    async (chat) => {
      if (!uid || !chat?.id || !isChatUnread(chat, uid)) return;

      try {
        await updateDoc(doc(db, "chats", chat.id), {
          [getReadKey(chat, uid)]: new Date().toISOString(),
        });
      } catch (error) {
        console.warn("تعذر تحديث حالة القراءة:", error?.code || error);
      }
    },
    [uid]
  );

  const value = useMemo(
    () => ({
      chats,
      chatsLoaded,
      unreadChatsCount,
      getOrCreateChat,
      sendMessage,
      markChatRead,
    }),
    [chats, chatsLoaded, unreadChatsCount, getOrCreateChat, sendMessage, markChatRead]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useChats() {
  const context = useContext(ChatContext);

  if (!context) {
    throw new Error("useChats must be used inside <ChatProvider>");
  }

  return context;
}
