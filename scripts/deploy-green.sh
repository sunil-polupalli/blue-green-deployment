#!/bin/bash
set -e

echo "Starting deployment of Green environment..."

# 1. Run expand migration
echo "Applying 01_expand.sql..."
docker exec -i db psql -U user -d appdb < scripts/migrations/01_expand.sql

# 2. Start Green
echo "Starting Green container..."
docker-compose up -d --build green

# 3. Wait for Green to be healthy/ready
echo "Waiting for Green to become healthy..."
sleep 5
for i in {1..30}; do
  STATUS=$(docker inspect -f '{{.State.Health.Status}}' green || echo "starting")
  if [ "$STATUS" == "healthy" ]; then
    echo "Green is healthy."
    break
  fi
  sleep 2
done

echo "Waiting for Green to be ready..."
for i in {1..30}; do
  HTTP_CODE=$(docker exec green curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/health/ready || echo "000")
  if [ "$HTTP_CODE" == "200" ]; then
    echo "Green is ready."
    break
  fi
  sleep 2
done

# 4. Run smoke tests on Green
echo "Running smoke tests against Green..."
if ! cat scripts/smoke-test.sh | docker exec -i green bash -s "http://localhost:8080"; then
  echo "Smoke tests failed! Aborting deployment."
  exit 1
fi
echo "Smoke tests passed."

# 5. Switch traffic
echo "Switching traffic to Green..."
sed -i 's/server blue:8080;/server green:8080;/g' config/nginx.conf
docker exec nginx nginx -s reload

# 6. Shut down Blue
echo "Shutting down Blue container gracefully..."
docker stop -t 35 blue

# 7. Run backfill migration
echo "Applying 02_backfill.sql..."
docker exec -i db psql -U user -d appdb < scripts/migrations/02_backfill.sql

echo "Deployment to Green completed successfully!"
