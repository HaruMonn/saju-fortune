import { addFeedback, getMetrics, incrMetric, resetMetrics } from "./_store.js";

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const data = await getMetrics();
      return res.status(200).json({ ok: true, ...data });
    }
    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      if (body.action === "revenue") {
        const amt = Number(body.amount) || 0;
        await incrMetric("saju_revenue_krw", amt);
        const data = await getMetrics();
        return res.status(200).json({ ok: true, ...data });
      }
      if (body.action === "reset") {
        await resetMetrics();
        const data = await getMetrics();
        return res.status(200).json({ ok: true, ...data });
      }
      if (body.action === "feedback" && body.text) {
        const entry = {
          time: new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" }),
          text: String(body.text).slice(0, 300)
        };
        await addFeedback(entry);
        const data = await getMetrics();
        return res.status(200).json({ ok: true, ...data });
      }
      return res.status(400).json({ ok: false, error: "Invalid action" });
    }
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
