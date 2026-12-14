# Local IMS runbook

This runbook describes the verified local startup paths for the React app and Spring Boot API: an in-memory H2 database populated by the application's seeders, or the configured MariaDB/MySQL database. It also records the startup failure from 14 December 2026 and how to recognize it.

## What failed, and why

The pasted startup log shows that Spring Boot connected to MariaDB and initialized Hibernate/JPA. It then failed while starting Tomcat with:

```text
Web server failed to start. Port 18082 was already in use.
```

At the time of investigation, port `18082` belonged to an already-running Java backend process (PID `10984`). Its root URL returned HTTP 200. Starting another backend on the same port therefore failed; the database was not the cause of this particular error. The fix is to use the running backend, stop it cleanly before starting a replacement, or select a free port.

There is also a frontend/backend port setting to keep aligned:

- Spring Boot defaults to port `8082` (`backend/src/main/resources/application.properties`).
- The React API client defaults to `http://localhost:8082` (`frontend1/ims/src/services/api.js`).
- Starting Spring Boot on `18082` does not change that React setting. For that port, start React with `REACT_APP_API_ROOT=http://localhost:18082`.
- The full source scan found two dashboard requests that bypassed `API_ROOT` and used a separate relative URL. They now use the same `API_ROOT` as all other API requests, and the unused/stale React development proxy setting was removed. Restart the React dev server after updating this code.

## Prerequisites verified on this machine

- Java is installed at `/usr/lib/jvm/java-25-openjdk-amd64`; the Maven project targets Java 17 and this checkout was run with Java 25.
- `backend/start.sh` now uses the historical local JDK if it exists, otherwise it finds Java from `PATH`. If `JAVA_HOME` is explicitly set, it must contain `bin/java`.
- Node dependencies are installed under `frontend1/ims` and `npm start` serves the React UI on port `3000` by default.
- H2 is included in the backend dependencies. The `dev` profile uses `jdbc:h2:mem:testdb` and `ddl-auto=create-drop`; it does not need MariaDB/MySQL.
- The current ignored `backend/.env` points to this machine's private MariaDB database on `127.0.0.1:3307`. It is not a production database credential file and must not be committed or pasted into chat.
- The MySQL profile uses `ddl-auto=validate`. It validates an already-created schema; it does not apply the SQL files in `backend/migration/` automatically.

## Before starting: check which services are already running

Run from any terminal:

```bash
ss -ltnp | grep -E ':(3000|8082|18082|3306|3307)( |$)' || true
```

Check an existing backend without starting another one:

```bash
curl -sS -o /dev/null -w 'HTTP %{http_code}\n' http://localhost:8082/
curl -sS -o /dev/null -w 'HTTP %{http_code}\n' http://localhost:18082/
```

An HTTP response means a server answered on that port. If the desired backend port is already occupied, inspect the PID shown by `ss` with `ps -fp <PID>`. Prefer pressing `Ctrl+C` in the terminal that started that app. Only stop a process after confirming it is the IMS backend you intend to stop; do not kill every Java process.

## Option A: start with seeded data and no database server

This is the quickest path for a fresh local demo. The `dev` profile uses an in-memory H2 database, even though the base properties name `mysql` as the normal profile. The explicit profile flag is required for this mode.

### Terminal 1: backend with H2

From the repository root:

```bash
cd /home/nuera/Forge/satesoft/internshipManagementSystem/backend
./start.sh spring-boot:run \
  -Dspring-boot.run.profiles=dev \
  -Dspring-boot.run.arguments=--server.port=8082
```

Wait for `Tomcat started on port 8082` and `Started DemoApplication`. The verified startup log reported:

```text
The following 1 profile is active: "dev"
Database JDBC URL [jdbc:h2:mem:testdb]
Tomcat started on port 8082
```

If port `8082` is occupied, either stop its confirmed owner or use a free port such as `18083`. When using a different port, the React API root must use that same port (see the alternative-port section below).

### Terminal 2: frontend

```bash
cd /home/nuera/Forge/satesoft/internshipManagementSystem/frontend1/ims
npm start
```

