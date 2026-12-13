# Opportunity system: intent, current implementation, and completion blueprint

**Reviewed:** 2026-12-12
**Checkout:** `fred`
**Purpose:** Reconcile the requested business flow with the code and database currently present, then give the next implementation sequence. This is a code review and plan, not a claim that the live MySQL database has been migrated.

## Executive assessment

The project has a substantial opportunity foundation: adverts, source provenance, a super-admin review queue, university offers and shares, student feed and applications, in-app notifications, audit/history records, advert attachments, student referrals, role-safe advert details, and an accepted-application-to-placement path all exist. The tests exercise many of those boundaries.

The current product flow still differs materially from the flow described in the latest brief. Legacy university offers still use accept/share; available slots do not constrain acceptance or close an advert; and legacy vacancy writes can bypass the opportunity moderation and audit flow. A CGPA eligibility threshold cannot be evaluated until the profile schema stores a trusted CGPA. Capacity, legacy write review, browser acceptance, and MySQL rollout remain open.

**Recommendation:** preserve the current core entities, but close the legacy write bypasses first, then align distribution with “publish to participating universities and students together; let a university suppress its own share.” Add the missing referral/application/document/capacity flows on top of the existing advert and relay model. Keep each university's suppression and each application decision as retained, auditable records.

## 1. The requested workflow, stated as testable rules

1. **Company advert:** a company account submits an advert and supporting evidence. The advert is private to the moderation team until a super admin records an approve/reject decision and reason.
2. **Externally sourced advert:** a super admin can enter an opportunity from an organisation that has no account. The record must identify the host and the source/evidence, and the moderation decision must remain attributable.
3. **Publication:** the super admin chooses the universities to receive the advert. On publish, those universities and their matching students are notified and the student feed is live. A university may later suppress the advert for its own students without erasing the record or affecting another university.
4. **University advert:** a university can publish a local opportunity to its own students. Academic supervisors can recommend an opportunity to their university for approval before it is shared.
5. **Student referral:** a student can refer an opportunity to their own university. It stays private to the student and university reviewers until approved; approval makes it eligible for that university's students, rejection remains recorded, and the student receives the result.
6. **Application:** a student applies in the system and supplies the fields and documents the advert requires. The student and authorized reviewer can follow status changes. A company sees only applications for its own adverts; university reviewers handle externally sourced adverts according to an explicit ownership rule.
7. **Capacity and closure:** an advert with a finite number of places stops accepting applications when those places are filled. The company can also report that it filled the places outside the system. Closure is retained, explains why/when/by whom, removes the advert from active feeds, blocks new applications, and leaves existing applications and placements intact.
8. **Placement handoff:** an accepted application creates a placement linked to the advert. The university is notified to assign an academic supervisor; the student receives distinct “accepted” and “supervisor assigned/ready” updates so those two milestones are not conflated.
9. **Traceability:** submissions, moderation, distribution, suppression, applications, decisions, capacity/closure, notifications, and placement handoff can be reconstructed later from durable records.

## 2. Current database map

There are 33 JPA entity tables in the source tree. The opportunity path depends directly on the following groups. This review mapped the entity/schema and migration sources; because local MySQL/MariaDB was inactive, I could not inspect live production row counts, schema drift, or existing-data edge cases.

| Domain | Tables | How the opportunity workflow uses them |
|---|---|---|
| Identity and access | `users`, `roles`, `role_requests`, `app_migration_flags` | Session actor, `company_id`/`university_id`, role and `super_admin` authorization. |
| Academic tenancy | `universities`, `schools`, `departments`, `programmes`, `courses`, `students`, `student_profiles`, `student_settings`, `university_supervisors` | Student's university/programme/year and the people who review, receive or supervise opportunities. |
| Company tenancy | `company`, `company_departments`, `company_supervisors`, `industrial_supervisors`, `internship_companies` | Advert owner and employer reviewers. `company` and `internship_companies` are separate tables today; they must not be treated as interchangeable. |
| Advert and relay | `vacancies`, `opportunity_offers`, `opportunity_shares`, `opportunity_submissions`, `opportunity_status_history`, `opportunity_attachments` | Advert content/provenance; super-admin-to-university routing; university-to-student visibility; supervisor proposal review; relay history; source/advert files. |
| Application and placement | `applications`, `placements`, `placement_status_history`, `evaluations`, `day_diaries` | Student application lifecycle; accepted application to placement; later internship monitoring. |
| Shared platform services | `notifications`, `audit_logs`, `documents`, `countries` | In-app notices, general audit events, general file management (separate from opportunity attachment authorization), geographic reference. |

### 2.1 Record relationships and important limitations

- `vacancies` is the canonical advert table. It contains title/description, host, source kind/reference, lifecycle and verification state, responsibilities/deliverables, logistics, stipend, eligibility/target fields, capacity (`slots`), contacts, application instructions, and required-attachment *description*.
- `opportunity_offers` has one row per `(vacancy_id, university_id)`. It records central routing and a university response. `opportunity_shares` has one row per advert/university and determines student visibility. `opportunity_submissions` records a supervisor-to-university proposal. `opportunity_status_history` records advert/offer/share/submission transitions as string values.
- Most links in this area are scalar IDs rather than JPA relationships/foreign keys. The services must maintain the relationships and scopes; the database does not consistently enforce referential integrity for them.
- `applications` links to the advert, student and optional company. It stores status and created time only. There is no application document table, no stored applicant note, and no dedicated application-status-history entity.
- `placements.vacancy_id` is nullable and the accepted-application path now populates it. Existing placements without an advert remain valid. `placement_status_history` is separate from opportunity history.
- `notifications` stores in-app notices per recipient. The fan-out helper writes in chunks but has a hard 10,000-recipient cap; larger sends are truncated and logged. That is visible in audit logs but means “every student was notified” is not currently guaranteed at larger scale.
- The MySQL profile contains a source-controlled fallback database credential. Treat it as exposed: rotate it and remove the fallback in favor of environment/secret-manager configuration. I have intentionally not copied the value into this document.
- The MySQL migrations are separate from H2 test schema generation. The opportunity schema, applications schema, and placement/application linkage migration have **not** been applied to a live MySQL database in this review; local MySQL/MariaDB was inactive. Treat this as a rollout gate, not a completed database step.

