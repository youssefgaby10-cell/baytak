// Vercel Serverless Function: /api/property-image?id=...
// صور العقارات محفوظة داخل Firestore (base64)، فمحركات البحث وتطبيقات المشاركة تحتاج رابط صورة حقيقي.
// هنا نفكّ أول صورة ونرجعها كصورة عادية (للـ og:image).

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "baytak-6bf35";
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

const DATA_URL = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/;

export default async function handler(req, res) {
  const id = String(req.query?.id || "");

  const fallback = () => {
    res.setHeader("Cache-Control", "public, s-maxage=600");
    res.setHeader("Location", "/icons/icon-512.png");
    return res.status(302).end();
  };

  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return fallback();

  try {
    const response = await fetch(
      `${DOCS}/properties/${id}?mask.fieldPaths=images&mask.fieldPaths=image`
    );

    if (!response.ok) return fallback();

    const fields = (await response.json()).fields || {};

    const candidates = [
      ...((fields.images?.arrayValue?.values || []).map((item) => item.stringValue)),
      fields.image?.stringValue,
    ].filter(Boolean);

    const first = candidates[0];

    if (!first) return fallback();

    if (/^https?:\/\//i.test(first)) {
      res.setHeader("Cache-Control", "public, s-maxage=3600");
      res.setHeader("Location", first);
      return res.status(302).end();
    }

    const match = DATA_URL.exec(first);

    if (!match) return fallback();

    res.setHeader("Content-Type", match[1]);
    res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");

    return res.status(200).send(Buffer.from(match[2].replace(/\s/g, ""), "base64"));
  } catch (error) {
    console.error("property-image error:", error);
    return fallback();
  }
}
