import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FaArrowLeft, FaArrowRight, FaPaperPlane, FaRegSmile } from "react-icons/fa";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { db } from "../../firebase/firebase.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";
import { useChats } from "../../context/ChatContext.jsx";
import { useProperties } from "../../context/PropertyContext";
import {
  REACTIONS,
  formatChatTime,
  getOtherParty,
  isEmojiOnly,
  summarizeReactions,
} from "../../utils/chatUtils.js";
import EmojiPicker from "../../components/chat/EmojiPicker";
import VoiceRecorder from "../../components/chat/VoiceRecorder";
import VoiceMessage from "../../components/chat/VoiceMessage";
import "../../styles/Chat.css";

function ChatPage() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { language } = useLanguage();
  const isArabic = language === "ar";

  const { chats, chatsLoaded, sendMessage, sendVoice, toggleReaction, refreshMyName, markChatRead } =
    useChats();
  const { notifications, markNotificationRead, properties } = useProperties();

  const uid = user?.uid;
  const chat = chats.find((item) => item.id === chatId);
  // لو اسم المالك لسه مش مخزّن في المحادثة نجيبه من بيانات العقار
  const chatProperty = chat
    ? properties.find((item) => String(item.id) === String(chat.propertyId))
    : null;
  const other = chat
    ? getOtherParty(chat, uid, isArabic, chatProperty?.ownerName || "")
    : null;

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const bottomRef = useRef(null);
  const textareaRef = useRef(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [reactionTarget, setReactionTarget] = useState(null);

  // رسائل المحادثة بشكل لحظي (آخر 100 رسالة)
  useEffect(() => {
    if (!chatId || !chat) return undefined;

    const unsubscribe = onSnapshot(
      query(
        collection(db, "chats", chatId, "messages"),
        orderBy("createdAt", "desc"),
        limit(100)
      ),
      (snapshot) => {
        setMessages(
          snapshot.docs
            .map((docSnap) => ({ ...docSnap.data(), id: docSnap.id }))
            .reverse()
        );
      },
      (snapshotError) => console.error("خطأ في جلب الرسائل:", snapshotError)
    );

    return unsubscribe;
    // المحادثة نفسها تتغير مع كل رسالة، فنعتمد على وجودها فقط
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, Boolean(chat)]);

  // تحديد المحادثة (وإشعاراتها) كمقروءة عند فتحها أو وصول رسالة جديدة
  useEffect(() => {
    if (!chat) return;

    markChatRead(chat);

    notifications
      .filter(
        (item) =>
          item.type === "chat_message" && item.requestId === chatId && !item.read
      )
      .forEach((item) => markNotificationRead(item.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat?.lastMessageAt, chatId]);

  // تحديث اسمي داخل المحادثة لو اتغير في ملفي الشخصي
  useEffect(() => {
    if (chat) refreshMyName(chat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, Boolean(chat)]);

  // النزول لآخر رسالة
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  const goBack = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/messages");
  };

  const handleSend = async () => {
    if (!chat || sending || !text.trim()) return;

    setSending(true);
    setError("");

    const result = await sendMessage(chat, text);

    if (result.success) {
      setText("");
    } else {
      setError(
        isArabic
          ? "تعذر إرسال الرسالة. حاول مرة أخرى."
          : "Could not send the message. Please try again."
      );
    }

    setSending(false);
  };

  // الضغط على فقاعة الرسالة يفتح/يقفل شريط التفاعلات (ما عدا الأزرار والصوت)
  const handleBubbleClick = (event, messageId) => {
    if (event.target.closest("button, audio, a")) return;

    setReactionTarget((current) => (current === messageId ? null : messageId));
  };

  const handleReact = async (message, emoji) => {
    setReactionTarget(null);
    await toggleReaction(chatId, message, emoji);
  };

  const handleSendVoice = async (voice) => {
    const result = await sendVoice(chat, voice);

    if (!result.success) {
      throw new Error(result.reason || "voice failed");
    }
  };

  // إدراج الإيموجي مكان المؤشر داخل الرسالة
  const insertEmoji = (emoji) => {
    const field = textareaRef.current;
    const start = field?.selectionStart ?? text.length;
    const end = field?.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);

    if (Array.from(next).length > 1000) return;

    setText(next);

    requestAnimationFrame(() => {
      if (!field) return;
      field.focus();
      const position = start + emoji.length;
      field.setSelectionRange(position, position);
    });
  };

  const handleKeyDown = (event) => {
    // Enter للإرسال، و Shift+Enter لسطر جديد
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  const BackIcon = isArabic ? FaArrowRight : FaArrowLeft;

  if (!chat) {
    return (
      <div className="chat-page" dir={isArabic ? "rtl" : "ltr"}>
        <header className="chat-header">
          <button type="button" onClick={goBack} aria-label={isArabic ? "رجوع" : "Back"}>
            <BackIcon />
          </button>
          <div className="chat-header-text">
            <strong>{isArabic ? "المحادثة" : "Chat"}</strong>
          </div>
        </header>

        <p className="chat-empty">
          {chatsLoaded
            ? isArabic
              ? "هذه المحادثة غير موجودة أو ليس لديك صلاحية لفتحها."
              : "This conversation does not exist or you do not have access."
            : "..."}
        </p>
      </div>
    );
  }

  return (
    <div className="chat-page" dir={isArabic ? "rtl" : "ltr"}>
      <header className="chat-header">
        <button type="button" onClick={goBack} aria-label={isArabic ? "رجوع" : "Back"}>
          <BackIcon />
        </button>

        <div className="chat-header-text">
          <strong>{other.displayName}</strong>
          <button
            type="button"
            className="chat-property-link"
            onClick={() => navigate(`/property/${chat.propertyId}`)}
          >
            {chat.propertyTitle || (isArabic ? "عرض العقار" : "View property")}
          </button>
        </div>
      </header>

      <div className="chat-messages">
        {messages.length === 0 && (
          <p className="chat-empty">
            {isArabic
              ? "ابدأ المحادثة بإرسال رسالة."
              : "Start the conversation by sending a message."}
          </p>
        )}

        {messages.map((message) => {
          const mine = message.senderId === uid;

          return (
            <div
              key={message.id}
              className={`chat-bubble ${mine ? "mine" : "theirs"}${isEmojiOnly(message.text) ? " emoji-only" : ""}`}
              onClick={(event) => handleBubbleClick(event, message.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && event.target === event.currentTarget) {
                  setReactionTarget((current) => (current === message.id ? null : message.id));
                }
              }}
              tabIndex={0}
              title={isArabic ? "اضغط للتفاعل" : "Tap to react"}
            >
              {message.type === "voice" ? (
                <VoiceMessage chatId={chatId} message={message} isArabic={isArabic} />
              ) : (
                <span className="chat-text" dir="auto">
                  {message.text}
                </span>
              )}
              <small>{formatChatTime(message.createdAt, isArabic)}</small>

              {summarizeReactions(message.reactions, uid).length > 0 && (
                <div className="chat-reactions">
                  {summarizeReactions(message.reactions, uid).map((item) => (
                    <button
                      key={item.emoji}
                      type="button"
                      className={item.mine ? "reaction-pill mine" : "reaction-pill"}
                      onClick={() => handleReact(message, item.emoji)}
                      aria-label={`${item.emoji} ${item.count}`}
                    >
                      {item.emoji} {item.count > 1 ? item.count : ""}
                    </button>
                  ))}
                </div>
              )}

              {reactionTarget === message.id && (
                <div className="reaction-bar" role="group" aria-label={isArabic ? "التفاعلات" : "Reactions"}>
                  {REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleReact(message, emoji)}
                      aria-label={emoji}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <div ref={bottomRef} />
      </div>

      {error && <p className="chat-error">{error}</p>}

      <div className="chat-composer-wrap">
        {showEmoji && (
          <EmojiPicker
            onSelect={insertEmoji}
            onClose={() => setShowEmoji(false)}
            isArabic={isArabic}
          />
        )}

        <div className="chat-composer">
          <button
            type="button"
            className="chat-emoji-btn"
            onClick={() => setShowEmoji((value) => !value)}
            aria-label={isArabic ? "إيموجي" : "Emoji"}
            aria-expanded={showEmoji}
          >
            <FaRegSmile />
          </button>

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            dir="auto"
            maxLength={1000}
            placeholder={isArabic ? "اكتب رسالتك..." : "Type your message..."}
            aria-label={isArabic ? "الرسالة" : "Message"}
          />

          {text.trim() ? (
            <button
              type="button"
              onClick={handleSend}
              disabled={sending}
              aria-label={isArabic ? "إرسال" : "Send"}
            >
              <FaPaperPlane />
            </button>
          ) : (
            <VoiceRecorder
              onSend={handleSendVoice}
              onError={setError}
              isArabic={isArabic}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default ChatPage;
