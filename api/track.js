import { incrMetric } from "./_store.js";

const EVENT_MAP = {
  visit: "saju_visits",
  reading: "saju_readings",
  share: "saju_shares",
  upsell: "saju_upsell"
};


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
