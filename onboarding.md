# IMS Team Onboarding

This guide gets a teammate from a fresh checkout to the React app backed by the
seeded, in-memory H2 database. It also explains how to update an existing clone,
how to work from `developer`, and where to look when setup fails.

The H2 path is the recommended first run: it needs Java, Node.js/npm, and network
access to download project dependencies. It does **not** need MySQL, MariaDB, a
database dump, or a local database account.

## 1. What is in the repository

| Component | Location | Local address | Purpose |
|---|---|---|---|
| Spring Boot API | `backend/` | `http://localhost:8082` | API, authentication, business rules, and H2 seed data |
| React application | `frontend1/ims/` | `http://localhost:3000` | Main browser interface |
| H2 configuration | `backend/src/main/resources/application-dev.properties` | In-memory | Database used by the seeded demo |

The normal application API uses port `8082`. The React API client defaults to
`http://localhost:8082`. Keep these ports paired. The React dev server should use
port `3000`; the backend CORS configuration permits `localhost:3000` by default.

The backend's base configuration names `mysql` as the active profile. For the
seeded, database-server-free setup, always explicitly select the `dev` profile
as shown below. That profile configures `jdbc:h2:mem:testdb` and Hibernate
`create-drop`. Seed data is created in memory when the backend starts and is
discarded when it stops.

## 2. Requirements

- Git, with read access to this repository and the `developer` branch.
- A JDK. The Maven project targets Java 17 (`java.version=17`); install JDK 17 or
  a compatible newer JDK and make `java` available on `PATH`. Confirm with
  `java -version`.
- Node.js and npm. `frontend1/ims/package-lock.json` is committed; install the
  Node version used by your team and use `npm ci` for a lockfile-based install.
  This repository currently does not pin a Node version in `.nvmrc` or
  `package.json`. Node 24.21.0 was present on the machine used for the latest
  seeded startup; that is local evidence, not a declared cross-platform version
  policy.
- Internet access on first startup so Maven and npm can download dependencies.

The repository includes Maven Wrapper scripts (`backend/mvnw` and
`backend/mvnw.cmd`), so a separate Maven installation is not required. On Linux
and macOS, `backend/start.sh` is also available as a Bash helper that locates
Java and calls the wrapper. Windows users should use `mvnw.cmd` from PowerShell.

## 3. Get the code

### New checkout

Use the clone method configured for your GitHub account. SSH:

```bash
git clone git@github.com:ahurirachristian/internshipManagementSystem.git
cd internshipManagementSystem
```

Or HTTPS:

```bash
git clone https://github.com/ahurirachristian/internshipManagementSystem.git
cd internshipManagementSystem
```

For a fresh clone, switch to the integration branch used for team work:

```bash
git fetch origin
git switch --track -c developer origin/developer
```

If GitHub says access is denied, first confirm that your account has repository
access and that your SSH key or HTTPS authentication is configured. Do not put a
GitHub token in the clone URL or commit credentials.

### Existing checkout

First inspect local work so a branch switch does not overwrite it:

```bash
git status --short --branch
git branch --show-current
```

Commit or safely save any changes you need to keep before switching branches.
Then fetch the current remote branch information:

```bash
git fetch origin
```

If you already have a local `developer` branch:

```bash
git switch developer
git pull --ff-only origin developer
```

If you do not have a local `developer` branch yet:

```bash
git switch --track -c developer origin/developer
```

After a teammate's PR has merged into `developer`, repeat `git fetch origin`
and update the local branch with `git pull --ff-only origin developer`. Do not
assume `main`, `fred`, or another feature branch has the same changes as
`developer`.

## 4. Install frontend dependencies

From the repository root, in a terminal:

```bash
cd frontend1/ims
npm ci
```

Use `npm ci` for a clean install from the committed lockfile. It can take a few
minutes on the first run. Do not run `npm install` just to start the app; that
can rewrite the lockfile when dependency metadata changes.

## 5. Start with seeded H2 data

Run each part in a separate terminal and leave both terminals open.

### Linux or macOS: backend terminal

From the repository root:

```bash
cd backend
./start.sh spring-boot:run \
  -Dspring-boot.run.profiles=dev \
  -Dspring-boot.run.arguments=--server.port=8082
```

