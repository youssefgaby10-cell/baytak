// Vercel Serverless Function: صفحة العقار /property/:id بمحتوى جاهز على السيرفر (SEO + معاينة المشاركة)
//
// التطبيق (React) بيرسم الصفحة في المتصفح، فمحركات البحث وروابط واتساب/فيسبوك كانت بتشوف صفحة فاضية.
// هنا بنقرأ بيانات العقار من Firestore (قراءة عامة) ونحقن في الـ HTML نفسه: العنوان، الوصف،
// الصورة، البيانات المنظّمة، ومحتوى نصي حقيقي. بعدها React يكمّل شغله عادي للمستخدم.

import { getPropertyTypeLabel } from "../src/utils/propertySearch.js";

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "baytak-6bf35";
const DEFAULT_SITE_URL = "https://baytak-7di4.vercel.app";
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

const FIELDS = [
  "title", "description", "price", "rooms", "bathrooms", "area", "type", "listingType",
  "governorate", "city", "location", "createdAt", "latitude", "longitude", "ownerName",
];

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// قيمة Firestore REST -> قيمة عادية
function plain(value) {
  if (!value || typeof value !== "object") return undefined;
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(plain);
  if ("mapValue" in value) {
    return Object.fromEntries(
      Object.entries(value.mapValue.fields || {}).map(([key, item]) => [key, plain(item)])
    );
  }
  return undefined;
}

const fromFields = (fields = {}) =>
  Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, plain(value)]));

// نستخدم نفس الدومين اللي دخل منه الزائر لو كان آمناً (vercel.app أو SITE_URL)، وإلا الدومين الأساسي
function resolveOrigin(req) {
  const siteUrl = (process.env.SITE_URL || DEFAULT_SITE_URL).replace(/\/$/, "");
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").toLowerCase();

  let siteHost = "";
  try {
    siteHost = new URL(siteUrl).host;
  } catch {
    siteHost = "";
  }

  const safe = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.vercel\.app$/.test(host) || (siteHost && host === siteHost);

  return safe ? `https://${host}` : siteUrl;
}

function buildPage(template, { property, id, origin }) {
  const typeLabel = getPropertyTypeLabel(property, true);
  const listing = property.listingType === "rent" ? "للإيجار" : "للبيع";
  const where = property.location || property.city || property.governorate || "";
  const priceNumber = Number(property.price);
  const priceText = Number.isFinite(priceNumber) && property.price !== ""
    ? priceNumber.toLocaleString("en-US")
    : String(property.price ?? "");

  const title = `${property.title || "عقار"} | Baytak`;

  const summary = [
    typeLabel,
    listing,
    where ? `في ${where}` : "",
    property.area ? `- ${property.area} م²` : "",
    property.rooms ? `- ${property.rooms} غرف` : "",
    priceText ? `- السعر ${priceText} جنيه` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const description = (summary || String(property.description || "تفاصيل العقار على Baytak")).slice(0, 155);
  const canonical = `${origin}/property/${id}`;
  const image = `${origin}/api/property-image?id=${id}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: property.title || "عقار",
    description: String(property.description || summary).slice(0, 300),
    url: canonical,
    image,
    ...(property.createdAt ? { datePosted: property.createdAt } : {}),
  };

  const headTags = [
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`,
  ].join("\n    ");

  const details = [
    property.rooms ? `<li>عدد الغرف: ${escapeHtml(property.rooms)}</li>` : "",
    property.bathrooms ? `<li>عدد الحمامات: ${escapeHtml(property.bathrooms)}</li>` : "",
    property.area ? `<li>المساحة: ${escapeHtml(property.area)} م²</li>` : "",
    property.governorate ? `<li>المحافظة: ${escapeHtml(property.governorate)}</li>` : "",
  ].join("");

  const body = `<main dir="rtl" style="font-family: sans-serif; padding: 24px; max-width: 760px; margin: 0 auto; color: #333;">
        <h1>${escapeHtml(property.title || "عقار")}</h1>
        <p>${escapeHtml([listing, typeLabel, where].filter(Boolean).join(" · "))}</p>
        ${priceText ? `<p><strong>السعر: ${escapeHtml(priceText)} جنيه</strong></p>` : ""}
        ${details ? `<ul>${details}</ul>` : ""}
        ${property.description ? `<p>${escapeHtml(property.description)}</p>` : ""}
        <p><a href="/">عقارات أخرى على Baytak</a></p>
      </main>`;

  let html = template
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta\s+name="description"[^>]*>\s*/i, "")
    .replace(/<meta\s+name="twitter:card"[^>]*>\s*/i, "")
    .replace(/<meta\s+property="og:(?:title|description|image|type|url)"[^>]*>\s*/gi, "");

  html = html.replace("</head>", `    ${headTags}\n  </head>`);
  html = html.replace(/<div id="root">[\s\S]*?<\/div>/, `<div id="root">\n      ${body}\n    </div>`);

  return html;
}

export default async function handler(req, res) {
  const id = String(req.query?.id || "");
  const origin = resolveOrigin(req);

  // الـ HTML الأساسي للتطبيق (ملف ثابت، لا يمر على rewrites)
  let template = "";

  try {
    const templateResponse = await fetch(`${origin}/index.html`);
    if (!templateResponse.ok) throw new Error(`template ${templateResponse.status}`);
    template = await templateResponse.text();
  } catch (error) {
    console.error("Could not load index.html:", error);
    return res.status(500).send("Temporary error");
  }

  const sendHtml = (status, html, cache) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", cache);
    return res.status(status).send(html);
  };

  const notFound = () =>
    sendHtml(
      404,
      template.replace("</head>", '    <meta name="robots" content="noindex" />\n  </head>'),
      "public, s-maxage=60"
    );

  if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return notFound();

  try {
    const query = FIELDS.map((field) => `mask.fieldPaths=${field}`).join("&");
    const response = await fetch(`${DOCS}/properties/${id}?${query}`);

    if (response.status === 404 || response.status === 403) return notFound();
    if (!response.ok) throw new Error(`firestore ${response.status}`);

    const property = fromFields((await response.json()).fields);

    if (!property.title) return notFound();

    return sendHtml(
      200,
      buildPage(template, { property, id, origin }),
      "public, s-maxage=300, stale-while-revalidate=3600"
    );
  } catch (error) {
    console.error("Could not render property page:", error);

    // في حالة أي خطأ نعرض التطبيق العادي (بدون محتوى مدمج) بدل صفحة خطأ
    return sendHtml(200, template, "public, s-maxage=30");
  }
}
