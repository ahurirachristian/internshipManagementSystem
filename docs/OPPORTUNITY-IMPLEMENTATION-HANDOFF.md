# Opportunity Propagation — Verified Handoff

Checked on 2026-12-14 on branch `fred`.

## Phase 8 progress — capacity, deadlines, and closure

The `slots` contract is enforced: `NULL` is unlimited, positive values cap accepted applications, and zero/negative values are rejected. Application submission and acceptance acquire a pessimistic vacancy-row lock. Acceptance recounts accepted applications while holding that lock, refuses an already full/closed/expired advert, creates the linked placement, and closes the advert when the last seat is accepted. Existing application and placement records remain intact.

The owning company may close its own published advert with a required reason, including reporting that places were filled outside this system. Super-admin global close remains supported. Closing an advert writes the reason to its history, soft-closes live university shares, and sends share withdrawal notices. A scheduled sweep at 00:05 Africa/Kampala marks published adverts with a deadline before the current Kampala date as `EXPIRED`; it records a system-attributed reasoned history event and closes active shares. Persisted lifecycle state makes subsequent sweeps skip already expired rows. Feed/detail/attachment eligibility and application submission use the same inclusive Kampala-date deadline; zero-capacity adverts are not eligible. Migration `backend/migration/add_capacity_closure_history.sql` adds the opportunity-history reason and permits system history without inventing a user id.

Verification passed on H2: six focused backend suites, 130 tests, plus a separate two-thread last-seat race test (1 test); three focused frontend suites, 5 tests; and the frontend production build. The application/fill/expiry integration cases and concurrent acceptance test passed. Build warnings are pre-existing in unrelated components. The migration remains unapplied to the project database and must be rehearsed on a restored copy in Step 10. Production-MySQL concurrency rehearsal remains for Step 10.

## Step 9 progress — placement handoff and notification reliability

Step 8 was committed on `fred` as `2ebcbe8` (`Enforce opportunity capacity and closure rules`).

The application-to-placement lifecycle already exists and is covered by the prior focused acceptance checks: accepting an application creates one linked `OFFERED` placement, and the university's supervisor assignment transitions it to `ASSIGNED`, records placement history, and notifies the student, company, and assigned supervisor. The student dashboard previously displayed only the raw enum. It now explains that `OFFERED` means the application was accepted and university supervisor assignment is pending, and distinguishes that from `ASSIGNED`, `ACTIVE`, and terminal states.

Student milestone labels now distinguish acceptance from academic-supervisor assignment. Acceptance creates one placement linked to the advert, with `OFFERED` status; assigning the student's university supervisor transitions it to `ASSIGNED`. The existing lifecycle integration tests verify the linked placement and scoped status changes.

`NotificationService.notifyFanout` now writes a durable per-recipient outbox record in bounded 1,000-row enqueue chunks. Default fanout has no 10,000-recipient cap. A scheduled worker reads ready records in pages of 250, creates each in-app notice with a unique delivery key, and updates the delivery state in the same transaction. Transient errors receive exponential retry delays; after eight failures they remain visible as `FAILED`, with an admin retry action. An admin-only summary and paginated per-recipient queue endpoint expose counts and failure details. The worker's locking and unique keys make replay idempotent; a failed page falls back to individual attempts so one bad row does not block its neighbors.

Step 9 verification on H2 passed 48 focused backend tests across `OpportunityFanoutTest` (10), `ApplicationLifecycleTest` (26), `PlacementPipelineTest` (6), and `NotificationApiTest` (6). Coverage includes a simulated writer failure, retry without duplicate notices, and delivery to all 10,025 recipients without truncation. The focused student placement milestone test passed (2 tests), and `npm run build` succeeded with the repository's existing warnings. `git diff --check` passed. The additive migration `backend/migration/add_notification_outbox.sql` is not applied to the project database; schema rehearsal is Step 10 work. No MySQL claim is made from the H2 tests.

For a business-level re-audit against the latest requirements—including what works, what only exists in the API, and the additional phases still needed—see [OPPORTUNITY-END-TO-END-BLUEPRINT.md](OPPORTUNITY-END-TO-END-BLUEPRINT.md). The earlier propagation plan describes the original accept-then-share product decision; the latest brief instead asks for student visibility on central publication with university-level suppression. Treat that policy difference as explicit, not as a completed implementation detail.