You can also use the Maven Wrapper directly when Java is already configured:

```bash
cd backend
./mvnw spring-boot:run \
  -Dspring-boot.run.profiles=dev \
  -Dspring-boot.run.arguments=--server.port=8082
```

### Windows: backend terminal (PowerShell)

From the repository root:

```powershell
Set-Location backend
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev" "-Dspring-boot.run.arguments=--server.port=8082"
```

If Java is installed but Maven reports that `JAVA_HOME` is missing or invalid,
set it to the JDK installation directory (the directory containing `bin`), then
open a new PowerShell window. For example, replace the example path with the
actual JDK path on that computer:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-17'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
java -version
```

Wait for startup logs showing the `dev` profile, the H2 URL
`jdbc:h2:mem:testdb`, and Tomcat started on port `8082`. If startup says the
port is already in use, do not launch another backend on that port. Find and
stop the confirmed old IMS process or choose an unused port and update the
frontend API root as described under [Port conflicts](#port-conflicts).

### Start the frontend (Linux, macOS, or Windows)

Open a second terminal from the repository root:

```bash
cd frontend1/ims
npm start
```

On Windows PowerShell:

```powershell
Set-Location frontend1/ims
npm start
```

Open <http://localhost:3000/login>. If React asks whether it may use another
port, choose **No** and resolve the service already using port 3000. The backend
allows the default frontend origin `http://localhost:3000` (and the configured
`http://localhost:13000`); an arbitrary alternate frontend port may fail CORS.

### Local environment-file check

The API root defaults to `http://localhost:8082` in the frontend source. A local
frontend `.env` file can override it with `REACT_APP_API_ROOT`. If the login page
loads but API requests fail, check whether `frontend1/ims/.env` or another local
environment file points to a different backend port. Set the value to
`http://localhost:8082` and restart `npm start`. Local environment files may
contain machine-specific settings; do not commit secrets or another person's
database configuration.

For an alternate backend port, set the same port in both terminals. Example on
Linux/macOS:

```bash
# Backend: replace 8082 in the backend command with 18083.
# Frontend:
REACT_APP_API_ROOT=http://localhost:18083 npm start
```

PowerShell frontend equivalent:

```powershell
$env:REACT_APP_API_ROOT = 'http://localhost:18083'
npm start
```

The backend CORS allowed origins may also need updating if the frontend runs on
a port other than `3000` or `13000`.

## 6. Demo accounts and what to expect

These are demo credentials from the current seed setup. They are not production
accounts. On a fresh H2 startup:

| Role | Username | Initial password | Expected behavior |
|---|---|---|---|
| Super admin | `admin` | `admin123` | Can review and publish demo opportunities |
| Student | `2400101003` | `Student@123` | Must change password on first login |
| Student | `STU-2026-001` | `Student@123` | Must change password on first login |
| Student | `STU-2026-002` | `Student@123` | Must change password on first login |
| University supervisor | `university` | `university123` | Nkumba demo account |
| University supervisor | `kyu` | `kyu123` | Kyambogo demo account |
| Company | `airtel` | `company123` | Airtel demo account |

Seed credentials apply to a fresh seed database. Some seeders only insert a
username when it does not exist; if a password was changed in a persistent
database, restarting will not necessarily restore the original password.

An empty student opportunity feed immediately after startup can be expected:
the seeded Airtel adverts require super-admin review and verification, and
student visibility depends on publishing/distribution to the student's
university. Sign in as `admin`, complete the review/verification and publish
flow, then check the student account. The student must first complete the
required password change. An empty feed by itself does not prove that the API
or seed process failed.

## 7. Confirm both services are available

In a browser, open:

- <http://localhost:8082/> — backend root response.
- <http://localhost:8082/api/roles> — API roles response.
- <http://localhost:3000/login> — React login screen.

The `/api/roles` endpoint returned HTTP 200 and the React login route returned
HTTP 200 in the verified local H2 run. If the backend endpoints work but the
browser reports an API/network error, compare the backend port with
`REACT_APP_API_ROOT`, restart the React server after changing environment
settings, and check the browser developer console for the request URL and CORS
message.

