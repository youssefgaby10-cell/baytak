import { useEffect, useRef, useState } from "react";
import { FaCheck, FaMicrophone, FaTimes } from "react-icons/fa";
import { formatDuration } from "../../utils/chatUtils.js";

// تسجيل رسالة صوتية: اضغط الميكروفون للبدء، ✓ للإرسال، ✕ للإلغاء

const pickMimeType = () => {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

  return candidates.find((type) => window.MediaRecorder?.isTypeSupported?.(type)) || "";
};

const blobToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

export default function VoiceRecorder({ onSend, onError, isArabic = true }) {
  const [state, setState] = useState("idle"); // idle | recording | processing
  const [seconds, setSeconds] = useState(0);

  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const startedAtRef = useRef(0);
  const cancelledRef = useRef(false);
  const maxSecondsRef = useRef(60);

  const releaseMicrophone = () => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  // عند مغادرة الصفحة نوقف التسجيل ونحرر الميكروفون
  useEffect(
    () => () => {
      cancelledRef.current = true;

      if (recorderRef.current?.state === "recording") recorderRef.current.stop();

      releaseMicrophone();
    },
    []
  );

  const supported =
    typeof window !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    Boolean(window.MediaRecorder);

  if (!supported) return null;

  const stop = () => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  };

  const cancel = () => {
    cancelledRef.current = true;

    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    } else {
      releaseMicrophone();
      setState("idle");
    }
  };

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      streamRef.current = stream;
      chunksRef.current = [];
      cancelledRef.current = false;

      const mimeType = pickMimeType();

      // Safari (mp4) لا يلتزم بخفض الجودة، فنقصّر المدة لتبقى الرسالة صغيرة
      maxSecondsRef.current = mimeType.includes("mp4") ? 30 : 60;

      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType, audioBitsPerSecond: 24000 } : undefined
      );

      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        const duration = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));

        releaseMicrophone();

        if (cancelledRef.current) {
          setState("idle");
          setSeconds(0);
          return;
        }

        setState("processing");

        try {
          const type = recorder.mimeType || mimeType || "audio/webm";
          const blob = new Blob(chunksRef.current, { type });
          const data = await blobToBase64(blob);

          await onSend({
            data,
            mime: type.split(";")[0],
            duration: Math.min(duration, maxSecondsRef.current),
          });
        } catch {
          onError(
            isArabic
              ? "تعذر إرسال الرسالة الصوتية. حاول مرة أخرى."
              : "Could not send the voice message. Please try again."
          );
        } finally {
          setState("idle");
          setSeconds(0);
        }
      };

      startedAtRef.current = Date.now();
      recorder.start();
      setSeconds(0);
      setState("recording");

      timerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setSeconds(elapsed);

        // عند الوصول للحد الأقصى نرسل التسجيل تلقائياً
        if (elapsed >= maxSecondsRef.current) stop();
      }, 250);
    } catch (error) {
      releaseMicrophone();

      onError(
        error?.name === "NotAllowedError"
          ? isArabic
            ? "لازم تسمح باستخدام الميكروفون من إعدادات المتصفح."
            : "Please allow microphone access in your browser settings."
          : isArabic
            ? "تعذر تشغيل الميكروفون على هذا الجهاز."
            : "Could not start the microphone on this device."
      );
    }
  };

  return (
    <>
      <button
        type="button"
        className="voice-mic"
        onClick={start}
        disabled={state !== "idle"}
        aria-label={isArabic ? "تسجيل رسالة صوتية" : "Record a voice message"}
      >
        <FaMicrophone />
      </button>

      {state !== "idle" && (
        <div className="voice-bar" role="status">
          <button
            type="button"
            className="voice-cancel"
            onClick={cancel}
            disabled={state === "processing"}
            aria-label={isArabic ? "إلغاء" : "Cancel"}
          >
            <FaTimes />
          </button>

          <span className="voice-timer">
            <span className="voice-dot" aria-hidden="true" />
            {state === "processing"
              ? isArabic ? "جارٍ الإرسال..." : "Sending..."
              : `${formatDuration(seconds)} / ${formatDuration(maxSecondsRef.current)}`}
          </span>

          <button
            type="button"
            className="voice-send"
            onClick={stop}
            disabled={state === "processing"}
            aria-label={isArabic ? "إرسال" : "Send"}
          >
            <FaCheck />
          </button>
        </div>
      )}
    </>
  );
}
