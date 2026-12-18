const DEFAULT_METRICS = {
  saju_visits: 0,
  saju_readings: 0,
  saju_shares: 0,
  saju_upsell: 0,
  saju_purchases: 0,
  saju_revenue_krw: 0,
  saju_revenue_jpy: 0,
  feedback: []
};

const memStore = globalThis.__sajuMemStore || { ...DEFAULT_METRICS, feedback: [] };
globalThis.__sajuMemStore = memStore;

function getRedisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

async function redisCmd(cfg, ...args) {
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(args)
  });
  if (!res.ok) throw new Error(`Redis error ${res.status}`);
  const data = await res.json();
  return data.result;
}

async function redisPipeline(cfg, commands) {
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(commands)
  });
  if (!res.ok) throw new Error(`Redis error ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error("Redis pipeline error");
  for (const item of data) {
    if (item && item.error) throw new Error(`Redis error: ${item.error}`);
  }
  return data.map((item) => (item ? item.result : null));
}

export async function incrMetrics(entries) {
  const cfg = getRedisConfig();
  if (!cfg) {
    Object.entries(entries).forEach(([key, by]) => {
      memStore[key] = (Number(memStore[key]) || 0) + by;
    });
    return { storage: "memory", values: entries };
  }
  const keys = Object.keys(entries);
  const results = await redisPipeline(
    cfg,
    keys.map((key) => ["HINCRBY", "saju:metrics", key, entries[key]])
  );
  const values = {};
  keys.forEach((key, i) => { values[key] = Number(results[i]); });
  return { storage: "redis", values };
}

export async function incrMetric(key, by = 1) {
  const result = await incrMetrics({ [key]: by });
  return { storage: result.storage, value: result.values[key] };
}

export async function getMetrics() {
  const cfg = getRedisConfig();
  if (!cfg) {
    return { storage: "memory", ...memStore };
  }
  const raw = await redisCmd(cfg, "HGETALL", "saju:metrics");
  const fbRaw = await redisCmd(cfg, "LRANGE", "saju:feedback", 0, 19);
  const out = { ...DEFAULT_METRICS, feedback: [] };
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i += 2) {
      out[raw[i]] = Number(raw[i + 1]) || 0;
    }
  }
  if (Array.isArray(fbRaw)) {
    out.feedback = fbRaw.map((item) => {
      try { return JSON.parse(item); } catch { return { time: "", text: String(item) }; }
    });
  }
  return { storage: "redis", ...out };
}

export async function addFeedback(entry) {
  const cfg = getRedisConfig();
  if (!cfg) {
    memStore.feedback.unshift(entry);
    memStore.feedback = memStore.feedback.slice(0, 20);
    return { storage: "memory", feedback: memStore.feedback };
  }
  await redisCmd(cfg, "LPUSH", "saju:feedback", JSON.stringify(entry));
  await redisCmd(cfg, "LTRIM", "saju:feedback", 0, 19);
  const metrics = await getMetrics();
  return { storage: "redis", feedback: metrics.feedback };
}

// 결제 1건을 한 번만 집계하기 위한 표식. 처음 기록하는 결제면 first: true 를 돌려준다.
export async function claimPaymentOnce(paymentId) {
  const key = `saju:paid:${paymentId}`;
  const cfg = getRedisConfig();
  if (!cfg) {
    const seen = globalThis.__sajuPaidIds || new Set();
    globalThis.__sajuPaidIds = seen;
    if (seen.has(key)) return { storage: "memory", first: false };
    seen.add(key);
    return { storage: "memory", first: true };
  }
  const result = await redisCmd(cfg, "SET", key, "1", "NX", "EX", 60 * 60 * 24 * 365);
  return { storage: "redis", first: result === "OK" };
}

export async function resetMetrics() {
  const cfg = getRedisConfig();
  if (!cfg) {
    Object.assign(memStore, {
      saju_visits: 0,
      saju_readings: 0,
      saju_shares: 0,
      saju_upsell: 0,
      saju_purchases: 0,
      saju_revenue_krw: 0,
      saju_revenue_jpy: 0
    });
    return { storage: "memory" };
  }
  await redisCmd(cfg, "DEL", "saju:metrics");
  return { storage: "redis" };
}
