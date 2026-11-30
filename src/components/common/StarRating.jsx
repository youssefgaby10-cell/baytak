import { FaRegStar, FaStar } from "react-icons/fa";

// عرض نجوم (للقراءة فقط) أو اختيار تقييم (لو تم تمرير onChange)
export default function StarRating({ value = 0, onChange, size = 18, label }) {
  const rounded = Math.round(Number(value) || 0);

  return (
    <span
      className="star-rating"
      role={onChange ? "radiogroup" : "img"}
      aria-label={label || `${value} / 5`}
      style={{ fontSize: `${size}px` }}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= rounded;
        const Icon = filled ? FaStar : FaRegStar;

        if (!onChange) {
          return <Icon key={star} className={filled ? "star filled" : "star"} aria-hidden="true" />;
        }

        return (
          <button
            key={star}
            type="button"
            className={filled ? "star-btn filled" : "star-btn"}
            onClick={() => onChange(star)}
            role="radio"
            aria-checked={star === rounded}
            aria-label={`${star} / 5`}
          >
            <Icon />
          </button>
        );
      })}
    </span>
  );
}
