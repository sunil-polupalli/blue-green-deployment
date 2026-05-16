#!/bin/bash
set -e

echo "Starting rollback to Blue environment..."

# 1. Ensure Blue is running
echo "Ensuring Blue container is running..."
docker-compose start blue || docker-compose up -d blue

# 2. Switch traffic back to Blue
echo "Switching traffic to Blue..."
sed -i 's/server green:8080;/server blue:8080;/g' config/nginx.conf
docker exec nginx nginx -s reload

# 3. Optional: Stop Green
echo "Stopping Green container..."
docker stop green || true

echo "Rollback to Blue completed successfully!"
