import { incrMetric, incrMetrics } from "./_store.js";

const EVENT_MAP = {
  visit: "saju_visits",
  reading: "saju_readings",
  share: "saju_shares",
  upsell: "saju_upsell"
};

// 테스트 결제 상품 가격 (실제 과금 없음)
const PRICE = { krw: 1000, jpy: 100 };
const REVENUE_KEY = { krw: "saju_revenue_krw", jpy: "saju_revenue_jpy" };
const METHODS = new Set(["kakaopay", "naverpay", "tosspay", "card", "paypay", "applepay"]);

function send(res, status, payload) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(payload);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return send(res, 405, { ok: false, error: "Method not allowed" });
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});

    if (body.event === "purchase") {
      const currency = body.currency === "jpy" ? "jpy" : "krw";
      const price = PRICE[currency];
      const amount = body.amount == null ? price : Number(body.amount);
      if (amount !== price) {
        return send(res, 400, { ok: false, error: "Invalid amount" });
      }
      const method = body.method ? String(body.method) : "";
      if (method && !METHODS.has(method)) {
        return send(res, 400, { ok: false, error: "Invalid method" });
      }
      const result = await incrMetrics({
        saju_purchases: 1,
        [REVENUE_KEY[currency]]: price
      });
      return send(res, 200, {
        ok: true,
        event: "purchase",
        method,
        currency,
        amount: price,
        ...result
      });
    }

    const metricKey = EVENT_MAP[body.event];
    if (!metricKey) {
      return send(res, 400, { ok: false, error: "Invalid event" });
    }
    const result = await incrMetric(metricKey, 1);
    return send(res, 200, { ok: true, event: body.event, ...result });
  } catch (err) {
    return send(res, 500, { ok: false, error: err.message });
  }
}
