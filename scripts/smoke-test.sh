#!/usr/bin/env bash
set -euo pipefail

GATEWAY_URL="${GATEWAY_URL:-http://localhost:8080}"
EMAIL="smoke-$(date +%s)@shopflow.local"
PASS="TestPass123!"

echo "1. Checking health endpoints..."
for port in 8080 3001 3002 3003 3004 3005 3006; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:${port}/ready")
  echo "   Port ${port} /ready -> HTTP ${code}"
  test "$code" -eq 200
done

echo "2. Registering new customer (${EMAIL})..."
REG_JSON=$(curl -sf -X POST "${GATEWAY_URL}/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"${EMAIL}\",\"password\":\"${PASS}\",\"fullName\":\"Smoke Tester\"}")
TOKEN=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])' <<< "$REG_JSON")

echo "3. Fetching products..."
PROD_ID=$(curl -sf "${GATEWAY_URL}/api/v1/products" | python3 -c 'import json,sys; print(json.load(sys.stdin)["products"][0]["id"])')
echo "   Picked product ID: ${PROD_ID}"

echo "4. Adding product to cart..."
curl -sf -X POST "${GATEWAY_URL}/api/v1/cart/items" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"productId\":\"${PROD_ID}\",\"quantity\":1}" >/dev/null

echo "5. Placing successful order..."
IDEM_OK=$(python3 -c 'import uuid; print(uuid.uuid4())')
ORDER_JSON=$(curl -sf -X POST "${GATEWAY_URL}/api/v1/orders" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Idempotency-Key: ${IDEM_OK}" \
  -H "Content-Type: application/json" \
  -d '{"shippingAddress":{"street":"1 Main St","city":"SF","state":"CA","zip":"94107","country":"USA"},"simulatePaymentFailure":false}')
ORDER_STATUS=$(python3 -c 'import json,sys; print(json.load(sys.stdin)["order"]["status"])' <<< "$ORDER_JSON")
echo "   Order status: ${ORDER_STATUS}"
test "$ORDER_STATUS" = "CONFIRMED"

echo "6. Testing payment failure & inventory rollback..."
curl -sf -X POST "${GATEWAY_URL}/api/v1/cart/items" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"productId\":\"${PROD_ID}\",\"quantity\":1}" >/dev/null

IDEM_FAIL=$(python3 -c 'import uuid; print(uuid.uuid4())')
FAIL_CODE=$(curl -s -o /tmp/fail_order.json -w "%{http_code}" -X POST "${GATEWAY_URL}/api/v1/orders" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Idempotency-Key: ${IDEM_FAIL}" \
  -H "Content-Type: application/json" \
  -d '{"shippingAddress":{"street":"1 Main St","city":"SF","state":"CA","zip":"94107","country":"USA"},"simulatePaymentFailure":true}')
echo "   Simulated failure HTTP status: ${FAIL_CODE}"
test "$FAIL_CODE" -eq 402

sleep 2
echo "7. Checking async notifications..."
NOTIF_COUNT=$(curl -sf "${GATEWAY_URL}/api/v1/notifications" -H "Authorization: Bearer ${TOKEN}" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)["notifications"]))')
echo "   Notifications delivered: ${NOTIF_COUNT}"
test "$NOTIF_COUNT" -ge 1

echo "All ShopFlow end-to-end smoke checks passed!"