## 8. Work from `developer` and open a PR

Create a feature branch from the updated integration branch:

```bash
git switch developer
git pull --ff-only origin developer
git switch -c feature/short-description
```

Make and review changes, then commit and push the feature branch:

```bash
git status --short
git add <files-you-intend-to-include>
git commit -m "Describe the change"
git push -u origin feature/short-description
```

Open a pull request with the feature branch as the source and `developer` as
the target. Include the behavior changed, setup or migration implications, and
the checks you actually ran. Do not force-push shared branches. Before starting
another task, fetch and update `developer` so the next feature branch starts
from the current integration state.

## 9. Common setup problems

### Backend reports `JAVA_HOME` is not defined correctly

Check `java -version` and confirm `JAVA_HOME` points to the JDK root, not the
`bin` directory and not a JRE. Linux/macOS users can run `./start.sh`, which
finds Java on `PATH` when `JAVA_HOME` is unset. Windows users should correct
`JAVA_HOME` and run `mvnw.cmd` again.

### Port conflicts

Another process already owns port `8082`. Check the process before stopping it;
it may be the backend that is already serving the app. Reuse it if appropriate,
stop that confirmed IMS process cleanly, or select another backend port and
configure `REACT_APP_API_ROOT` to match. The detailed Linux port inspection
commands and the known `18082` incident are in the [local runbook](docs/LOCAL-APP-RUNBOOK.md).

### Login page loads but it cannot reach the API

Confirm the backend is running on `8082`, then check the frontend's resolved
`REACT_APP_API_ROOT`. Restart React after changing the variable. A frontend on
an unapproved origin can also be blocked by CORS.

### Maven or npm cannot download dependencies

Check network access, VPN/proxy settings, and whether the Maven Central/npm
registries are reachable. The first run downloads Maven and npm dependencies;
later runs can use their local caches.

### Student cannot open the opportunity feed

On a fresh seed, first complete the student's forced password change. Then use
the admin account to review/verify and publish a demo opportunity. The seeded
opportunity is not automatically visible to students before distribution.

## 10. Stop, reset, and data safety

- Stop each development server with `Ctrl+C` in its own terminal.
- Restarting the H2 backend discards all H2 changes and recreates the seeded
  starting data. H2 is intended for local development/demo, not shared or
  durable data.
- The H2 path does not use a teammate's MySQL/MariaDB service or database dump.
- Do not commit `backend/.env`, passwords, tokens, uploaded files, or personal
  database dumps. `backend/.env.example` is a template for a separate MySQL
  setup; it is not needed to run the H2 profile.
- MySQL/MariaDB startup and migration instructions are deliberately kept in the
  [local app runbook](docs/LOCAL-APP-RUNBOOK.md). This onboarding path does not
  require SQL.

## 11. Verification scope and honesty about platform coverage

The current Linux checkout was started with the explicit `dev` profile. The
backend reported `jdbc:h2:mem:testdb` and Tomcat port `8082`; the React app
compiled and served on port `3000`; the API roles route and login page returned
HTTP 200; and the seeded admin login was verified. The project targets Java 17,
while the verified machine ran Java 25. The frontend API default and the
backend's default CORS origins were checked in source.

The repository contains the Windows Maven wrapper `mvnw.cmd`, and this guide
uses its PowerShell invocation. A Windows machine was not available for an
end-to-end execution during this verification, so Windows commands are
documented from the committed wrapper/configuration but must be confirmed by a
teammate on Windows. Likewise, this repository does not currently declare a
single Node version policy; agree and record one (for example, in `.nvmrc` and
`package.json` engines) if the team needs reproducible Node versions across
machines.

For the incident analysis, exact startup logs, MySQL alternative, and more
port-specific diagnostics, see [docs/LOCAL-APP-RUNBOOK.md](docs/LOCAL-APP-RUNBOOK.md).
For deeper application architecture and opportunity workflow planning, see
[`CODEBASE_ANALYSIS.md`](CODEBASE_ANALYSIS.md) and
[`docs/OPPORTUNITY-END-TO-END-BLUEPRINT.md`](docs/OPPORTUNITY-END-TO-END-BLUEPRINT.md).
