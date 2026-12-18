# 오늘의 사주풀이 & 수익 대시보드

외부 웹 배포용 사주풀이 서비스와 실시간 클릭·수익 대시보드입니다.

- `/` : 오늘의 사주풀이 (청아 도사 캐릭터 + 오늘의 일진 + 심층 풀이 미리보기 + 공유/이미지 카드)
- `/dashboard` : 비공개 수익 대시보드 (방문수·조회수·공유수·심층 클릭·목표 달성률·피드백)
- `/api/track` : 외부 방문/조회/공유/심층 클릭 집계 API (익명 이벤트 이름만 기록)
- `/api/metrics` : 대시보드 집계 조회 및 테스트 수익/피드백 API
- `/api/payment-verify` : 포트원 V2 결제 단건 조회로 결제를 검증하고 수익을 집계하는 API

입력한 이름·생년월일·태어난 시간은 브라우저 안에서만 계산되며 서버에 저장되지 않습니다.

## 심층 풀이 결제 연결 (포트원 V2 · 토스페이먼츠)

심층 리포트는 ① 타고난 기질만 무료 공개되고 ②~⑤는 잠겨 있습니다.
결제는 포트원(PortOne) V2 브라우저 SDK로 토스페이먼츠 채널을 호출합니다.

- Store ID: `store-36cd8904-4eac-4412-a4c9-64d59094fb68`
- Channel Key(토스페이먼츠): `channel-key-93ae8bf2-aa41-44d1-912c-56b81954b41f`
- 결제 금액: 1,000원 (KRW) — 토스페이먼츠 국내 채널은 KRW만 지원하므로 일본어 모드도 ₩1,000으로 결제합니다.

서버 검증에는 Vercel 환경변수 `PORTONE_API_SECRET`(포트원 V2 API Secret, `Authorization: PortOne …`)이 필요합니다.
값이 없으면 `/api/payment-verify`는 `{ ok:false, reason:"missing_secret" }`을 돌려주고 리포트는 열리지 않습니다.
결제가 검증되면 `saju_purchases`와 `saju_revenue_krw`가 오르고, 같은 `paymentId`는 한 번만 집계됩니다.

주의: 포트원 V2 결제창은 **신모듈 채널**에서만 열립니다. 콘솔에서 채널을 추가할 때 결제대행사를
`토스페이먼츠`(결제모듈: 토스페이먼츠 신모듈)로 골라야 하며, 구모듈 `토스페이(TOSSPAY)` 채널은
`TOSSPAY 에 대해 지원하지 않는 기능입니다` 오류로 결제창이 열리지 않습니다.

## 영구 저장(Upstash Redis) 연결
Vercel 배포 후 Vercel Marketplace에서 **Upstash Redis** (무료 티어)를 연결하면 `KV_REST_API_URL` / `KV_REST_API_TOKEN` 환경변수가 자동 설정되어 모든 외부 방문자 클릭이 영구 집계됩니다.
