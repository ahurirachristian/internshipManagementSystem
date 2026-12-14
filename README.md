# Internship Management System

A Spring Boot application for managing internships, reorganized into `backend/` and `frontend/` folders.

> **Onboarding a new developer?** Start with [`onboarding.md`](onboarding.md) for the cross-platform Git, Java, Node, and seeded H2 setup. See [`CODEBASE_ANALYSIS.md`](CODEBASE_ANALYSIS.md) for deeper architecture analysis. The setup and database examples later in this README are historical; use the onboarding guide and runbook for current commands, account details, and database behavior. The backend runs on port **8082**, and the primary UI is the React SPA in [`frontend1/ims/`](frontend1/ims).
>
> **Running locally?** Use the verified [local app runbook](docs/LOCAL-APP-RUNBOOK.md) for seeded H2 or MariaDB startup, port checks, and the frontend/API port pairing.

---

## Repository Structure

```
internshipManagementSystem/
├── backend/           ─ Spring Boot backend (REST API + Thymeleaf web UI)
├── frontend1/ims/     ─ React frontend (Create React App, react-router-dom)
├── README.md
└── .history/          ─ Git history backups
```

---

## Backend (`backend/`)

The `backend/` folder contains the complete reference implementation from the original `demo/` project.

### Stack
- **Spring Boot 3.x** (Spring Web, Spring Security, Spring Data JPA, Thymeleaf)
- **Java 17**
- **MySQL 8** (primary database) or **H2** (in-memory, for local development)
- **Maven** (with wrapper)
- **React 19** frontend (`frontend1/ims`, Create React App)

### Features
- Spring MVC web application
- Spring Security 6 with role-based access control
- Thymeleaf templates (login, dashboard, admin, student, supervisor)
- Role-based access control (STUDENT, SUPERVISOR, ADMIN, COMPANY)
- REST API (`/api/me`)
- Access control tests

### Demo Users

Demo accounts are created automatically when the backend runs (idempotent).

| Username | Password | Role |
|----------|----------|------|
| `student` | `student123` | STUDENT |
| `supervisor` | `supervisor123` | SUPERVISOR |
| `university` | `university123` | SUPERVISOR (University portal) |
| `airtel` | `company123` | COMPANY |
| `admin` | `admin123` | ADMIN |

| Role       | Home URL                | Access                                  |
|------------|-------------------------|-----------------------------------------|
| STUDENT    | `/student/dashboard`    | Personal dashboard, day-diary           |
| SUPERVISOR | `/university/dashboard` | University portal, student registration |
| COMPANY    | `/company/dashboard`    | Company profile + intern management     |
| ADMIN      | `/admin/dashboard`      | Admin console                           |

### Admin Dashboard
The admin dashboard at `/admin/dashboard` provides full user management:
- **Add User** — create new users with username, role, and auto-generated password (`{username}123`)
- **Edit User** — update username and role inline
- **Delete User** — remove users with confirmation

### OAuth2 Social Login
Login with Google, LinkedIn, or X/Twitter is available on the login page. OAuth2 client credentials need to be configured in `application-dev.properties` or `application-mysql.properties` (see API Reference).

### Database Configuration
- **Default profile**: `mysql` (connects to `internshipmanagementsystem_db` on `localhost:3306`)
- **MySQL connection**: `localhost:3306`, user `root`, empty password (configurable via `backend/.env`)
- **Dev profile**: `dev` (uses H2 in-memory database)
- **Switch profiles**: update `spring.profiles.active` in `application.properties`
- **Schema management**: `spring.jpa.hibernate.ddl-auto=none` — the database schema is managed externally (tables are created in MySQL); JPA entities only map to the existing tables.

### Database Schema

The MySQL database `internshipmanagementsystem_db` contains the following tables, each mapped to a JPA entity under `backend/src/main/java/com/example/demo/`:

