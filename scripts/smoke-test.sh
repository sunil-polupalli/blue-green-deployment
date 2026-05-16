#!/bin/bash
set -e

BASE_URL=$1

if [ -z "$BASE_URL" ]; then
  echo "Usage: $0 <base_url>"
  exit 1
fi

echo "Running smoke tests against $BASE_URL..."

# 1. Create a user
echo "Creating user..."
CREATE_RESP=$(curl -s -X POST "$BASE_URL/api/users" -H "Content-Type: application/json" -d '{"username": "smoke_user", "email": "smoke@example.com"}')
USER_ID=$(echo "$CREATE_RESP" | grep -o '"id":[0-9]*' | cut -d: -f2)

if [ -z "$USER_ID" ]; then
  echo "Failed to create user. Response: $CREATE_RESP"
  exit 1
fi
echo "User created with ID: $USER_ID"

# 2. Get the user
echo "Fetching user..."
GET_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/users/$USER_ID")
if [ "$GET_STATUS" != "200" ]; then
  echo "Failed to fetch user. Status code: $GET_STATUS"
  exit 1
fi

# 3. Update the user
echo "Updating user..."
UPDATE_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X PUT "$BASE_URL/api/users/$USER_ID" -H "Content-Type: application/json" -d '{"username": "smoke_user_updated"}')
if [ "$UPDATE_STATUS" != "200" ]; then
  echo "Failed to update user. Status code: $UPDATE_STATUS"
  exit 1
fi

# 4. Delete the user
echo "Deleting user..."
DELETE_STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE "$BASE_URL/api/users/$USER_ID")
if [ "$DELETE_STATUS" != "204" ]; then
  echo "Failed to delete user. Status code: $DELETE_STATUS"
  exit 1
fi

echo "Smoke tests passed successfully!"
exit 0