## 3. Requirement-to-code audit

“Implemented” below means there is a server path and UI path that matches the described behavior, not merely a database field or endpoint.

| Requirement | Current code behavior | Assessment |
|---|---|---|
| Company submission stays private pending super-admin verdict | `POST /api/opportunities` derives `COMPANY`, `PENDING_REVIEW`, `UNVERIFIED`, and company ID from the session; alerts super admins; inbox verifies/rejects with a required note. The company form collects structured advert fields. | **Implemented on the new endpoint.** The legacy `/api/vacancies` POST/PUT remains a bypass (see P0 gaps). |
| Advert completeness is sufficient before publish | The form displays a completeness percentage, but only title, description and deadline are universally required by the create request. The meter is advisory, and currently counts fields (including targeting) that company users do not see. | **Not enforced.** Define role/source-specific publish requirements and calculate the meter from fields the actor can actually supply. |
| Company supplies evidence/images/files | `sourceReference` is recorded. An opportunity attachment backend supports upload/list/download/delete with audience checks and safe storage names. `OpportunityForm` has no file input or API call; its hint says files can be added after submission, but the opportunity UI does not expose that flow. There is no image-specific validation/display. | **Partial: backend only.** Add upload and moderation preview to UI; define allowed file types and evidence requirements. |
| Super admin sources a legitimate external advert | `ADMIN + super_admin` may POST an `EXTERNAL_OFFER`; host and source reference are required, and the service marks it verified/published. | **API only.** There is no super-admin create form or useful “my sourced adverts” management surface. Attachments are not integrated. |
| Super admin publishes centrally to universities and students | Super admin selects universities and creates `OFFERED` rows. A university must accept, then a supervisor must separately share. Only that later share exposes the advert to students. | **Implemented differently from the latest brief.** The current two-consent relay adds friction and students do not receive the opportunity at central publication. |
| University may suppress centrally published advert | A university can decline an offer before sharing, or close its own share after sharing. Close is a retained status/history change and does not delete the advert or other universities' shares. | **Partially implemented.** Suppression is sound after a share exists, but it does not match the recommended automatic initial publication flow. |
| University sources its own advert | The form can create a `UNIVERSITY` advert as `PUBLISHED` and verified by the acting supervisor. A share can be created through the API. | **Backend partial, UI path incomplete.** Create does not create a share; `/mine` is based on submission rows and excludes this origin; the university dashboard has no local-advert list/share action. Thus this advert is not reachable to students through normal UI. |
| Academic supervisor recommends an advert to university | Supervisor-origin create writes a `PENDING` submission; university supervisor queue can approve/reject; approved submissions can be shared. | **Implemented for supervisor referrals.** |
| Student recommends advert to university | Opportunity create excludes `STUDENT`; no student submission record/list/review action exists. | **Missing.** |
| Students see full decision/onboarding details | Student feed and by-id read return `OpportunityFeedItem`: title, description, location, host, work mode, deadline, share context and application flags/count. The DTO omits dates/duration, stipend, responsibilities, deliverables, skills, safety, contact, application instructions and attachment metadata. The university offer endpoint returns offer rows, not a role-scoped advert detail, and the inbox mainly has IDs/statuses. | **Partial and materially incomplete.** The database has many fields, but most are not delivered in an actionable, safe university/student detail view. |
| Apply online with required credentials | Applications persist advert-specific answer snapshots and a statement; required documents use a structured advert checklist, private storage, scoped download, and application timeline. Legacy `required_attachments` stays descriptive and is never guessed into a checklist. | **Step 7 implementation and disposable H2 browser acceptance complete; project DB migration is reserved for Step 10.** |
| Enforce targeting/eligibility | Phase 6 now applies one server policy to student feed/detail, attachment reads, and application submission. It intersects university-local active share targeting with advert school/department/programme/year/degree rules and deadline. Degree level is read from the student's linked Programme. | **Implemented for available profile data.** CGPA threshold fails closed because neither `students` nor `student_profiles` stores a verified CGPA. Such adverts remain hidden until profile data is added; do not infer CGPA from academic year or programme. |
| Track seats and close when filled | `slots` is stored and validated nonnegative. Application count shown on cards counts all application rows. Apply checks advert status only; acceptance does not check capacity or transition the advert to `CLOSED`. The transition engine reserves `CLOSED` to super admin; a company cannot report filled/close through the new workflow. | **Missing.** |
| Notify correct people | Company submit → super admins; central offer → that university's supervisor accounts; share → matching students; application → owning company or applicant's university for external adverts; application decision → applicant; accepted placement → university supervisors/admins; assignment → student/company/assigned supervisor. Notices are in-app rows. | **Partially implemented.** No notification is generated to students at central publication under current offer/accept/share design. Fan-out truncates above 10,000. No email/push delivery is in this workflow. |
| Preserve decisions/history | Advert/offer/share/submission transitions get opportunity history and audit rows. Rejected/declined/closed relay states are retained. Application and placement have different audit/history coverage. | **Partial.** Applications have no dedicated transition-history record. Legacy vacancy delete physically deletes; legacy PUT can mutate state without the new transition audit. |
| Accepted student receives a placement handoff | Company may accept its own application; for company-less adverts, the student's university supervisor may accept. Acceptance creates an `OFFERED` placement linked to the advert; university assigns supervisor and notifications are sent. | **Implemented for core path.** It still needs capacity protection and clear accepted-vs-assigned student messaging. |
| Distinguish university admin from academic supervisor | Current `Role` values are `STUDENT`, `SUPERVISOR`, `INDUSTRIAL_SUPERVISOR`, `ADMIN`, `COMPANY`. Opportunity review/share actions use `SUPERVISOR`; there is no separate university administrator permission. | **Open authorization design.** Decide if the existing supervisor role is intentionally the university opportunity manager or if review, source, and supervision need separate permissions. |

## 4. Key findings that change the implementation order

### P0 — close the legacy write bypass before broadening distribution

`VacancyController` restricts legacy GETs and now retires legacy POST/PUT/DELETE with HTTP 410 Gone. Those legacy routes no longer call `VacancyService`:

