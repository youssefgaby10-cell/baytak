import { summarizeByProperty } from "./reviewUtils.js";
import { getPropertyTypeLabel } from "./propertySearch.js";

// يجهّز أوراق ملف Excel الخاص بالمالك (عقاراته + طلبات المعاينة + التقييمات)

const STATUS_AR = {
  pending: "قيد الانتظار",
  accepted: "مقبول",
  rejected: "مرفوض",
  cancelled: "ملغي",
  completed: "تمت المعاينة",
};

const STATUS_EN = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
  cancelled: "Cancelled",
  completed: "Completed",
};

const pad = (n) => String(n).padStart(2, "0");

// تاريخ ووقت مقروء: 2026-11-28 14:30 (بتوقيت الجهاز)
export function formatStamp(value) {
  if (!value) return "";

  // موعد المعاينة محفوظ بتوقيت المستخدم بدون منطقة زمنية: 2026-12-25T16:15
  const local = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(String(value));
  if (local && !/[zZ]|[+-]\d{2}:\d{2}$/.test(String(value))) return `${local[1]} ${local[2]}`;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const numberOrEmpty = (value) => {
  const number = Number(value);
  return value !== "" && value != null && Number.isFinite(number) ? number : "";
};

export function buildOwnerSheets({ properties = [], requests = [], reviews = [], origin = "", isArabic = true }) {
  const L = isArabic
    ? {
        sheets: ["العقارات", "طلبات المعاينة", "التقييمات"],
        property: "العقار", type: "النوع", listing: "العرض", sale: "بيع", rent: "إيجار",
        governorate: "المحافظة", area: "المنطقة", price: "السعر (جنيه)", rooms: "الغرف",
        size: "المساحة (م²)", views: "المشاهدات", requests: "طلبات المعاينة", newRequests: "طلبات جديدة",
        rating: "متوسط التقييم", ratingCount: "عدد التقييمات", published: "تاريخ النشر", link: "رابط العقار",
        tenant: "المستأجر", phone: "رقم المستأجر", appointment: "موعد المعاينة", status: "الحالة",
        note: "ملاحظات المستأجر", requestedAt: "تاريخ الطلب", updatedAt: "آخر تحديث",
        stars: "التقييم (من 5)", comment: "التعليق", date: "التاريخ",
      }
    : {
        sheets: ["Properties", "Viewing requests", "Reviews"],
        property: "Property", type: "Type", listing: "Listing", sale: "Sale", rent: "Rent",
        governorate: "Governorate", area: "Area", price: "Price (EGP)", rooms: "Rooms",
        size: "Size (m²)", views: "Views", requests: "Viewing requests", newRequests: "New requests",
        rating: "Average rating", ratingCount: "Reviews", published: "Published", link: "Link",
        tenant: "Tenant", phone: "Tenant phone", appointment: "Appointment", status: "Status",
        note: "Tenant note", requestedAt: "Requested at", updatedAt: "Last update",
        stars: "Rating (of 5)", comment: "Comment", date: "Date",
      };

  const statusNames = isArabic ? STATUS_AR : STATUS_EN;
  const ratingByProperty = summarizeByProperty(reviews);

  const titleById = Object.fromEntries(properties.map((p) => [String(p.id), p.title || ""]));

  // ===== العقارات =====
  const propertyRows = properties.map((property) => {
    const related = requests.filter((r) => String(r.propertyId) === String(property.id));
    const rating = ratingByProperty[String(property.id)];

    return [
      property.title || "",
      getPropertyTypeLabel(property, isArabic),
      property.listingType === "rent" ? L.rent : L.sale,
      property.governorate || "",
      property.location || property.city || "",
      numberOrEmpty(property.price),
      numberOrEmpty(property.rooms),
      numberOrEmpty(property.area),
      Number(property.views) || 0,
      related.length,
      related.filter((r) => r.status === "pending").length,
      rating ? rating.average : "",
      rating ? rating.count : 0,
      formatStamp(property.createdAt),
      origin ? `${origin}/property/${property.id}` : "",
    ];
  });

  // ===== طلبات المعاينة =====
  const requestRows = [...requests]
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
    .map((request) => [
      request.propertyTitle || titleById[String(request.propertyId)] || "",
      request.tenantName || "",
      // نفس قاعدة الموقع: الرقم يظهر للطلبات الجديدة والمقبولة فقط
      ["pending", "accepted"].includes(request.status) ? request.tenantPhone || "" : "",
      formatStamp(request.appointment),
      statusNames[request.status] || request.status || "",
      request.note || "",
      formatStamp(request.createdAt),
      formatStamp(request.updatedAt),
    ]);

  // ===== التقييمات =====
  const reviewRows = [...reviews]
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
    .map((review) => [
      titleById[String(review.propertyId)] || "",
      review.tenantName || "",
      Number(review.rating) || "",
      review.comment || "",
      formatStamp(review.createdAt),
    ]);

  return [
    {
      name: L.sheets[0],
      columns: [
        { header: L.property, width: 34 }, { header: L.type, width: 14 }, { header: L.listing, width: 10 },
        { header: L.governorate, width: 16 }, { header: L.area, width: 20 },
        { header: L.price, width: 16, type: "int" }, { header: L.rooms, width: 9, type: "int" },
        { header: L.size, width: 12, type: "int" }, { header: L.views, width: 12, type: "int" },
        { header: L.requests, width: 16, type: "int" }, { header: L.newRequests, width: 14, type: "int" },
        { header: L.rating, width: 14, type: "decimal" }, { header: L.ratingCount, width: 14, type: "int" },
        { header: L.published, width: 18 }, { header: L.link, width: 46 },
      ],
      rows: propertyRows,
    },
    {
      name: L.sheets[1],
      columns: [
        { header: L.property, width: 34 }, { header: L.tenant, width: 22 }, { header: L.phone, width: 18 },
        { header: L.appointment, width: 18 }, { header: L.status, width: 14 }, { header: L.note, width: 40 },
        { header: L.requestedAt, width: 18 }, { header: L.updatedAt, width: 18 },
      ],
      rows: requestRows,
    },
    {
      name: L.sheets[2],
      columns: [
        { header: L.property, width: 34 }, { header: L.tenant, width: 22 },
        { header: L.stars, width: 14, type: "int" }, { header: L.comment, width: 50 }, { header: L.date, width: 18 },
      ],
      rows: reviewRows,
    },
  ];
}