Open [http://localhost:3000/login](http://localhost:3000/login). On the default ports, React's API client at `localhost:8082` matches the backend.

If dependencies are missing in a fresh checkout, install from the committed lockfile once:

```bash
npm ci
```

### Seeded accounts and expected behavior

On a fresh H2 start, the application seeders create demo universities, companies, students, and user accounts. The current seeded credentials are:

| Role | Username | Initial password | First-login behavior |
|---|---|---|---|
| Super admin | `admin` | `admin123` | Dashboard access |
| Student | `2400101003` | `Student@123` | Must set a new password before dashboard access |
| Student | `STU-2026-001` | `Student@123` | Must set a new password before dashboard access |
| Student | `STU-2026-002` | `Student@123` | Must set a new password before dashboard access |
| Nkumba university supervisor | `university` | `university123` | Dashboard access |
| Kyambogo university supervisor | `kyu` | `kyu123` | Dashboard access |
| Airtel company | `airtel` | `company123` | Dashboard access |

The password table describes a **fresh seeded database**. Seeders add a user only when that username is absent; they do not reset a password already changed in a persistent database. Student accounts are intentionally gated to the `/change-password` page on first login. Choose a new password of at least eight characters.

Seeded Airtel adverts enter `PENDING_REVIEW` and `UNVERIFIED`. They are not automatically published to students. To exercise the workflow, sign in as `admin`, review and verify an advert, then publish it to the universities that should receive it. A student sees a centrally published opportunity only when an active share exists for that student's university and the student passes eligibility checks. The fresh H2 seed has no previously published opportunity shares, so an empty student feed before the moderation/distribution steps is expected.

H2 is in memory with `create-drop`: its data is recreated from the seeders each time the backend process starts and is discarded when that process stops. It is isolated from MariaDB and does not import records from it.

## Option B: use the configured MariaDB/MySQL database

Use this path when you need data to persist between backend restarts. On this workstation, `backend/.env` currently points to a private MariaDB instance on `127.0.0.1:3307`, with the database/schema `internshipmanagementsystem_db`. The application's startup log connected to this database and initialized Hibernate successfully before the port conflict. This is the local development database rebuilt after the OS change; do not mistake it for a recovered production database.

### 1. Confirm the configured database service

```bash
ss -ltnp | grep -E ':(3306|3307)( |$)' || true
```

The configured application URL uses port `3307`. A MariaDB service on `3306` is a separate instance and is not interchangeable. On this workstation, the application database directory is `/home/nuera/.local/share/ims-phase0-mariadb/data`. If the `3307` process is stopped, start that existing data directory in its own terminal as the normal owner (`nuera`), without `sudo`:

```bash
mariadbd --no-defaults \
  --user=nuera \
  --datadir=/home/nuera/.local/share/ims-phase0-mariadb/data \
  --socket=/home/nuera/.local/share/ims-phase0-mariadb/mysql.sock \
  --port=3307 \
  --bind-address=127.0.0.1 \
  --pid-file=/home/nuera/.local/share/ims-phase0-mariadb/mariadb.pid \
  --log-error=/home/nuera/.local/share/ims-phase0-mariadb/mariadb.log
```

Do not initialize, delete, or recreate this existing data directory to solve a port or login problem.

### 2. Start the backend with the MySQL profile

First make sure the selected backend port is free. If keeping the default React configuration, use `8082`:

```bash
cd /home/nuera/Forge/satesoft/internshipManagementSystem/backend
./start.sh spring-boot:run \
  -Dspring-boot.run.profiles=mysql \
  -Dspring-boot.run.arguments=--server.port=8082
```

The startup log must show the `mysql` profile, Hikari connecting to the configured database, and `Tomcat started on port 8082`. On this workstation, the actual JDBC URL and credentials come from the ignored `backend/.env`; do not put passwords directly in shell history. The MySQL profile has `ddl-auto=validate`, so a missing or incompatible schema will fail startup rather than be created silently.

If connecting to a different, authorized MySQL/MariaDB server, put its JDBC URL, username, and password in `backend/.env` (`MYSQL_URL`, `MYSQL_USER`, `MYSQL_PASSWORD`) and confirm that the database schema has the required migrations before starting. The application does not automatically run migration SQL. Use the migration order documented in [the opportunity handoff](OPPORTUNITY-IMPLEMENTATION-HANDOFF.md); do not execute every file in `backend/migration/` by wildcard. No external production database endpoint or credentials were available to verify during this scan.

### 3. Start the frontend

With backend port `8082`, use the same frontend command as Option A:

```bash
cd /home/nuera/Forge/satesoft/internshipManagementSystem/frontend1/ims
npm start
```

For a MySQL backend on `18082`, stop the existing React dev server with `Ctrl+C` and restart it with the matching API root:

```bash
REACT_APP_API_ROOT=http://localhost:18082 npm start
```

Do not run both backend profiles on the same port. H2 and MySQL are alternatives; choose one backend for the browser session.

## Alternative backend ports

The backend port and React API root must match. For example, to run H2 on `18083`:

```bash
# Backend terminal
cd /home/nuera/Forge/satesoft/internshipManagementSystem/backend
./start.sh spring-boot:run \
  -Dspring-boot.run.profiles=dev \
  -Dspring-boot.run.arguments=--server.port=18083

# Frontend terminal (after stopping any existing npm start process)
cd /home/nuera/Forge/satesoft/internshipManagementSystem/frontend1/ims
REACT_APP_API_ROOT=http://localhost:18083 npm start
```

`REACT_APP_API_ROOT` is read by the React app at its start/build time. The checked-in client fallback is `http://localhost:8082`, but a per-machine `frontend1/ims/.env` can override it. Before starting React, check that file and make its port match the backend. For the default H2 command above, it should contain:

```dotenv
REACT_APP_API_ROOT=http://localhost:8082
```

After changing the value, stop and restart `npm start`; the running React process keeps the old value. The API allows the default frontend origin `http://localhost:3000`; if the frontend itself uses another port, add that origin to the backend's `APP_ALLOWED_ORIGINS` setting.

## Verify startup and API connectivity

Check the backend root and public roles endpoint:

```bash
curl -sS -o /dev/null -w 'backend root: HTTP %{http_code}\n' http://localhost:8082/
curl -sS -o /dev/null -w 'backend API: HTTP %{http_code}\n' http://localhost:8082/api/roles
```

Both returned HTTP 200 in the verified H2 run. For the React UI, open `http://localhost:3000/login`; the expected response is the login screen, not a browser network error. If login returns a network/fetch error, compare the effective `REACT_APP_API_ROOT` (including any ignored local `.env` override) to the backend port and inspect browser dev tools for the request URL. An HTTP `401` or `403` from a reachable API is an authentication/authorization response, not a port or H2 connection failure; seeded students receive `PASSWORD_CHANGE_REQUIRED` until they complete the first-login password change.

To confirm which database was selected, inspect startup logs: H2 reports `jdbc:h2:mem:testdb`; MySQL reports the MySQL profile and an established Hikari connection. Do not use a successful frontend HTTP response alone as proof of API connectivity.

## Stop and restart

- Stop the frontend and backend with `Ctrl+C` in the terminals that started them.
- For a port-in-use error, inspect the listener and its command before stopping it:

  ```bash
  ss -ltnp | grep ':8082\|:18082'
  ps -fp <PID>
  ```

- Do not start a second backend on an occupied port. A working backend can be reused; otherwise stop the confirmed old IMS process or choose a free port and update `REACT_APP_API_ROOT` to match.
- Restarting H2 discards its in-memory records and reseeds demo data. Restarting the MySQL profile retains database records.

## Verified facts and limits

- The pasted failure was caused by port `18082` already being occupied; database connection and Hibernate initialization had completed first.
- The process already on `18082` and the frontend on `3000` were responding during this scan.
- H2 `dev` mode started successfully on port `8082` with no dependency on a MariaDB listener. The resulting seeded admin login worked; the seeded student login required its initial password change, as designed.
- The React client defaults to API port `8082`; starting the backend on `18082` without changing `REACT_APP_API_ROOT` leaves the browser pointed at the wrong port. The two previously relative dashboard requests now honor that same setting.
- The configured local MariaDB startup connected and initialized Hibernate successfully. The pasted second startup did not finish because of the occupied web port.
- The external production database host/schema/migration state was not available for inspection; the runbook does not claim that external connection is verified.