- Legacy create/update/delete no longer mutate advert rows. Existing consumers still calling those routes receive 410 and must migrate.
- The new offer operation now requires both `PUBLISHED` and `verification_status == VERIFIED` before distribution.

Keep the new endpoints as the single path for create/edit/review/close; a request body must never set origin, company, verification, or lifecycle state. Legacy reads remain for compatibility and retain their existing access checks.

### P0 — align automatic distribution with the latest product rule

The current `opportunity_offers` → university accept/decline → `opportunity_shares` chain requires two university actions before a student sees a centrally published advert. The latest requested behavior is publication to selected universities and their eligible students together, with a university able to suppress its own share. Keep the per-university `opportunity_shares` record as the local visibility/soft-suppression record, but create it as part of the super-admin publish/distribute transaction. Record university opt-out by closing that share with a reason/history and notify affected students. Do not let one university's action affect another.

Use a defined partner-university selection list rather than blindly sending every advert to every university row. If the super admin chooses “all participating universities,” persist that concrete recipient set so later university onboarding does not silently change the historical broadcast.

### P0 — make the advert complete to the student and university

The student DTO is intentionally minimal but no detail response currently fills the missing information. Add a safe role-scoped advert read model for university and student views and an actual detail UI. Include application instructions, dates, hours/duration, stipend, deliverables, responsibilities, safety, contact and permitted attachments. Do not return internal IDs/verifier-only information to students. Eligibility needs server enforcement at both feed and apply, not just chips in the form.

## 5. Recommended target data and policy

Retain `vacancies` as the canonical advert. Retain `opportunity_shares` as the per-university distribution/suppression state; it is already the correct isolation boundary. Reuse `opportunity_status_history` for advert/relay changes and `opportunity_attachments` for advert evidence. Add focused records for student submissions and application documents/history rather than placing binaries or applicant answers in notifications.

### 5.1 Publication and university opt-out

- Super admin chooses one or more participating universities, targeting/narrowing rules, and a distribution note.
- In one database transaction, write distribution rows, active university shares, history, and an outbox event. Students become eligible in the feed as soon as their share is committed.
- Notify university opportunity managers and matching students from durable, retryable work. A failed notification must not roll back an otherwise valid publication or silently disappear.
- A university can close/suppress only its own share, with required reason and actor/time. A closed share remains in history; its students receive a withdrawal notice. Re-opening should require an explicit new distribution generation, not overwrite the old decision.
- Preserve an optional “university approval before student visibility” mode only if the product explicitly asks for it. It should not be the default because it recreates the missed-opportunity friction described in the brief.

### 5.2 Application packet and privacy

- Define the application schema from the kinds of internship requirements the system accepts: cover note/motivation, student profile fields already held by IMS, optional employer-specific answers, and document checklist. Do not duplicate student identity data without a reason.
- Add `application_documents` metadata (application id, storage key, original name, MIME type, size, uploader, timestamp) and store bytes using the existing safe storage service. Application files must be readable only by that applicant and authorized reviewers for the specific advert. Advert files and application files have different privacy policies and should not share an authorization predicate.
- Persist the application note and answers; do not send them only in a notification body. Validate every required document server-side before creating an application.
- Consider an application status-history table (or a typed, queryable audit event) so submitted/reviewed/shortlisted/accepted/rejected/withdrawn can be read as one timeline. Keep notifications as alerts, not as the source of truth.

### 5.3 Eligibility and capacity

- Define `slots` precisely: `NULL` means unlimited/unspecified; positive means a hard number of accepted places; zero means closed to new applications (prefer rejecting zero at publish unless the intent is “unlimited,” which should remain null).
- At application time, enforce all eligibility constraints on the server: university share, programme/school/department/year, degree level, CGPA, deadline, attachments, and active seat capacity. Return a clear refusal without disclosing other students' applications.
- At acceptance, count only `ACCEPTED` applications (or linked placements in the chosen canonical source; do not count all submissions). Lock the vacancy row for update inside the acceptance transaction so concurrent reviewers cannot exceed slots. Add database uniqueness for one application per student/ad and one linked placement per application/admission if compatible with existing data.
- When accepted seats reach `slots`, transition the advert to `CLOSED` with reason `CAPACITY_FILLED`, record history/audit, block future applications, and notify affected universities/students. Also provide an authorized company “filled outside system” close action. A super admin may close globally; a university may close only its own share.
- Deadline expiry currently hides an advert from the student feed by date comparison, but does not persist `EXPIRED`, history or notifications. Add an idempotent scheduled expiry transition or explicitly define expiry as a computed read-only state; in either case the apply endpoint must use the same exact rule/timezone.

### 5.4 Student referral and university roles

- Add a student “Recommend an opportunity” form that creates a private advert/referral linked to the student's own university and a submitter ID. The post must not appear in the public feed or another university's queue.
- Reuse the university review workflow with an explicit submission kind (`SUPERVISOR_REFERRAL` or `STUDENT_REFERRAL`), reviewer, verdict, note, timestamps, and notifications to submitter/reviewers. Approval must create a university share; rejection remains as a soft-rejected record.
- Decide authorization before implementation. Recommended minimum: separate permission checks for `manage university opportunities` (approve, distribute/suppress) and `recommend opportunity` (supervisor/student submit). Existing `SUPERVISOR` can temporarily hold the manager permission for compatibility, but the data model should not equate academic placement supervision with university publishing authority indefinitely.

## 6. Detailed implementation roadmap

Do these in order. Every phase includes migrations, backend/service tests, UI tests, and audit/privacy checks before the next phase. The ten implementation steps below are the agreed execution sequence; Phase 0 is a prerequisite decision/baseline gate, not an eleventh feature step.

### Phase 0 execution record — repository baseline and decisions

**Status: local Phase 0 complete for the fresh MariaDB development database.** All 33 current entity mappings were reconciled and validated, the opportunity migrations passed twice, and working policy defaults have been selected from the requested workflow. The prior OS database was not preserved, so this does not recover old records. MariaDB is the local development engine; exact Oracle MySQL behavior remains a deployment check only if that is the eventual production engine.

#### Verified repository and environment baseline