## Airtel fixture moderation repair (2026-12-14)

The local database's two Airtel rows (`Software Development Intern` and `Network Operations Intern`) were legacy demo fixtures, not company submissions. `VacancyDataSeeder` had inserted them as `PUBLISHED` + `UNVERIFIED`, with a deadline of 2026-09-30. The admin inbox only includes `PENDING_REVIEW` + `UNVERIFIED`; university/student publication additionally requires explicit offer/share rows, and the expired deadline blocks student eligibility.

The seeder now creates demo company adverts as `PENDING_REVIEW` + `UNVERIFIED`, with `COMPANY_DIRECT` provenance and a deadline 30 days ahead. The narrowly guarded `backend/migration/requeue_legacy_airtel_demo_adverts.sql` repairs only the two exact legacy Airtel fixtures: moves them back to pending review, records the prior-to-current transition and reason, and notifies the super admin. It was rehearsed twice on an isolated restored MariaDB copy and applied to the local development database. The rows now have pending-review status and deadline 2027-01-13; no university offers or student shares were fabricated. Admin approval and distribution remain explicit workflow actions.

Verification passed: `VacancyDataSeederTest` (2 tests), `OpportunityInboxTest` (8 tests), and the migration script's two-pass MariaDB restore rehearsal. Immediately after applying the repair, the local database confirmed both Airtel rows were pending review, the matching history/notification rows existed, and offer/share counts were zero. The later seeded student feed verification below then added the required university 19 publication through the authorized API.

## Seeded student feed verification (2026-12-14)

After the moderation repair, Airtel's `Network Operations Intern` advert (vacancy 2) was verified and published but only had active shares for universities 2 and 6. All three seeded students are attached to university 19 (Nkumba), so their feed correctly omitted that advert. This was a recipient-data mismatch, not a dashboard rendering or feed-query failure.

Using a super-admin login, the advert was published to university 19 through `POST /api/opportunities/2/offers` with the normal JSON request. The API returned 201 and created the university offer/share; a subsequent login as seeded student `2400101003` and authenticated `GET /api/opportunities` returned HTTP 200 with `Network Operations Intern` (vacancy 2). No direct database insert was used for the publication. The distribution dashboard now offers a way for a super admin to add universities omitted from an existing publication, and renders that control once per opportunity.

The other two seeded student accounts still have `must_change_password=true`; their login flow must complete its required password change before they can use the student dashboard. This is the existing account security policy and applies equally to seeded and registered accounts.

Focused verification passed: backend `VacancyDataSeederTest`, `OpportunityInboxTest`, and `OpportunityOfferTest`; frontend `OpportunityDistribution.test.js` and `OpportunitiesSection.test.js` (9 tests total). The live seeded-data check confirmed the user-facing feed after the authorized publication action.

## Step 10 progress — database rollout and release

Step 9 is committed on `fred` as `a3fadc9` (`Complete placement handoff and notification outbox`). Step 10 is active on the local development database, MariaDB 11.8.6 at `127.0.0.1:3307`.

The database that existed before the OS change was not preserved. The current Phase 0 database is a new empty development database, not a recovered copy. Before migration, I recorded its MariaDB version, 33 tables, and zero rows in users, catalog tables, adverts, applications, placements, and notifications. A new private backup was written with mode `0600` to `/home/nuera/.local/share/ims-phase0-mariadb/backups/phase10-before-opportunity-migrations-20261214.sql` (SHA-256 `edd946fb98e87b7892da043b2656d08dd189de8c46e1d01ecb7532a78b3b0298`). The backup restored successfully to an isolated MariaDB copy; the restored database retained all 33 tables and the sampled zero-row counts.

The seven opportunity migrations below ran twice, in order, against that restored copy. All scripts returned success. I then applied them once to the local development database. The local schema now has 37 tables; the new application packet and notification outbox tables and expected nullable columns/indexes exist. All sampled workflow tables remain at zero rows, consistent with the pre-migration baseline. The Spring application started against this migrated MariaDB with Hibernate `ddl-auto=validate`; that check first caught `answers_json` being `LONGTEXT` in SQL while `@Lob` made Hibernate expect `TINYTEXT`. The entity now explicitly maps `LONGTEXT`, and validation passed after the correction.

