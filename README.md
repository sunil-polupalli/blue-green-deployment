<div align="center">

# 🚀 Blue-Green Deployment System Architecture

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Docker Compose](https://img.shields.io/badge/Docker_Compose-Ready-2496ED?logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![Nginx](https://img.shields.io/badge/Nginx-Reverse_Proxy-009639?logo=nginx&logoColor=white)](https://nginx.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Bash](https://img.shields.io/badge/Bash-Scripting-4EAA25?logo=gnu-bash&logoColor=white)](https://www.gnu.org/software/bash/)

An enterprise-grade, fully automated **Blue-Green Deployment** system demonstrating zero-downtime database migrations, traffic switching, and robust rollback capabilities.

[Features](#features) • [Architecture](#architecture) • [Getting Started](#getting-started) • [Deployment Strategy](#deployment-strategy) • [Documentation](#documentation)

</div>

## 📖 Overview

This repository provides a comprehensive template and reference implementation for an automated blue-green deployment system. It orchestrates a web application using Docker, Nginx, and shell scripts, ensuring **zero-downtime** during application updates and database migrations.

By leveraging the **Expand-Contract Pattern** for database schema evolution and Nginx for seamless traffic routing, this system guarantees high availability, rapid deployment, and instantaneous rollback capabilities.

## ✨ Features

- **Zero-Downtime Deployments**: Seamless traffic switching using Nginx upstream reloading.
- **Expand-Contract DB Migrations**: Safe, non-breaking schema changes using PostgreSQL.
- **Automated Deployments**: Bash scripts to orchestrate the entire deployment lifecycle.
- **Automated Rollbacks**: Instantaneous traffic reversion to the stable environment in case of failure.
- **Health Probes & Graceful Shutdowns**: Ensured container readiness and safe termination handling.
- **Feature Flags**: Environment variable-based feature toggles for dynamic capability management.
- **Dockerized Environments**: Consistent development and production parity using Docker Compose.

---

## 🏗 Architecture

The system utilizes an **Nginx Reverse Proxy** to route incoming traffic to either the active `Blue` (v1.0) or `Green` (v2.0) environment. Both environments share a single PostgreSQL database instance.

```mermaid
graph TD
    Client([Client Request]) --> Nginx[Nginx Load Balancer \n port 8080]
    
    subgraph Environments
        Nginx -.->|Active Route| Blue(Blue App: v1.0 <br> Port 8080)
        Nginx -.->|Inactive/Deploying| Green(Green App: v2.0 <br> Port 8080)
    end
    
    Blue --> DB[(PostgreSQL Database)]
    Green --> DB
    
    classDef proxy fill:#f9f9f9,stroke:#333,stroke-width:2px;
    classDef active fill:#e1f5fe,stroke:#03a9f4,stroke-width:2px;
    classDef inactive fill:#e8f5e9,stroke:#4caf50,stroke-width:2px,stroke-dasharray: 5 5;
    classDef db fill:#fff3e0,stroke:#ff9800,stroke-width:2px;
    
    class Nginx proxy;
    class Blue active;
    class Green inactive;
    class DB db;
```

### The Expand-Contract Database Pattern
To achieve zero-downtime during database schema updates, we use the Expand-Contract pattern:

1. **Expand**: Add new schema structures (e.g., nullable columns) alongside existing ones. Both v1.0 and v2.0 can write/read without breaking.
2. **Deploy & Test**: Spin up v2.0 (Green) and run automated smoke tests.
3. **Traffic Switch**: Reconfigure Nginx to route all new requests to v2.0.
4. **Backfill**: Migrate historical data to the newly added schema structures.
5. **Contract**: Remove legacy structures or enforce strict constraints (e.g., `NOT NULL`), locking in the new schema.

---

## 📂 Project Structure

```text
.
├── app/
│   ├── v1.0/                 # Blue application source code (v1.0.0)
│   └── v2.0/                 # Green application source code (v2.0.0)
├── config/
│   └── nginx.conf            # Nginx reverse proxy configuration
├── scripts/
│   ├── migrations/           # SQL migration scripts (01_expand, 02_backfill, 03_contract)
│   ├── deploy-green.sh       # Automated blue-to-green deployment script
│   ├── rollback.sh           # Instant rollback script
│   └── smoke-test.sh         # API health and verification script
├── .env.example              # Environment variables template
├── docker-compose.yml        # Infrastructure orchestration
└── README.md                 # Project documentation
```

---

## 🚀 Getting Started

### Prerequisites

Ensure you have the following installed on your machine:
- [Docker](https://docs.docker.com/get-docker/) & [Docker Compose](https://docs.docker.com/compose/install/)
- `bash` (Unix shell)
- `curl` (for API testing)

### Initial Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/sunil-polupalli/blue-green-deployment.git
   cd blue-green-deployment
   ```

2. **Configure Environment Variables:**
   ```bash
   cp .env.example .env
   ```
   *(Modify `.env` if you need to override default credentials.)*

3. **Spin up the Blue Environment:**
   Initialize the system. By default, only the database, Nginx, and the Blue container will start.
   ```bash
   docker-compose up -d --build
   ```

4. **Verify the Active Environment:**
   ```bash
   curl http://localhost:8080/api/version
   ```
   **Expected Output:**
   ```json
   {"version":"1.0.0","environment":"blue"}
   ```

---

## 🔄 Deployment Workflow

### 1. Deploying the Green Environment
Run the automated deployment script to trigger a zero-downtime update from Blue (v1.0) to Green (v2.0):

```bash
./scripts/deploy-green.sh
```

**What happens under the hood?**
1. Applies the **Expand** database migration.
2. Starts the **Green** container.
3. Waits for the Green container to pass **Health Probes**.
4. Executes automated **Smoke Tests** against Green.
5. Seamlessly reloads **Nginx** to route traffic to Green.
6. Gracefully shuts down the **Blue** container.
7. Executes the **Backfill** and **Contract** migrations.

### 2. Instant Rollback
If a critical issue occurs after switching traffic to Green, you can instantly revert traffic back to the Blue environment:

```bash
./scripts/rollback.sh
```
*Note: A rollback requires the Blue container to still be operational or instantly restartable, and relies on the expand-contract pattern ensuring backward DB compatibility.*

### 3. Manual Smoke Testing
You can manually run the smoke test script against any active endpoint:

```bash
./scripts/smoke-test.sh http://localhost:8080
```

---

## ⚙️ Configuration & Environment

The application behavior is driven by the following environment variables (found in `.env.example`):

| Variable | Description | Default |
|----------|-------------|---------|
| `POSTGRES_USER` | Database username | `postgres` |
| `POSTGRES_PASSWORD` | Database password | `postgres` |
| `POSTGRES_DB` | Database name | `app_db` |
| `APP_VERSION_BLUE` | Version identifier for Blue | `1.0.0` |
| `APP_VERSION_GREEN`| Version identifier for Green | `2.0.0` |
| `FEATURE_PHONE_NUMBER_ENABLED`| Toggle for phone number feature in v2 | `true` |
| `FEATURE_PROFILE_PICTURE_ENABLED`| Toggle for profile picture feature in v2| `false` |

---

## 🛡️ Best Practices & Industrial Readiness

This project implements several industry-standard practices:

- **Graceful Shutdown**: The applications trap `SIGTERM` signals. They immediately fail their readiness probes (`/health/ready` returns 503) to notify Nginx, but wait ~5 seconds before terminating to finish processing in-flight requests.
- **Docker Profiles**: The `docker-compose.yml` uses profiles (`profiles: ["donotstart"]`) to prevent the Green environment from automatically starting during the initial `up` command, conserving resources.
- **Robust Bash Scripting**: Deployment scripts include `-e` (exit on error), `-u` (treat unset variables as an error), and `pipefail` for safe and predictable execution.

---