| Check | Finding | Consequence |
|---|---|---|
| Checkout | Branch `fred`, HEAD `a98d907` (`feat(opportunities): complete placement handoff and document roadmap`). The only untracked path before this record was `docs/BRANCH_ANALYSIS_PLAN.md`. | Keep Phase 0 documentation changes isolated from that unrelated file. |
| Entity inventory | 33 JPA `@Entity` annotations are present. The opportunity path uses existing `vacancies`, relay/history/attachment tables, `applications`, `placements`, and shared identity/university tables. | Used to validate the generated clean local schema below. |
| Dev/test datasource | `application-dev.properties` uses in-memory H2 and `create-drop`; tests therefore do not expose MySQL schema drift or existing production rows. | H2 results are not a MySQL baseline or migration rehearsal. |
| Previous database | The owner confirmed the old OS/database files were not preserved. | There is no recoverable old local database to inspect; the new local database is empty and is not represented as recovered data. |
| MySQL reachability | TCP connection to `127.0.0.1:3306` was refused; no MySQL environment variables were set in the session. | No prior/live schema, prior data counts, or previously applied migration state can be claimed. |
| Candidate `backup.sql` | The tracked file contains only 8 table definitions, omits current opportunity/application/placement tables, and includes `DROP TABLE` statements. It also contains data. | It is not a verified current backup and must not be used as the Phase 0 restore/rehearsal source. Do not restore it into a working database. |
| Isolated local server | MariaDB `11.8.6` was already installed. A private datadir was initialized at `/home/nuera/.local/share/ims-phase0-mariadb/data`; the server is bound to `127.0.0.1:3307`, separate from the inactive system service/default datadir. | This is the selected MySQL-compatible local development server. It can be used without root and does not change the system MySQL service. |
| Fresh baseline loaded and reconciled | `backend/schema.sql` initially created 22 empty tables. A one-off Hibernate schema update, run without Spring Boot or application runners, brought the database to the current mappings. Hibernate validation then passed for all 33 entity classes; mapped table names matched 33/33, with no missing or extra tables. | Current empty local schema now matches the entity table mappings. The repository snapshot remains an older 22-table artifact; no old user records were restored. |
| Isolated application database | Created lowercase `internshipmanagementsystem_db` on port `3307` with a database-scoped `ims_phase0_app` user. Connection settings are in `/home/nuera/.config/ims/phase0.env` and client credentials in adjacent mode-600 config files; no credentials are stored in the repository. | The lowercase name follows `.env.example`; the app's tracked default URL still differs in case and port. Set the supplied environment before connecting. |
| Opportunity migration scripts | `add_opportunity_propagation.sql` adds opportunity fields/relay tables and backfills `OPEN` to `PUBLISHED`; `add_applications.sql` creates the application table/indexes; `link_applications_and_placements_to_adverts.sql` widens nullable company IDs and adds nullable `placements.vacancy_id` plus index. The linkage script says it follows the first two. | These scripts passed the isolated MariaDB rehearsal below. Preserve before/after checks for any database with existing rows; none existed in this fresh database. |
| Migration rehearsal result | Applied in order: opportunity propagation, applications, then application/placement linkage. All completed without SQL errors and a second pass also completed. The DB now has 33 tables; users, roles, universities, vacancies, applications, placements, and all opportunity relay tables contain zero rows. The nullable company/ad linkage columns and expected indexes exist. Hibernate schema validation passed for all 33 entity classes. | This demonstrates repeatability and entity-table mapping compatibility on MariaDB 11.8.6. Hibernate emitted a non-fatal MySQL-dialect metadata warning (`Unknown column 'RESERVED'`) on MariaDB; exact Oracle MySQL behavior is not claimed. |
| Rehearsal snapshot | A private schema-only snapshot is at `/home/nuera/.local/share/ims-phase0-mariadb/phase0-after-migrations.sql` (SHA-256 `05b04b0b4672e794c5cfe5452bfc94bae4b82136843598578514c3a72e9a8970`). | It is a reproducible empty current-entity schema snapshot, not a backup of the unrecoverable prior database. |
| Migration mechanism | SQL migrations are hand-run scripts; the inspected scripts do not form a versioned migration ledger. MySQL properties use Hibernate `ddl-auto=update`. | Establish one controlled schema-change authority and record migration checksums/results; avoid relying on application startup to make unreviewed production schema changes. |
| Database naming | Tracked properties use `internshipManagementSystem_db`; `.env.example` uses `internshipmanagementsystem_db`. | Confirm the canonical schema name and match case exactly before connecting, especially on case-sensitive MySQL installations. |
| Database credentials | Tracked property files contain fallback passwords. Values are deliberately omitted here. | Treat them as exposed: database owner should rotate the affected credentials and remove fallback secrets before release. No credential was used or changed during Phase 0. |

The previous local database is unrecoverable because its OS data was not preserved. The new database below is therefore the clean local starting point, not a reconstruction. Do not use `backup.sql` as a substitute. If a separate production database is introduced later, its owner must provide a verified, access-controlled backup and migration history before claiming production compatibility.

#### Decision register and recommended defaults

