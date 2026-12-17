import { incrMetric } from "./_store.js";

const EVENT_MAP = {
  visit: "saju_visits",
  reading: "saju_readings",
  share: "saju_shares",
  upsell: "saju_upsell"
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const metricKey = EVENT_MAP[body.event];
    if (!metricKey) {
      return res.status(400).json({ ok: false, error: "Invalid event" });
    }
    const result = await incrMetric(metricKey, 1);
    return res.status(200).json({ ok: true, event: body.event, ...result });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
