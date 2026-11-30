import { useEffect, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../../firebase/firebase.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useProperties } from "../../context/PropertyContext";
import StarRating from "../common/StarRating";
import {
  buildReviewId,
  getReviewEligibility,
  summarizeReviews,
} from "../../utils/reviewUtils.js";
import "../../styles/Reviews.css";

const readCachedName = () => {
  try {
    const user = JSON.parse(localStorage.getItem("baytakUser"));
    return user?.fullName || user?.name || "";
  } catch {
    return "";
  }
};

const formatDate = (value) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("ar-EG", { year: "numeric", month: "short", day: "numeric" });
};

// تقييمات العقار + تقييم المالك (متوسط تقييمات كل عقاراته) + نموذج التقييم للمستأجر
export default function PropertyReviews({ property }) {
  const { user } = useAuth();
  const { viewingRequests } = useProperties();

  const propertyId = String(property.id);
  const ownerId = property.ownerId ? String(property.ownerId) : "";
  const uid = user?.uid || "";

  const [reviews, setReviews] = useState([]);
  const [ownerReviews, setOwnerReviews] = useState([]);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, "reviews"), where("propertyId", "==", propertyId)),
      (snapshot) =>
        setReviews(
          snapshot.docs
            .map((docSnap) => ({ ...docSnap.data(), id: docSnap.id }))
            .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        ),
      (error) => console.warn("تعذر جلب التقييمات:", error?.code || error)
    );

    return unsubscribe;
  }, [propertyId]);

  useEffect(() => {
    if (!ownerId) return undefined;

    const unsubscribe = onSnapshot(
      query(collection(db, "reviews"), where("ownerId", "==", ownerId)),
      (snapshot) => setOwnerReviews(snapshot.docs.map((docSnap) => docSnap.data())),
      (error) => console.warn("تعذر جلب تقييم المالك:", error?.code || error)
    );

    return unsubscribe;
  }, [ownerId]);

  const summary = summarizeReviews(reviews);
  const ownerSummary = summarizeReviews(ownerReviews);

  const myReview = uid ? reviews.find((review) => review.tenantId === uid) : null;
  const eligibility = getReviewEligibility(viewingRequests || [], propertyId, uid);

  // نملأ النموذج بتقييمي السابق (لو موجود)
  useEffect(() => {
    if (myReview) {
      setRating(Number(myReview.rating) || 0);
      setComment(myReview.comment || "");
    }
  }, [myReview?.id, myReview?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async () => {
    if (!rating) {
      setMessage("اختر عدد النجوم أولاً.");
      return;
    }

    setSaving(true);
    setMessage("");

    const now = new Date().toISOString();
    const text = comment.trim().slice(0, 500);

    try {
      if (myReview) {
        await updateDoc(doc(db, "reviews", myReview.id), {
          rating,
          comment: text,
          updatedAt: now,
        });
      } else {
        await setDoc(doc(db, "reviews", buildReviewId(propertyId, uid)), {
          propertyId,
          ownerId,
          tenantId: uid,
          tenantName: readCachedName() || "مستأجر",
          rating,
          comment: text,
          requestId: eligibility.requestId,
          createdAt: now,
          updatedAt: now,
        });
      }

      setMessage("تم حفظ تقييمك. شكراً لك!");
    } catch (error) {
      console.error("تعذر حفظ التقييم:", error);
      setMessage("تعذر حفظ التقييم. حاول مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!myReview || !window.confirm("هل تريد حذف تقييمك؟")) return;

    try {
      await deleteDoc(doc(db, "reviews", myReview.id));
      setRating(0);
      setComment("");
      setMessage("تم حذف تقييمك.");
    } catch (error) {
      console.error("تعذر حذف التقييم:", error);
      setMessage("تعذر حذف التقييم.");
    }
  };

  return (
    <section className="reviews-section">
      <h3>التقييمات</h3>

      <div className="reviews-summary">
        <div>
          <strong className="reviews-average">
            {summary.count ? summary.average.toFixed(1) : "—"}
          </strong>
          <StarRating value={summary.average} size={20} />
          <small>
            {summary.count ? `${summary.count} تقييم لهذا العقار` : "لا توجد تقييمات لهذا العقار بعد"}
          </small>
        </div>

        {ownerSummary.count > 0 && (
          <div className="reviews-owner">
            <small>تقييم المالك</small>
            <strong>{ownerSummary.average.toFixed(1)} ★</strong>
            <small>({ownerSummary.count} تقييم لكل عقاراته)</small>
          </div>
        )}
      </div>

      {uid && eligibility.eligible && (
        <div className="review-form">
          <strong>{myReview ? "تعديل تقييمك" : "قيّم هذا العقار"}</strong>

          <StarRating value={rating} onChange={setRating} size={28} label="تقييمك" />

          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder="اكتب رأيك بعد المعاينة (اختياري)"
          />

          <div className="review-form-actions">
            <button type="button" onClick={handleSubmit} disabled={saving}>
              {saving ? "..." : myReview ? "حفظ التعديل" : "إرسال التقييم"}
            </button>

            {myReview && (
              <button type="button" className="secondary" onClick={handleDelete}>
                حذف تقييمي
              </button>
            )}
          </div>

          {message && <p className="review-message">{message}</p>}
        </div>
      )}

      {uid && !eligibility.eligible && eligibility.waiting && (
        <p className="review-hint">تقدر تقيّم العقار بعد موعد المعاينة المقبول.</p>
      )}

      {uid && !eligibility.eligible && !eligibility.waiting && !myReview && (
        <p className="review-hint">
          التقييم متاح للمستأجرين الذين عاينوا العقار بعد قبول المالك لطلب المعاينة.
        </p>
      )}

      <ul className="reviews-list">
        {reviews.map((review) => (
          <li key={review.id}>
            <div className="review-top">
              <strong>{review.tenantName || "مستأجر"}</strong>
              <StarRating value={review.rating} size={14} />
              <small>{formatDate(review.createdAt)}</small>
            </div>

            {review.comment && <p dir="auto">{review.comment}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
