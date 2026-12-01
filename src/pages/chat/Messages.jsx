import { useNavigate } from "react-router-dom";
import { FaArrowLeft, FaArrowRight, FaCommentDots } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext.jsx";
import { useLanguage } from "../../context/LanguageContext.jsx";
import { useChats } from "../../context/ChatContext.jsx";
import { useProperties } from "../../context/PropertyContext";
import { formatChatTime, getOtherParty, isChatUnread } from "../../utils/chatUtils.js";
import { useSeo } from "../../utils/useSeo.js";
import "../../styles/Chat.css";

function Messages() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const { chats, chatsLoaded } = useChats();
  const { properties } = useProperties();

  useSeo({ title: "الرسائل | Baytak", noindex: true });

  const uid = user?.uid;
  const BackIcon = isArabic ? FaArrowRight : FaArrowLeft;

  // المحادثات اللي فيها رسائل فعلاً (المالك لا يرى محادثة فاضية)
  const visibleChats = chats.filter((chat) => chat.lastMessageAt);

  const goBack = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/home");
  };

  return (
    <div className="chat-page messages-page" dir={isArabic ? "rtl" : "ltr"}>
      <header className="chat-header">
        <button type="button" onClick={goBack} aria-label={isArabic ? "رجوع" : "Back"}>
          <BackIcon />
        </button>

        <div className="chat-header-text">
          <strong>{isArabic ? "الرسائل" : "Messages"}</strong>
        </div>
      </header>

      {!chatsLoaded && <p className="chat-empty">...</p>}

      {chatsLoaded && visibleChats.length === 0 && (
        <div className="chat-empty">
          <FaCommentDots aria-hidden="true" />
          <p>
            {isArabic
              ? "لا توجد رسائل بعد. تقدر تراسل مالك أي عقار من صفحة العقار."
              : "No messages yet. You can message a property owner from the property page."}
          </p>
        </div>
      )}

      <ul className="chat-list">
        {visibleChats.map((chat) => {
          const ownerFallback =
            properties.find((item) => String(item.id) === String(chat.propertyId))?.ownerName || "";
          const other = getOtherParty(chat, uid, isArabic, ownerFallback);
          const unread = isChatUnread(chat, uid);

          return (
            <li key={chat.id}>
              <button
                type="button"
                className={unread ? "chat-list-item unread" : "chat-list-item"}
                onClick={() => navigate(`/chat/${chat.id}`)}
              >
                <span className="chat-avatar" aria-hidden="true">
                  {(other.name || other.roleLabel || "?").trim().charAt(0).toUpperCase()}
                </span>

                <span className="chat-list-body">
                  <span className="chat-list-top">
                    <strong>{other.displayName}</strong>
                    <small>{formatChatTime(chat.lastMessageAt, isArabic)}</small>
                  </span>

                  <span className="chat-list-property">{chat.propertyTitle}</span>

                  <span className="chat-list-last" dir="auto">
                    {chat.lastSenderId === uid ? (isArabic ? "أنت: " : "You: ") : ""}
                    {chat.lastMessage}
                  </span>
                </span>

                {unread && <span className="chat-unread-dot" aria-label={isArabic ? "غير مقروء" : "Unread"} />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default Messages;