| Decision | Recommended planning default | Why / implementation impact | Status |
|---|---|---|---|
| Which universities receive a central advert? | Super admin selects explicit participating universities per publication. “All participating” expands to a persisted recipient snapshot. Each university can suppress only its own student share, with retained reason/history. | Matches the brief's central publish and independent university opt-out flow. | Working default set from brief. |
| Who manages university adverts and suppressions? | Separate university opportunity-management authority (publish/review/suppress) from academic supervisor duties. Students and supervisors can recommend; designated university managers approve and publish referrals. | The brief distinguishes university administration, academic supervision, and student referral. Current roles lack this capability split; implement it explicitly. | Working authorization policy set from brief. |
| Who reviews applications to adverts without a company account? | For registered company adverts, that company reviews. For an external host without an account, the applicant's university opportunity manager reviews completeness and forwards to the named host only with the applicant's explicit consent. The host gets no account/data access by implication. | Supports online submission while preserving a clear privacy boundary for external organizations. | Working default set; implement consent and forwarding records in Step 7. |
| What is the application packet? | Reuse verified student-profile data and collect the advert-specific required questions/documents. Do not impose a universal CV/transcript checklist; the employer or publishing university declares what is required on each advert. | The brief says requirements vary by company/post. `required_attachments` remains descriptive; Step 7 adds a separate structured checklist and enforces it. | Working default set from brief. |
| What does `slots` mean? | `NULL` means no hard capacity cap. A positive integer is the maximum accepted placements. Zero cannot be published. Only accepted applications consume places; rejection/withdrawal does not. External fill closes through an authorized company action. | Directly models the brief's finite places and automatic closure when filled. Acceptance must serialize concurrent decisions. | Working default set from brief. |
| How should targeting work? | A share always scopes to one university. Optional programme/school/department/year/degree/CGPA criteria are intersected and enforced consistently at feed/detail and apply. Missing required student data triggers profile completion and does not silently qualify the student. Do not expose CGPA targeting until a trustworthy CGPA source exists; the current `Student` entity has no CGPA field. | Aligns university-specific protocols and avoids a false eligibility result; current criteria exceed available profile data. | Working default set; CGPA constraint explicitly deferred until profile source is added. |
| Deadline rule and timezone? | Deadline date is inclusive through end of day in `Africa/Kampala`; reject applications from the next local calendar day. | Provides one deterministic rule for the `LocalDate` field in the Uganda deployment context. | Working default set. |
| Which notification channels are in scope? | In-app notices are required; fan-out must be durable/retryable. Email/SMS/push are outside this plan until a channel and consent policy are selected. | The brief requires notices, while current opportunity delivery is in-app and capped. | Working default set. |
| How are schema changes applied? | Use reviewed migrations and a recorded schema validation. Production should not rely on startup `ddl-auto=update`; local development may keep it. | Prevents unreviewed production DDL drift. | Working default set for release planning. |
| Canonical local schema name? | Lowercase `internshipmanagementsystem_db`, using the private local environment file. Align production config before deployment. | Matches `.env.example`; avoids the tracked case mismatch on case-sensitive installations. | Set for this local database; production spelling remains a release config task. |

#### Phase 0 exit checklist

- [x] Inventory repository entities, opportunity/application/placement migration files, datasource profiles, migration behavior, and current commit/working-tree boundary.
- [x] Check the previous local MySQL endpoint and supplied connection settings; confirm the old database is unavailable and was not preserved.
- [x] Inspect the candidate tracked SQL dump by schema only; reject it as an authoritative backup because it is incomplete and includes destructive table drops.
- [x] Start an isolated loopback MariaDB instance, create a fresh empty database/user, load the repository's 22-table DDL snapshot, apply the three opportunity/application/linkage migrations twice, then reconcile and validate all 33 current JPA entity mappings without starting application seeders.
- [x] Verify important columns/indexes and confirm no users or opportunity/application/placement rows were imported; save a mode-600 schema snapshot outside the repository.
- [x] Set working policy defaults from the user's brief for university distribution/authority, companyless external applications, per-advert application materials, seat capacity, eligibility, deadline, and notifications.
- [x] Select lowercase database naming for this local instance; use a private environment file to override the inconsistent tracked defaults.
- [ ] Before deployment only: repeat migration rehearsal on the selected production engine if it is Oracle MySQL rather than MariaDB, rotate/remove tracked credential fallbacks, and align the production schema name.

**Phase 0 is complete for local development on MariaDB.** The clean database has all current 33 entity tables and passes Hibernate schema validation; opportunity migrations pass twice; policy defaults are recorded for Phase 1. No prior data was recovered and none is present. Exact Oracle MySQL compatibility and tracked-secret cleanup are deployment work, not blockers to begin Phase 1 locally.

### The ten implementation steps

#### Step 1 — Close legacy write bypasses

**Purpose:** make the opportunity lifecycle the only way to create, edit, publish, close, or remove adverts. This prevents moderation, tenancy, history, and notification rules from being bypassed.

**Work:** retire or delegate legacy `/api/vacancies` POST/PUT/DELETE; block physical advert deletion; ensure only authorized actors can change their own advert fields; derive origin, owner, verification, and lifecycle from the session/service; and require `VERIFIED` before central distribution. Preserve a legacy response shape only where it does not preserve unsafe behavior.

**Depends on:** baseline existing legacy callers and the Phase 0 migration/data review.

**Complete when:** API and UI tests prove legacy callers cannot bypass moderation, cross tenant boundaries, directly set lifecycle/verification, or erase adverts; remaining clients use the opportunity service; old records remain readable and auditable.

**Completed (2026-12-12):** Legacy `POST /api/vacancies`, `PUT /api/vacancies/{id}`, and `DELETE /api/vacancies/{id}` return HTTP 410 and do not mutate data. Central offer creation rejects adverts unless both lifecycle status is `PUBLISHED` and moderation status is `VERIFIED`. A source scan found no active frontend write caller for `/api/vacancies`; legacy reads remain available under their existing access checks. Updated the legacy-route and distribution tests. Focused backend verification passed: 54 tests across `VacancyOwnershipTest`, `OpportunityStatusParseTest`, and `OpportunityOfferTest`.

#### Step 2 — Complete advert evidence and management surfaces

**Purpose:** let companies submit evidence and follow their adverts, and let super admins create and manage adverts received outside the platform.

**Work:** connect advert forms to the existing attachment service; define allowed file types, size limits, and required evidence by source; display files safely to authorized reviewers; add a super-admin external-advert create/list/detail flow; and add company advert status/detail/edit surfaces with review notes and the safe re-verification path.

**Depends on:** Step 1's trusted write path and attachment authorization review.

**Complete when:** a browser walkthrough covers company advert plus evidence through review/verdict, and external advert plus provenance/evidence through publication; unauthorized attachment reads/writes fail; files and decisions have durable audit/history.