| Table | Entity | Description |
|-------|--------|-------------|
| `users` | `UserEntity` | Authentication accounts (linked to roles) |
| `roles` | `Role` | Reference table of system roles (e.g. `ROLE_STUDENT`) |
| `universities` | `University` | Universities offering internships |
| `schools` | `School` | Schools/faculties within universities |
| `departments` | `Department` | Departments within schools |
| `programmes` | `Programme` | Academic programmes (linked to school/department) |
| `countries` | `Country` | Reference list of countries |
| `company` | `Company` | Host companies (legacy/seed companies) |
| `internship_companies` | `InternshipCompany` | Internship host companies |
| `students` | `Student` | Student records |
| `student_profiles` | `StudentProfile` | Detailed student internship profiles |
| `university_supervisors` | `UniversitySupervisor` | University-based supervisors |
| `industrial_supervisors` | `IndustrialSupervisor` | Company-based supervisors |
| `placements` | `Placement` | Student placements |
| `vacancies` | `Vacancy` | Job/internship vacancies |
| `evaluations` | `Evaluation` | Placement evaluations |
| `day_diaries` | `DayDiary` | Student daily diary entries |
| `audit_logs` | `AuditLog` | Audit trail of actions |

### Data Seeders

On startup, idempotent `CommandLineRunner` seeders populate reference/lookup data only when the target table is empty (`if (repository.count() == 0)`). They are generated to mirror the current database contents:

- `DataSeeder` — users (from `users`)
- `UniversityDataSeeder` — universities (+ links the `university` user to the first university)
- `CompanyDataSeeder` — companies (+ links the `airtel` user to the first company)
- `CountryDataSeeder` — countries
- `SchoolDataSeeder` — schools
- `DepartmentDataSeeder` — departments
- `ProgrammeDataSeeder` — programmes
- `RoleDataSeeder` — roles
- `StudentProfileDataSeeder` — student profiles

Tables with no seed data (`students`, `university_supervisors`, `industrial_supervisors`, `internship_companies`) have no seeder.

### How to Run

**With MySQL (default):**

Ensure MySQL 8 is running on `localhost:3306`, then:

```bash
cd backend
.



The app connects to `internshipmanagementsystem_db` on `localhost:3306`.

**Dev profile (H2 in-memory database):**

```bash
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

Or package and run the JAR:

```bash
cd backend
./mvnw clean package
java -jar target/demo-0.0.1-SNAPSHOT.jar
```

Then open [http://localhost:8082](http://localhost:8082).

### Running Tests

```bash
cd backend
./mvnw test
```

---

## Frontend (`frontend1/ims/`)

A React 19 single-page application (Create React App + `react-router-dom`).

```bash
cd frontend1/ims
npm install
npm start
```

It runs on [http://localhost:3000](http://localhost:3000) and consumes the backend REST API served from `http://localhost:8082`.

---

## Prerequisites

- **Java 17+**
- **Maven 3.6+** (or use the included Maven wrapper `./mvnw`)
- **MySQL 8** running on `localhost:3306` (for the production database)

---

## Contributing

### Setup for New Contributors

1. Clone the repository
2. Ensure **Java 17+** and **Maven 3.6+** are installed
3. Ensure MySQL 8 is running on `localhost:3306` if using the `mysql` profile
4. Run the app:
   ```bash
   cd backend
   ./mvnw spring-boot:run
   ```
5. Open [http://localhost:8082](http://localhost:8082)

If you want to use the H2 in-memory database instead, run with the `dev` profile:
```bash
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

All team members must follow this branching workflow:

1. **Start from `developer`** — always pull the latest changes from the `developer` branch before starting work:
   ```bash
   git checkout developer
   git pull origin developer
   ```

2. **Create your own branch** — create a feature branch from `developer` with a descriptive name:
   ```bash
   git checkout -b feature/your-feature-name
   ```

3. **Push your branch** — push your branch to the remote repository:
   ```bash
   git push origin feature/your-feature-name
   ```

4. **Open a Pull Request** — open a PR from your feature branch to the `developer` branch. Include a clear description of the changes.

5. **Pull before pushing** — before pushing any new commits to your branch, always pull the latest from `developer` first to avoid conflicts:
   ```bash
   git checkout developer
   git pull origin developer
   git checkout feature/your-feature-name
   git rebase developer
   git push origin feature/your-feature-name --force
   ```

### Branch Strategy

| Branch | Purpose |
|--------|---------|
| `developer` | Integration branch — all PRs target this branch |
| `feature/*` | Individual feature branches — created from `developer` |
| `main` | Production-ready releases |
