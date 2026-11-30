import { auth } from "../firebase/firebase.js";

// يطلب من السيرفر إرسال إشعار موبايل لإشعار تم إنشاؤه للتو (لا يوقف شيئاً لو فشل)
export function sendPush(notificationId) {
  const currentUser = auth.currentUser;

  if (!currentUser || !notificationId) return;

  currentUser
    .getIdToken()
    .then((token) =>
      fetch("/api/send-push", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ notificationId }),
      })
    )
    .catch(() => {});
}