**Completed (2026-12-12):** The company advert form uploads supporting evidence after advert creation; the API enforces a 10 MB per-file limit and PDF/DOC/DOCX/PNG/JPG/JPEG/TXT allowlist with extension/content-type consistency. External and referred source kinds require a source reference, and super-admin submissions require one. The super-admin inbox offers external-advert creation and managed detail/list/edit surfaces with source provenance, evidence downloads, review notes, and safe re-verification. The company advert tab lists the company's own adverts with status, review notes, details, evidence, and edit. A failed evidence upload leaves the advert persisted and refreshes the manager list so the advert can be edited and evidence retried. Verification passed: 42 focused backend tests; 18 focused frontend tests; production build; browser walkthrough for super-admin external advert creation/evidence and company advert submission/list refresh/evidence; material edit of a published company advert returned it to `PENDING_REVIEW`; authorized attachment metadata/download succeeded; an unrelated university supervisor received 404 for attachment listing and upload. The live walkthrough used an isolated in-memory H2 database and loopback ports, not the local MySQL/MariaDB database.

#### Step 3 — Publish centrally to universities and students together

**Purpose:** implement the requested single publication action: selected participating universities and their eligible students receive the advert without waiting for an intermediate university acceptance/share action.

**Work:** persist the selected recipient university set; atomically create distribution/share records, history, and notification/outbox work; expose the advert to matching students at commit; let each university suppress only its own share with reason, actor, time, retained history, and student withdrawal notice. Existing offer rows must remain interpretable and must not be silently discarded.

**Depends on:** Steps 1–2 and Phase 0 decisions on participating universities, targeting, and local managers.

**Complete when:** a multi-university end-to-end case proves publication reaches matching students at once, one university's suppression does not affect another, and a replayable history identifies recipients and actions.

#### Step 4 — Finish university-owned publishing

**Purpose:** enable universities to publish their own opportunities to only their own students through the normal product UI.

**Work:** create the local university share when the advert is published; add university-owned advert list/detail/edit/suppress screens; scope every operation to the actor's university; and apply the agreed university publishing permission. A university must not need a direct API call to make its own advert visible.

**Depends on:** Steps 1 and 3, especially the shared visibility/suppression model and role policy.

**Complete when:** an authorized university user publishes a local advert and its eligible students see it; other universities receive no feed/detail access; suppression is retained and local only.

#### Step 5 — Add student opportunity referrals

**Purpose:** let a student submit a found opportunity privately to their own university for review, without publishing it to other students prematurely.

**Work:** add student referral form/API and a durable referral submission type; derive student and university from the authenticated session; add a private university review queue and approve/reject actions; on approval publish a university-scoped share; notify the student of the verdict and preserve rejected referrals.

**Depends on:** Steps 1, 3, and 4, including the university review permission and share lifecycle.

**Complete when:** a student can refer only to their own university; neither other tenants nor the public student feed can see a pending referral; approval publishes to eligible peers; rejection remains reviewable and notifies the referrer.

**Completed in Phase 5:** `opportunity_referrals` now stores submissions separately from vacancies. Student identity and university are derived from the authenticated student profile; the student can read only their own referrals, and supervisors can read only their university's pending queue. Approval creates a verified university-origin `REFERRAL` advert and its local share in one transaction; rejection requires and retains a reason. Both verdicts notify the student. The student UI includes the referral form/status list, and the university Advertise page includes the private review queue. H2 integration and frontend checks cover pending feed invisibility, approval publication, rejection retention, cross-student/university access, and duplicate review. The additive migration is `backend/migration/add_opportunity_referrals.sql`; it has not been applied to MySQL/MariaDB, so database-dialect rehearsal remains outstanding.

#### Step 6 — Deliver complete advert details and enforce eligibility

**Purpose:** give universities and students enough safe, accurate information to decide whether to share/apply, and make targeting rules effective on the server.

**Work:** create role-scoped advert detail responses and UI for dates/duration, responsibilities, deliverables, skills, safety, stipend, contact/application instructions, and authorized advert files. Define one eligibility service for university/programme/school/department/year/degree/CGPA/deadline rules and invoke it in both feed/detail access and application submission. Avoid returning internal moderation data or unrelated applicant information.

**Depends on:** Steps 3–5 and Phase 0 agreement on eligibility semantics and missing profile data.

**Complete when:** the UI displays all approved advert fields; tests cover every eligibility rule at read and apply time; ineligible users cannot access restricted adverts or submit applications; privacy checks prove internal fields stay hidden.

**Phase 6 implementation complete; browser acceptance pending:** role-safe advert details expose the student-facing advert terms, eligible attachment metadata, and a detail panel for students and university reviewers. One `OpportunityEligibilityService` is used by the student feed, student detail, authorized attachment reads/downloads, and application submission. It checks live university share, advert/share programme and department targets, school, year, programme degree level, and deadline. Student-facing detail deliberately omits company IDs, source references, moderation fields, and the internal share ID. CGPA enforcement fails closed when an advert sets `minCgpa`; the current profile model has no verified CGPA source. Full backend/frontend suites and the frontend production build pass. A manual browser acceptance pass is still recommended before Phase 7.

#### Step 7 — Build the application packet and review workflow

**Purpose:** make applying a complete, persisted, private transaction rather than a status row with an optional note.

**Work:** define and persist application answers/note; support required document upload/download with per-application authorization; validate required material on the server; add company review for company-owned adverts and university review for the agreed external/local sources; add a durable application status timeline and student-facing status surface. Keep notifications as alerts rather than the record of submitted answers or decisions.

**Depends on:** Steps 1, 2, and 6, plus the Phase 0 policy for reviewer ownership and required application materials.

**Complete when:** an eligible student submits the full packet; only the applicant and authorized reviewer can access it; review transitions and reasons persist; the student can see the outcome and timeline; cross-company/university access is denied.

**Local implementation and acceptance status:** packet questions/statement/documents, reviewer-scoped reads/downloads, status history, rejection reasons, student/reviewer UI, and automated integration/UI tests are implemented in the current working tree. The focused backend 24-test suite, five frontend suites (50 tests), and production build pass. A signed-in browser run on disposable H2 data submitted the complete packet; the university reviewer read it, downloaded both required documents, recorded review/rejection transitions, and the student saw the resulting status, notification, and rejection reason in history. A disposable MariaDB 11.8 fixture migration ran twice and preserved its existing application/status and legacy attachment note. This is not a restored project database or Oracle MySQL rehearsal. The project database is unchanged; Step 10 owns the restored-copy migration rehearsal and deployment.

