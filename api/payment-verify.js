import { claimPaymentOnce, incrMetrics } from "./_store.js";

// 상품 가격: 5단계 1:1 심층 리포트 1,000원 (토스페이먼츠 국내 채널은 KRW만 지원)
const EXPECTED_AMOUNT = 1000;
const EXPECTED_CURRENCY = "KRW";
const PORTONE_API = "https://api.portone.io";
const PAYMENT_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

function send(res, status, payload) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(payload);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return send(res, 405, { ok: false, reason: "method_not_allowed" });
  }

  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  } catch (err) {
    return send(res, 400, { ok: false, reason: "invalid_body" });
  }

  const paymentId = String(body.paymentId || "").trim();
  if (!PAYMENT_ID_RE.test(paymentId)) {
    return send(res, 400, { ok: false, reason: "invalid_payment_id" });
  }

  const secret = process.env.PORTONE_API_SECRET;
  if (!secret) {
    return send(res, 400, {
      ok: false,
      reason: "missing_secret",
      message: "결제창은 호출되었지만 서버 검증에 필요한 Vercel 환경변수 PORTONE_API_SECRET 이 아직 설정되지 않았습니다."
    });
  }

  let payment;
  try {
    const lookup = await fetch(`${PORTONE_API}/payments/${encodeURIComponent(paymentId)}`, {
      method: "GET",
      headers: { Authorization: `PortOne ${secret}` }
    });
    const data = await lookup.json().catch(() => null);
    if (!lookup.ok) {
      return send(res, 502, {
        ok: false,
        reason: "portone_lookup_failed",
        portone_status: lookup.status,
        message: (data && (data.message || data.type)) || "포트원 결제 조회에 실패했습니다."
      });
    }
    payment = data || {};
  } catch (err) {
    return send(res, 502, { ok: false, reason: "portone_unreachable", message: err.message });
  }

  const status = String(payment.status || "");
  const amount = Number(payment.amount && payment.amount.total);
  const currency = String(payment.currency || "");

  if (status !== "PAID") {
    return send(res, 409, {
      ok: false,
      reason: "not_paid",
      status,
      amount: Number.isFinite(amount) ? amount : null,
      currency
    });
  }

  if (amount !== EXPECTED_AMOUNT || currency !== EXPECTED_CURRENCY) {
    return send(res, 409, {
      ok: false,
      reason: "amount_mismatch",
      expected: { amount: EXPECTED_AMOUNT, currency: EXPECTED_CURRENCY },
      actual: { amount: Number.isFinite(amount) ? amount : null, currency }
    });
  }

  try {
    const claim = await claimPaymentOnce(paymentId);
    if (!claim.first) {
      return send(res, 200, {
        ok: true,
        already_counted: true,
        paymentId,
        status,
        amount,
        currency,
        paid_at: payment.paidAt || payment.statusChangedAt || null
      });
    }

    const metrics = await incrMetrics({
      saju_purchases: 1,
      saju_revenue_krw: EXPECTED_AMOUNT
    });

    return send(res, 200, {
      ok: true,
      already_counted: false,
      paymentId,
      status,
      amount,
      currency,
      paid_at: payment.paidAt || payment.statusChangedAt || null,
      channel: (payment.channel && payment.channel.key) || null,
      pay_method: (payment.method && payment.method.type) || null,
      ...metrics
    });
  } catch (err) {
    return send(res, 500, { ok: false, reason: "metrics_failed", message: err.message });
  }
}
