// أدوات التقييمات (قابلة للاختبار بدون Firebase)

export const buildReviewId = (propertyId, tenantId) => `${propertyId}_${tenantId}`;

// متوسط التقييمات وعددها
export function summarizeReviews(reviews = []) {
  const ratings = reviews
    .map((review) => Number(review.rating))
    .filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);

  if (ratings.length === 0) return { average: 0, count: 0 };

  const sum = ratings.reduce((total, rating) => total + rating, 0);

  return {
    average: Math.round((sum / ratings.length) * 10) / 10,
    count: ratings.length,
  };
}

// تجميع التقييمات حسب العقار: { propertyId: {average, count} }
export function summarizeByProperty(reviews = []) {
  const groups = {};

  reviews.forEach((review) => {
    const key = String(review.propertyId);
    (groups[key] = groups[key] || []).push(review);
  });

  return Object.fromEntries(
    Object.entries(groups).map(([key, list]) => [key, summarizeReviews(list)])
  );
}

// هل المستأجر يقدر يقيّم العقار؟ (لازم طلب معاينة مقبول، وموعده فات)
export function getReviewEligibility(requests = [], propertyId, uid, now = Date.now()) {
  const accepted = requests.filter(
    (request) =>
      String(request.propertyId) === String(propertyId) &&
      String(request.tenantId) === String(uid) &&
      ["accepted", "completed"].includes(request.status)
  );

  if (accepted.length === 0) return { eligible: false, waiting: false, requestId: "" };

  const past = accepted.find((request) => {
    const time = Date.parse(request.appointment);
    return Number.isFinite(time) && time <= now;
  });

  if (past) return { eligible: true, waiting: false, requestId: past.id };

  // عنده طلب مقبول لكن موعد المعاينة لسه ما جاش
  return { eligible: false, waiting: true, requestId: "" };
}