#### Step 8 — Enforce capacity, deadlines, and closure

**Purpose:** prevent accepting more students than available places and consistently stop applications when an advert expires or is closed.

**Work:** settle `slots` semantics (`NULL` unlimited; positive finite; zero policy explicit); count only accepted placements/applications; serialize concurrent acceptance for a vacancy; close automatically when capacity is reached; support authorized company-reported external fill and super-admin global close; retain per-university suppression separately; make deadline enforcement consistent between feed and apply; add idempotent expiry and notification behavior.

**Depends on:** Steps 3, 6, and 7, so the system has clear distribution, eligibility, and application states.

**Complete when:** concurrent acceptance never exceeds capacity; full/expired/closed adverts immediately reject new applications; only authorized actors can close within their scope; history explains closure; existing applications and placements remain intact.

**Implementation status (2026-12-13):** `NULL` means unlimited capacity; a positive `slots` value caps accepted applications; zero and negative values are rejected. Student submissions and acceptance decisions serialize on the vacancy row. Acceptance refuses a full or expired advert, creates its linked placement, and closes the advert in the same transaction when the final seat is accepted. The owning company can report an external fill/closure with a required reason; super-admin global close is available in the distribution dashboard. Closing an advert closes each live university share, writes reasoned advert/share history, and notifies participating universities and their targeted students through the existing fan-out. A Kampala-time daily job changes past-deadline published adverts to `EXPIRED` once and closes their active shares; feed, detail, attachment, apply, and acceptance eligibility use the same inclusive Kampala calendar-day deadline. Existing applications and placements are retained. H2 integration tests cover one-seat closure, rejection of further acceptance, a concurrent two-reviewer final-seat race, company external-fill authorization/reason, zero-slot validation, and repeat-safe deadline expiry. The migration is `backend/migration/add_capacity_closure_history.sql`; it has not been applied to the project database and belongs in the Step 10 restored-copy rehearsal. Production-MySQL concurrency rehearsal and durable notification retries/reconciliation remain open for Steps 9–10; the current fan-out has a 10,000-recipient cap.

#### Step 9 — Complete placement handoff and reliable notifications

**Purpose:** carry accepted applications into supervised placements and ensure important notices are delivered or visibly retried.

**Work:** complete the accepted-application-to-placement link and university supervisor assignment milestones; distinguish acceptance from supervisor assignment in student status; replace capped best-effort publication fan-out with durable, paged, idempotent outbox processing; capture per-recipient delivery/retry/failure state. Keep in-app notification as the initial channel unless email/SMS/push is separately approved.

**Depends on:** Steps 3, 7, and 8; build on the existing placement link and assignment path rather than duplicating it.

**Complete when:** accepted application produces one linked placement; assignment and student milestones are visible; simulated delivery failure retries without duplicate notices or lost recipients; recipient totals and failures can be reconciled, including beyond 10,000 recipients.

**Completed locally (2026-12-14):** the existing accepted-application path produces a linked `OFFERED` placement and university assignment moves it to `ASSIGNED`; the student dashboard now names both milestones. Publication fanout is uncapped by default and persists per-recipient outbox rows. A scheduled worker dispatches bounded pages, records delivered/retry/failed states, uses a unique delivery key, retries with backoff, and lets an admin inspect/retry failures. H2 fault injection proved one recipient can fail and retry while other recipients in the page are delivered once; the 10,025-recipient test delivered the full set with no truncation. Forty-eight focused backend tests and two focused frontend milestone tests passed, and the frontend build passed. `backend/migration/add_notification_outbox.sql` has not been applied or rehearsed against the project database; Step 10 owns that migration rehearsal and target-engine verification.

#### Step 10 — Rehearse and release database changes

**Purpose:** deploy the completed behavior against MySQL safely, with a rehearsed recovery path and no assumption that H2 proves production compatibility.

**Work:** inventory the actual target database engine/version, schema/data, and verified backup; review and sequence the opportunity/application/linkage migrations plus new migrations; rehearse twice on an isolated restored copy; validate keys/indexes/nullability/backfill and existing rows; remove current source-controlled credential fallbacks and rotate any historically exposed credentials; deploy in an agreed window; run post-migration checks and supervised browser flow; document restore-based recovery and forward-fix steps. Never treat an empty disposable database or an incomplete legacy dump as a restored production copy.

**Depends on:** Steps 1–9 and a confirmed target database/backup owner. Migration rehearsal may be prepared earlier, but production rollout is last.

**Complete when:** the correct target-engine restored-copy rehearsal and production migration have recorded results; expected schema/data invariants hold; credentials are externalized and rotated; smoke walkthrough succeeds; and an actionable rollback/recovery procedure is recorded. If no verified source backup exists, preparation may continue but database rollout remains gated and Step 10 is incomplete.

**Local preparation (2026-12-14):** password fallbacks have been removed from the active Spring configuration; the capacity-history migration is repeat-safe; and all seven opportunity migrations were applied twice to a restored, isolated copy of the current Phase 0 MariaDB 11.8.6 backup, then applied once to the local development database. The local DB backup restored with its 33-table, zero-workflow-row baseline; after migration it has 37 tables and Hibernate `ddl-auto=validate` startup passes. The original pre-OS database was not preserved. The deployment target engine is still unconfirmed, so this local MariaDB work does not establish Oracle MySQL/production compatibility or complete Step 10.

### Cross-step gates and decisions

Phase 0 is complete for the fresh local MariaDB database and its policy defaults are recorded above. The prior database was not preserved, so no historical data baseline exists. Before a production rollout, rehearse migrations against a verified production backup and confirm the deployment engine/configuration.

Each step must preserve tenant scoping, retained history, and backward compatibility for existing rows. A step is not complete merely because an entity, endpoint, or form exists: its exit evidence requires an authorized end-to-end path, negative authorization checks, and migration behavior appropriate to the deployment database. Do not claim MySQL readiness from H2-only verification.

The phases in the table below are the compact tracking view of these same ten steps; numbering differs only because Phase 0 is the prerequisite gate.

