import { useEffect, useRef, useState } from "react";
import { FaPause, FaPlay } from "react-icons/fa";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../firebase/firebase.js";
import { formatDuration } from "../../utils/chatUtils.js";

// رسالة صوتية: التسجيل نفسه لا يُحمَّل إلا عند أول ضغطة تشغيل
export default function VoiceMessage({ chatId, message, isArabic = true }) {
  const audioRef = useRef(null);
  const playAfterLoadRef = useRef(false);

  const [source, setSource] = useState("");
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(
    () => () => {
      audioRef.current?.pause();
    },
    []
  );

  // بعد تحميل التسجيل نشغّله مباشرة (لو المتصفح منع التشغيل التلقائي يضغط المستخدم مرة ثانية)
  useEffect(() => {
    if (source && playAfterLoadRef.current && audioRef.current) {
      playAfterLoadRef.current = false;
      audioRef.current.play().catch(() => {});
    }
  }, [source]);

  const handleToggle = async () => {
    const audio = audioRef.current;

    if (source) {
      if (!audio) return;

      if (audio.paused) audio.play().catch(() => {});
      else audio.pause();

      return;
    }

    setLoading(true);
    setFailed(false);

    try {
      const snapshot = await getDoc(doc(db, "chats", chatId, "voices", message.id));

      if (!snapshot.exists()) throw new Error("missing");

      const { data, mime } = snapshot.data();

      playAfterLoadRef.current = true;
      setSource(`data:${mime};base64,${data}`);
    } catch (error) {
      console.warn("تعذر تحميل الرسالة الصوتية:", error?.code || error);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="voice-message">
      <button
        type="button"
        className="voice-play"
        onClick={handleToggle}
        disabled={loading}
        aria-label={
          playing
            ? isArabic ? "إيقاف مؤقت" : "Pause"
            : isArabic ? "تشغيل" : "Play"
        }
      >
        {loading ? "…" : playing ? <FaPause /> : <FaPlay />}
      </button>

      <div className="voice-track" aria-hidden="true">
        <div className="voice-track-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>

      <span className="voice-duration">
        {failed
          ? isArabic ? "تعذر التحميل" : "Failed"
          : formatDuration(message.duration)}
      </span>

      <audio
        ref={audioRef}
        src={source || undefined}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        onTimeUpdate={(event) => {
          const total = event.target.duration || message.duration || 1;
          setProgress(Math.min(1, event.target.currentTime / total));
        }}
      />
    </div>
  );
}