Step 10 preparation also made the capacity-history migration safe to repeat and removed database/admin password defaults from the active Spring configuration. `MYSQL_USER`, `MYSQL_PASSWORD`, and `APP_ADMIN_PASSWORD` must come from an untracked local environment file or deployment secret store; `backend/.env.example` contains placeholders only. The local ignored `backend/.env` now holds the Phase 0 MariaDB connection and a generated admin secret with mode `0600`; startup was verified using that file without injecting credentials in the shell. Any credential previously committed to source control must still be rotated because removing a current fallback does not erase Git history. The migration/entity static gate now scans the whole seven-script opportunity migration chain, including guarded `ALTER`s. The catalog count test now forces a fresh Spring context; it had observed 10 users after shared-context tests despite passing with the expected seven on a fresh context.

The opportunity migration order is: `add_opportunity_propagation.sql` → `add_applications.sql` → `link_applications_and_placements_to_adverts.sql` → `add_opportunity_referrals.sql` → `add_application_packet_workflow.sql` → `add_capacity_closure_history.sql` → `add_notification_outbox.sql`. This has been rehearsed on and applied to local MariaDB 11.8.6 only. The production/deployment engine is still unconfirmed. Other repository scripts (including catalog/ETL and unrelated schema changes) require separate scope review and must not be run as part of this workflow by filename alone.

### Required evidence before release

1. Identify the actual deployment engine/version and obtain a dated, verified backup from its owner; confirm restore success and record table/row counts before changes.
2. Restore into an isolated instance matching that engine/version. Capture schema and data invariants for adverts, shares, offers, applications, placements, histories, and notifications.
3. Apply the ordered migration set above; apply it a second time to verify repeatability. Compare existing row counts and representative records, then validate columns, indexes, nullability, keys, and application startup against the migrated copy.
4. Run the automated suite/build and a supervised browser flow on the restored copy. Verify fanout queue drain/retry and the application-to-placement/supervisor milestones.
5. Prepare a deployment log, backup/restore verification, monitoring window, and migration-specific forward-fix/rollback instructions. Because these migrations include DDL, rollback may require restoring the pre-change backup rather than issuing inverse `ALTER` statements.
6. After deployment is explicitly scheduled by the system owner, run post-migration invariant queries and smoke checks. Record evidence and actual target engine before marking Step 10 complete.

Local verification now passes: all 663 backend tests across 74 suites; all 225 frontend tests across 35 suites; and the optimized frontend build. Spring Boot started against the migrated local MariaDB with Hibernate validation enabled, both with explicit test environment values and from the ignored `backend/.env` alone. The seven opportunity migrations were restored, applied twice on an isolated copy, and applied once to the local Phase 0 MariaDB. The isolated restore copy was shut down and removed. This validates a fresh local MariaDB database, not recovered historical data or Oracle MySQL/production compatibility.

The production target-engine rehearsal, production migration, credential rotation, and post-deployment verification remain open; Step 10 is not complete. The empty Phase 0 database cannot substitute for the lost pre-OS database or a production backup. The private local backup and verified restore now protect the current local database state.

### Step 10 release hardening and exact boundary (2026-12-14)

The MySQL Spring profile now uses `spring.jpa.hibernate.ddl-auto=validate` and disables SQL statement logging. Application startup therefore checks the deployed schema instead of silently issuing Hibernate schema updates; apply reviewed SQL migrations before starting the new application version. The active configuration requires database credentials from environment or an ignored local env file, with no repository fallback password.

The repository contains no deployment manifest/workflow or production database URL. The only reachable database in this session is the isolated development MariaDB 11.8.6 on loopback port `3307`; the MySQL profile/driver alone does not establish that a deployment uses Oracle MySQL or MariaDB. The verified backup and restored-copy rehearsal described above cover the fresh local Phase 0 database only. The earlier OS database is lost, and the tracked `backup.sql` is explicitly not a valid recovery source.

After the app was started to verify the new validation-only profile, its existing first-start seeders populated the previously empty local database. Current sampled counts are 7 users, 50 universities, 3 vacancies, 0 applications, 3 placements, and 0 notification outbox deliveries. A new mode-`0600` local backup at `/home/nuera/.local/share/ims-phase0-mariadb/backups/phase10-post-startup-seed-20261214.sql` (SHA-256 `ae1e0c39e1104fe907200303401a73dcfcdd0082189ff1e329f9e90d74b49cab`) was restored into an isolated temporary schema. The restore had all 37 tables and matching sampled counts; the application then started successfully against that restored copy with `ddl-auto=validate`. The temporary schema and its temporary app-user grant were removed afterward. This is local MariaDB restore evidence, not an Oracle MySQL or production rehearsal.