| Phase | Goal and work | Exit evidence |
|---|---|---|
| **0. Reconciliation and baseline** | Keep this blueprint and handoff synchronized with actual code. Capture current schema and data counts on a backed-up MySQL copy. Decide publication default, participating-university policy, university capabilities, `slots` semantics, required application packet, and external application reviewer. | Signed decision table; baseline behavior and representative test data; migration dry-run on a copy. |
| **1. Close unsafe legacy writes** | Retire/delegate `/api/vacancies` POST/PUT/DELETE. Enforce moderation, tenant ownership, status transitions, soft close, notification and history through the opportunity service. Check `offerToUniversities` requires verified state. Preserve only necessary wire compatibility. | Tests prove legacy requests cannot publish around moderation, mutate status without history, cross tenant, or physically delete an advert. Existing client callers migrated. |
| **2. Advert evidence and management surfaces** | Connect the company form to attachment upload; show submitted files to company and super-admin reviewers. Add super-admin sourced-advert create/edit/list form and provenance/evidence workflow. Add company “My adverts” view (pending/rejected/published/closed) with status notes and safe edit path. | Browser path: company submit + file → admin review/preview/verdict; super admin external source → record evidence → publish. Files pass scope/type/size tests. |
| **3. One-step central distribution** | Super admin selects participating universities; transaction writes each university share and distribution provenance. Students are visible as soon as publication commits. University can soft-suppress only its own share. Adapt `opportunity_offers` semantics or replace its pending-accept role without deleting old records; preserve existing rows and their audit. | Multi-university E2E test shows students notified/feed live at publication, one university suppressing does not affect another, and history explains both actions. |
| **4. University local publishing** | On university-sourced advert submission, create the university share in the same transaction. Add university-owned advert list/detail/edit/suppress screens; ensure session university scoping. Permit eligible supervisors to create and share according to Phase 0 authorization policy. | A university source is visible to its students without direct API calls; another university sees 404/no feed row. |
| **5. Student recommendation review — implemented** | Durable separate referral records; session-derived student/university; private student view and university queue; approve/reject with reason; approval publishes a university-scoped share; verdict notifications. | H2 integration tests cover tenant isolation, pending feed invisibility, publish-on-approval, retained rejection and notices. MySQL migration rehearsal is still pending. |
| **6. Student opportunity detail and eligibility — implemented** | Role-safe detail UI for student and university views; advert logistics and terms; authorized file metadata/download; shared feed/detail/attachment/application eligibility for live share, school, programme, department, year, degree level and deadline. CGPA-targeted adverts fail closed until a trusted student CGPA field exists. | 654 backend tests / 73 suites and 221 frontend tests / 32 suites pass; build passes. Manual browser acceptance remains. |
| **7. Application packet and review** | Add persisted answers/note, required application documents, upload/download scope, company application review screens and external-advert university review screens. Keep company scope derived from advert; decide whether university can review any company advert or only external ones. Add application history. | E2E upload → submit → company/university sees authorized packet → status changes → student receives status and history; cross-company reads 404. |
| **8. Capacity and closure** | Implement `slots` semantics, locked acceptance/capacity check, unique constraints after duplicate cleanup, automatic close on capacity, manual company close for externally filled seats, per-university suppression and global super-admin closure. Add persisted expiry behavior. | Concurrent acceptance test cannot exceed capacity; close blocks apply immediately; all affected parties receive one idempotent notice; previous rows remain intact. |
| **9. Placement assignment and full notification delivery** | Complete accepted→placement→university supervisor assignment state and student milestones. Replace capped synchronous fan-out for required publication notices with durable, paged, idempotent outbox delivery; record counts/failures/retries. Keep in-app notification as primary until email/SMS/push are explicitly approved. | Failure/retry tests; 10k+ recipient test without truncation; event timeline from advert through assigned placement; no false “sent to all” claim. |
| **10. Database rollout and release** | Confirm the deployment engine/version and verified backup; run `add_opportunity_propagation.sql`, `add_applications.sql`, `link_applications_and_placements_to_adverts.sql`, `add_opportunity_referrals.sql`, `add_application_packet_workflow.sql`, `add_capacity_closure_history.sql`, and `add_notification_outbox.sql` twice against an isolated restored copy; compare existing schema/data; then apply during an agreed window. Remove current source-controlled fallback secrets and rotate any values exposed in Git history. | Target-engine migration log and post-migration schema/data checks; seeded-user/catalog invariants; all tests/build; supervised browser walkthrough; restore/forward-fix recovery steps documented. |

## 7. Immediate next actions

1. Proceed to Step 10: rehearse `backend/migration/add_notification_outbox.sql`, `backend/migration/add_capacity_closure_history.sql`, `backend/migration/add_application_packet_workflow.sql`, and the other pending migrations against a verified restored copy before changing the project database.
2. Retain the Step 6 populated-browser acceptance pass on the release checklist: student/university detail, authorized advert-file download, and an ineligible student.
3. The disposable MariaDB fixture test and H2 tests do not prove Oracle MySQL compatibility; repeat the migration rehearsal on the selected production engine.

## 8. Verification references

The Phase 5 full local gate recorded in [OPPORTUNITY-IMPLEMENTATION-HANDOFF.md](OPPORTUNITY-IMPLEMENTATION-HANDOFF.md) passed 649 backend tests across 73 suites, 219 frontend tests across 31 suites, and the frontend production build. Automated tests cover referrals; no populated browser walkthrough has been run for this phase. MySQL migration remains unverified/unapplied.

Primary code paths reviewed: `backend/src/main/java/com/example/demo/placement/{Vacancy,OpportunityService,OpportunityTransitionService,OpportunityAudienceResolver,OpportunityController,Application,ApplicationService,ApplicationDocument,ApplicationStatusHistory,PlacementPipelineService,OpportunityAttachmentService}.java`; `backend/src/main/java/com/example/demo/placement/VacancyController.java`; `frontend1/ims/src/components/dashboards/{OpportunityForm,OpportunityInbox,OfferInbox,OpportunitiesSection,CompanyDashboard,UniversityDashboard}.jsx/js`; `frontend1/ims/src/components/ui/OpportunityCard.jsx`; and the three opportunity/application/placement migration scripts listed in Phase 10.
