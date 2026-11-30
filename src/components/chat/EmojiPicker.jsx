import { useEffect, useRef, useState } from "react";

// قايمة إيموجي جاهزة (بدون أي مكتبة). على الموبايل لوحة الإيموجي الأصلية تعمل أيضاً.
const CATEGORIES = [
  {
    id: "faces",
    icon: "😊",
    ar: "وجوه",
    en: "Smileys",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "🙂",
      "😉", "😍", "🥰", "😘", "😎", "🤩", "🥳", "🤔", "😮", "😢",
      "😭", "😡", "😴", "🙄", "😬", "🤗", "😇", "🥺", "😋", "🤭",
    ],
  },
  {
    id: "hands",
    icon: "👍",
    ar: "إيماءات",
    en: "Gestures",
    emojis: [
      "👍", "👎", "👏", "🙌", "🙏", "🤝", "👌", "✌️", "🤞", "💪",
      "👋", "🤙", "☝️", "👀", "✍️", "🤷", "🙋", "🤦",
    ],
  },
  {
    id: "symbols",
    icon: "❤️",
    ar: "رموز",
    en: "Symbols",
    emojis: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "💯", "✅", "❌",
      "⭐", "🔥", "🎉", "✨", "⚡", "❓", "❗", "💬", "👑", "🎁",
    ],
  },
  {
    id: "home",
    icon: "🏠",
    ar: "عقارات",
    en: "Property",
    emojis: [
      "🏠", "🏡", "🏢", "🏬", "🏗️", "🔑", "📍", "🛏️", "🛁", "🚿",
      "🛋️", "🌳", "🅿️", "🚗", "💰", "💵", "📅", "⏰", "📞", "📷",
      "📋", "📝",
    ],
  },
];

export default function EmojiPicker({ onSelect, onClose, isArabic = true }) {
  const [active, setActive] = useState(CATEGORIES[0].id);
  const rootRef = useRef(null);

  // إغلاق بـ Esc أو بالضغط خارج القايمة
  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === "Escape") onClose();
    };

    const handleClick = (event) => {
      if (
        rootRef.current &&
        !rootRef.current.contains(event.target) &&
        !event.target.closest?.(".chat-emoji-btn")
      ) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("touchstart", handleClick);

    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("touchstart", handleClick);
    };
  }, [onClose]);

  const category = CATEGORIES.find((item) => item.id === active) || CATEGORIES[0];

  return (
    <div className="emoji-picker" ref={rootRef} role="dialog" aria-label={isArabic ? "اختر إيموجي" : "Pick an emoji"}>
      <div className="emoji-tabs" role="tablist">
        {CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === active}
            aria-label={isArabic ? item.ar : item.en}
            className={item.id === active ? "active" : ""}
            onClick={() => setActive(item.id)}
          >
            {item.icon}
          </button>
        ))}
      </div>

      <div className="emoji-grid">
        {category.emojis.map((emoji) => (
          <button key={emoji} type="button" onClick={() => onSelect(emoji)} aria-label={emoji}>
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