**Step 10 status: local migration rehearsal, local backup/restore, local migration application, Hibernate schema validation, automated suites, and frontend build are complete. Release to a deployment target is not complete and cannot be truthfully marked complete from this checkout.** No production endpoint, target engine/version, owner-provided backup, deployment credentials, scheduled window, or permission to operate a remote system is configured here. Production credential rotation and post-release checks therefore have no identified target. When the deployment owner supplies the target engine/version and a verified restorable backup, repeat the recorded migration order on a matching isolated restore, capture pre/post invariants, schedule the migration, apply the SQL, start with schema validation, and record smoke/rollback evidence before closing Step 10.

## Where work stopped

The latest committed feature checkpoint is `a3fadc9` (`Complete placement handoff and notification outbox`), following Step 8 commit `2ebcbe8` and Step 7 checkpoint `fc13261`. Local Step 10 work and evidence are recorded above. The remaining Step 10 work is specifically a deployment-owner task: identify the real target engine/version and endpoint, provide and restore-test its backup, rotate deployed credentials, schedule/apply migrations, and capture post-deployment evidence. Until those target details and access exist, production release remains open.

## Next work: documented ten-step end-to-end plan

The full execution plan is now documented in [OPPORTUNITY-END-TO-END-BLUEPRINT.md](OPPORTUNITY-END-TO-END-BLUEPRINT.md#the-ten-implementation-steps). It defines each step's purpose, implementation scope, prerequisites, and evidence required for completion:

1. Close legacy advert write bypasses.
2. Complete advert evidence and company/super-admin management surfaces.
3. Publish centrally to participating universities and matching students together, with university-local suppression.
4. Finish university-owned advert publishing.
5. Add private student referrals and university review.
6. Provide complete advert detail and enforce eligibility at read and application time.
7. Build persisted application packets, document handling, review, and status history.
8. Enforce capacity, deadline, and closure rules.
9. Complete placement handoff and reliable, retryable notification delivery.
10. Rehearse and release MySQL migrations with backup and recovery steps.

Phase 0 in the blueprint is a prerequisite decision and baseline gate, not an extra implementation step. It records working defaults for participating universities, university permissions, reviewer ownership, required application materials, eligibility semantics, slot meaning, deadline handling, and notifications. These are planning defaults derived from the user's product brief; implementation must enforce them and must not treat them as existing runtime behavior.

### Phase 0 progress

The local Phase 0 gates are complete. An isolated MariaDB 11.8.6 instance runs on loopback port `3307`, with empty database `internshipmanagementsystem_db`. The repository's 22-table `backend/schema.sql` was used as the initial DDL; the three opportunity/application/linkage migrations were applied twice, then a one-off Hibernate schema update reconciled the database to the current mappings. Hibernate validation passed for all 33 entity classes, with a 33/33 table-name match and no missing or extra mapped tables. No Spring application startup or account seeder ran, and the database contains no recovered prior records. Working product policy defaults are recorded in the blueprint for Phase 1. This validates the local MariaDB setup, not Oracle MySQL. The tracked `backup.sql` remains an incomplete eight-table legacy dump with `DROP TABLE` statements; do not restore it. If production will use Oracle MySQL, repeat the migration rehearsal there before deployment; also remove tracked credential fallbacks and align production schema naming before release.

### Phase 1 progress

The legacy `/api/vacancies` POST, PUT, and DELETE routes now return HTTP 410 and cannot write or physically delete adverts. Super-admin distribution requires both `PUBLISHED` lifecycle state and `VERIFIED` moderation state. A source scan found no active frontend write caller for these legacy endpoints. Phase 1 is complete. Focused backend verification passed: 54 tests across `VacancyOwnershipTest`, `OpportunityStatusParseTest`, and `OpportunityOfferTest`.

### Phase 2 progress

Advert forms now upload evidence through the existing scoped attachment API. The server permits PDF, DOC, DOCX, PNG, JPG, JPEG, and TXT evidence up to 10 MB per file and checks extension/content-type consistency. External and referred source kinds require a source reference. The super-admin inbox includes external-advert create and management/detail surfaces; the company advert tab includes its own status/detail/edit list, review notes, and evidence. Material changes to a published advert continue through the existing safe re-verification behavior. Focused automated checks and the isolated browser acceptance walkthrough passed; Phase 2 is complete. The live run used in-memory H2 and did not touch the separate local MySQL/MariaDB database.

#### Phase 2 verification and user walkthrough

- Backend focused suites passed: 42 tests across `OpportunityAttachmentScopeTest`, `OpportunityOfferTest`, and `OpportunityReverificationAndHistoryTest` (0 failures/errors/skips). Attachment tests include invalid evidence rejection and role/scope access checks.
- Frontend focused suites passed: 2 suites / 18 tests (`OpportunityForm.test.js`, `OpportunityInbox.test.js`), including manager refresh after an advert is saved and after an evidence-upload failure.
- `npm run build` completed; existing ESLint warnings are in unrelated components.
- Browser walkthrough passed on the running app: super admin created an external advert with source provenance and TXT evidence; the managed list showed its `PUBLISHED` status and evidence. A company submitted an advert with evidence; its `PENDING REVIEW` row and evidence appeared immediately in “My adverts”. Editing a seeded published company advert materially returned it to `PENDING REVIEW`.
- Authorized company attachment metadata and download returned HTTP 200; metadata omitted the storage path and the downloaded bytes matched the uploaded file. A supervisor outside the advert audience received HTTP 404 for attachment list and upload. An unauthenticated managed-list request returned HTTP 401.
- The walkthrough used fresh in-memory H2 on port 18082 and the frontend on port 13000, with evidence stored under `/tmp/ims-phase2-uploads`; the isolated test data disappears when the backend process stops. It did not alter MariaDB or production data.

### Phase 3 progress

Central publication now creates, in one transaction, a paired offer and live university share for every selected university. Each share is immediately eligible for the student feed, scoped to the advert's saved programme/department/year targeting. The service writes offer and share history, notifies each target university's supervisors, sends chunked notifications to matching students, and records audit events. Unknown universities and duplicates are validated for the full batch before writes. The super-admin interface now labels this action “Publish to universities and students.”

University supervisors can see central publications in a separate list and suppress only their university's share. Suppression requires a reason, changes the share to `CLOSED`, retains the actor/time and reason alongside the original publication note, records status history, and uses the existing targeted student withdrawal notification. Other universities' shares and student feeds are unaffected. Existing legacy `OFFERED` rows still use their original accept/decline workflow; they were not rewritten.

Phase 3 was committed as `7c5c47a`. Verification covers multi-university paired publication and history, legacy offer behavior, share close/feed removal, targeted student withdrawal fan-out, and the existing 5,000-student chunking path. This is implemented on the H2 test profile; no MySQL migration or production database change was made. Phase 3 does not implement student application packets/review, automatic vacancy closure when slots fill, student referrals, or retryable notification delivery; those remain later blueprint steps.

### Phase 4 progress — committed as `97f3f30`

University-sourced (R5) adverts now create their university's `SHARED` row, share history, supervisor/student notifications, and audit event in the same transaction as advert creation. A session-scoped `GET /api/opportunities/university/mine` endpoint lists only the caller's university-sourced adverts. The university dashboard's Advertise tab now includes a create form fixed to the university-sourced path, advert list/detail with evidence and history, editing, and reason-required soft suppression using the existing university-local close transition. The source kind stays fixed during edits, and all manager reads and actions derive university scope from the session.

Phase 4 verification passed: the full backend suite ran 645 tests across 71 suites with 0 failures, errors, or skips. Focused verification also passed for `OpportunitySubmissionTest` (24, including immediate share creation and cross-university manager-list isolation), the migration DDL check (17), and feed/share/suppression side effects (35). The frontend production build completed with only existing lint warnings in unrelated components. Verification used the H2 test profile; no local MariaDB/MySQL migration or production database change was made. Phase 4 is committed as `97f3f30`.

### Phase 5 progress — committed as `1a5d959`

Students can submit a referral with title, description, host, location, deadline, source reference, and an optional note. The service derives both submitter and university from the authenticated student profile. Pending referrals are stored separately from vacancies, appear only in the student's own referral list and that university's supervisor queue, and do not enter the student opportunity feed. A university supervisor can approve and publish the referral as a verified university-scoped opportunity in one transaction, or reject it with a required reason. Both verdicts are retained and notify the referring student; approval also uses the existing share history and student publication fan-out. Review is row-locked to prevent concurrent verdicts.

The additive migration is `backend/migration/add_opportunity_referrals.sql`; it has not been applied to MariaDB/MySQL. The full backend H2 suite passed 649 tests in 73 suites with 0 failures, errors, or skips. Focused integration assertions cover identity derivation, student and university isolation, pending feed invisibility, approval publication, rejection retention/notification, foreign-university denial, and duplicate review denial. The full frontend suite passed 219 tests in 31 suites. The production build completed with existing lint warnings in unrelated files. Production database compatibility remains unverified until migration rehearsal.

### Phase 6 progress — in the current working tree

The student advert detail response now contains logistics, dates/duration, responsibilities, expected deliverables, skills, benefits, safety, stipend, contact, application instructions, required documents, and attachment metadata permitted to that viewer. A shared UI detail panel is available from student opportunities, university-owned adverts, central-offer inbox rows, and university proposal rows. University detail is scoped to a university linked to that advert; student detail returns 404 unless there is a live share and the student matches it.

`OpportunityEligibilityService` is applied at student feed/detail, attachment list/download, and application submission. It intersects live university share, advert/share programme and department, school, year, degree level, and deadline. Degree level comes from the student's linked `Programme`. `students` and `student_profiles` have no verified CGPA field, so a non-null `min_cgpa` fails closed: that advert is hidden and cannot be applied for until a trustworthy CGPA source exists.

Phase 6 automated verification passes: full backend suite 654 tests / 73 suites; full frontend suite 221 tests / 32 suites; production build succeeds. Focused tests cover student-safe detail, school/degree targeting, fail-closed CGPA, application eligibility, university detail access, and attachment scopes. Build warnings are in unrelated components. No populated browser walkthrough has been run; the code changes require no new migration, while the existing referral migration remains for the Phase 10 database rehearsal. The UI implementation is functionally complete pending a manual browser acceptance pass.

### Phase 7 progress — implementation and local acceptance complete

The Step 7 work now in the working tree adds advert-specific application questions (one required question per line), persists a snapshot of each prompt and answer, and retains the student's application statement. It adds a separate required-document checklist (one label per line) and does not infer requirements from the older free-text `required_attachments` value; if legacy notes exist without a structured checklist, apply fails with a publisher-action message. Packet submission checks that every listed document is uploaded once, applies the advert-evidence 10 MB/file-type policy, and stores files under generated names. Scoped application responses expose safe document metadata only; authorized company/university reviewers and the applicant can download through an application-scoped endpoint. Company review and the university's external-advert review retain their existing tenant boundaries. Every submission and transition records an application status-history event with actor role and timestamp; rejection requires a reason. Student and reviewer UIs now expose packet contents and application history.

The additive migration is `backend/migration/add_application_packet_workflow.sql`; it has **not** been applied to the project's database. Existing applications receive no invented answers, documents, or history. Automated Step 7 verification passes: `ApplicationLifecycleTest` has 24 passing tests, including multipart persistence, required-field validation, scoped timeline, reviewer transitions, and cross-company document denial; five focused frontend suites pass 50 tests; and `npm run build` succeeds with existing lint warnings in unrelated components. A signed-in browser walkthrough on a disposable H2 instance covered the student packet submission, university review of an external advert, successful downloads of both required files, reviewer status changes, and the student's status notification/history with the rejection reason. A disposable MariaDB 11.8 fixture rehearsal applied the new migration twice; the pre-existing application/status and legacy free-text attachment note remained unchanged, and the new columns/tables were present. This was not a restored copy of the project's database, and MariaDB is not Oracle MySQL. The project database remains untouched; its restored-copy/MySQL migration work belongs to Step 10.

## Verification done in this continuation

- Backend `VacancyVisibilityBaselineTest`: 9 tests passed, including the legacy global/id read denials, own-company scoping, retired status endpoint, and super-admin access.
- Frontend focused suites: 5 suites / 39 tests passed (`AdminDashboard`, `OverviewLanding`, `RoleAnalytics`, `OpportunitiesSection`, `OpportunityInbox`), including a check that a 403 from the super-admin inbox does not hide general admin data. React emitted `act(...)` warnings in `AdminDashboard.test.js`; the assertions passed.
- A source search found no remaining `fetchVacancies` references under `frontend1/ims/src`.
- Backend `ApplicationLifecycleTest` and `PlacementPipelineTest`: 29 tests passed (23 and 6 respectively), including university scoping for external applications, acceptance creating a linked placement, and the student's placement response carrying its safe advert snapshot.
- Frontend `OfferInbox.test.js`: 18 tests passed, including the university application acceptance action and placement handoff notice.
- `git diff --check` passed.

The recorded Phase 5 checks and walkthrough notes are below; Phase 6 has separate verification status.

## End-to-end gaps addressed in the current working tree

### External and university sourced applications

Company-backed applications continue to be reviewed by their owning company. For an advert without a company account, applications are stored with a null `company_id`, routed to supervisors at the applicant's university, and visible only to that university's supervisors (plus admins and the applicant). The university inbox now lists those applications and supports the existing review/shortlist/accept/reject transitions. This is the selected ownership policy for external and university sourced adverts.

### Placement traceability (S8.1)

When an authorized company or the applicant's university accepts an application, the transaction now creates an `OFFERED` placement with the source `vacancy_id`, student, university, and company id when one exists. The university's existing approval action then assigns a supervisor. The student's own placement response includes a safe opportunity snapshot (title, host, dates, work mode, stipend, and deliverables) for the placement card. Existing placements remain valid with null `vacancy_id`; external-host placements also have null `company_id`.

For existing MySQL installations, apply `backend/migration/link_applications_and_placements_to_adverts.sql` after the opportunity and applications migrations. It makes application and placement company ids nullable where needed, adds `placements.vacancy_id`, and creates its index. The H2 dev/test profiles use Hibernate schema generation. The three migrations have been rehearsed on the isolated MariaDB database described above; this is not proof of Oracle MySQL compatibility or that a production database was migrated.

### Relay history and published edits (S8.2)

The D3 policy is implemented in the local working tree: an authorized material edit to a published advert resets it to `PENDING_REVIEW`, clears its verification decision, removes it from the student feed until re-verification, records the state transition, and notifies super-admins. Non-material edits preserve the current publication decision. Re-verifying the updated advert returns it to the student feed.

Opportunity history is available from the advert detail surfaces in the student feed and university offer/submission inbox. The history endpoint scopes advert-level and university relay rows by role and university. Focused tests cover the re-verification/feed cycle, role-scoped history, and history loading/error/empty states.

## Final verification in this continuation

- Full backend suite for Phase 5: 649 tests across 73 suites passed; Phase 6 full backend suite: 654 tests across 73 suites passed, with 0 failures, errors, or skips (`./mvnw -q test`, H2).
- Full frontend suite for Phase 5: 31 suites / 219 tests; Phase 6: 32 suites / 221 tests passed (`CI=true npm test -- --watchAll=false --runInBand`). Existing React Router and `act(...)` warnings were logged; assertions passed.
- Frontend production build completed (`npm run build`); existing lint warnings are in unrelated components.
- The referral flow was covered by MockMvc integration tests and the student form interaction test. No populated browser walkthrough of the new referral flow has been run.
- The earlier browser walkthrough on isolated local dev ports loaded sign-in, authenticated against local H2 dev data, opened `/admin/opportunities`, and confirmed the empty moderation inbox state rendered. The existing application on port 8082 was not stopped or modified by that walkthrough.
- `git diff --check` passed.
- `add_opportunity_referrals.sql` has not been applied or rehearsed against MySQL/MariaDB. No database migration has been claimed as complete.

The startup stall investigation remains pending. The browser walkthrough confirmed a successful local login and admin inbox render; it did not diagnose the separate startup stall reported earlier.

## Runtime and startup diagnosis

The startup stall investigation has not been completed. Prior local observations were that the first frontend compilation was slow on a 2-core machine with high I/O wait; that is an observed resource condition, not proof of the root cause. Finish the opportunity paths above, then capture backend startup logs, frontend compile output, listening ports, and browser/network errors in a controlled run before diagnosing the stall.

## Local state to preserve

Step 8 is committed as `2ebcbe8`. Step 9 changes are in the working tree and are not committed yet. The unrelated untracked `docs/BRANCH_ANALYSIS_PLAN.md` predates this work and remains untouched. The active checkout is `fred`.
