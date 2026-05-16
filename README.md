# Blue-Green Deployment System

This repository demonstrates a complete, automated blue-green deployment system for a web application using Docker, Nginx, and bash scripts. It implements zero-downtime database migrations using the expand-contract pattern, manages traffic switching, and ensures high availability through health checks and graceful shutdowns.

## Project Structure

*   `app/v1.0/`: The source code for the Blue application (v1.0.0). It provides a basic CRUD API for user profiles.
*   `app/v2.0/`: The source code for the Green application (v2.0.0). It extends the API with new fields (`phone_number`, `profile_picture_url`) guarded by feature flags.
*   `scripts/`: Automation scripts (`deploy-green.sh`, `rollback.sh`, `smoke-test.sh`).
*   `scripts/migrations/`: SQL migration scripts (`01_expand.sql`, `02_backfill.sql`, `03_contract.sql`).
*   `config/nginx.conf`: Configuration file for the Nginx reverse proxy.
*   `docker-compose.yml`: Docker Compose configuration orchestrating the entire system.
*   `.env.example`: Example environment variables file.

## Architecture

The system uses Nginx as a load balancer/reverse proxy to route incoming traffic on port 8080 to either the active `blue` or `green` container based on its configuration. The PostgreSQL database is shared between the two versions. We guarantee zero-downtime database migrations by using the **Expand-Contract Pattern**:

1.  **Expand**: Adding non-breaking changes (nullable columns) using `01_expand.sql`. Both `v1.0` and `v2.0` can work with this schema.
2.  **Deploy & Test**: Starting `v2.0` (Green), checking its readiness, and running automated smoke tests.
3.  **Traffic Switch**: Swapping the Nginx upstream to Green and reloading it instantly.
4.  **Backfill**: Migrating existing data into the new columns using `02_backfill.sql`.
5.  **Contract**: Making the new schema strict using `03_contract.sql` once we are sure we won't rollback.

## Getting Started

### Prerequisites
*   Docker and Docker Compose installed.
*   Bash and curl.

### Setup
1.  Copy `.env.example` to `.env`:
    ```bash
    cp .env.example .env
    ```
2.  Start the entire system (this simulates the initial state with Blue active):
    ```bash
    docker-compose up -d --build
    ```
    *Note: Nginx listens on `http://localhost:8080`. All traffic is routed to the `blue` container initially.*

3.  Verify the active version:
    ```bash
    curl http://localhost:8080/api/version
    # Expected: {"version":"1.0.0","environment":"blue"}
    ```

## Deployment and Automation

### Deploying the Green Environment
To automate the zero-downtime deployment from Blue to Green:
```bash
./scripts/deploy-green.sh
```
This script will:
*   Apply the expand migration.
*   Ensure the Green container is running and healthy.
*   Run the smoke tests against the Green container.
*   Switch traffic to Green via Nginx.
*   Perform a graceful shutdown of Blue.
*   Run the backfill migration.

After deployment, verify the active version:
```bash
curl http://localhost:8080/api/version
# Expected: {"version":"2.0.0","environment":"green", ...}
```

### Rollback
If you need to instantly revert traffic back to Blue:
```bash
./scripts/rollback.sh
```

### Smoke Tests
To manually run the smoke test script against the active environment:
```bash
./scripts/smoke-test.sh http://localhost:8080
```

## Graceful Shutdown
The applications handle `SIGTERM` signals and immediately fail their readiness probes (`/health/ready` returns 503), but stay alive for 5 seconds to let in-flight connections finish. This prevents Nginx from routing new traffic to a container that is shutting down.
