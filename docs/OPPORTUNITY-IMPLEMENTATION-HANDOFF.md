# Opportunity Propagation — Verified Handoff

Checked on 2026-12-12 on branch `fred`.

## Where work stopped

The latest committed checkpoint is `f424289` (`docs(plan): mark S7.2 done, next step S7.3`). The committed plan at `docs/OPPORTUNITY-PROPAGATION-PLAN.md` records S7.2 as the last completed step. It repoints the student feed to the opportunity API. The first planned work after that checkpoint was:

1. S7.3: use the super-admin moderation inbox for the admin advert count.
2. S7.4: close the four unsafe legacy vacancy GETs.
3. S7.5: remove the obsolete frontend `fetchVacancies` service after confirming there are no callers.

Those three changes are now present in the local working tree, but have not been committed. The admin dashboard keeps the moderation request separate from general student/diary loading: a regular `ADMIN` can receive 403 from the super-admin-only inbox without losing the rest of the dashboard.

## Verification done in this continuation

- Backend `VacancyVisibilityBaselineTest`: 9 tests passed, including the legacy global/id read denials, own-company scoping, retired status endpoint, and super-admin access.
- Frontend focused suites: 5 suites / 39 tests passed (`AdminDashboard`, `OverviewLanding`, `RoleAnalytics`, `OpportunitiesSection`, `OpportunityInbox`), including a check that a 403 from the super-admin inbox does not hide general admin data. React emitted `act(...)` warnings in `AdminDashboard.test.js`; the assertions passed.
- A source search found no remaining `fetchVacancies` references under `frontend1/ims/src`.

These are focused checks, not a full backend/frontend gate or a runtime walkthrough.

## Confirmed work still needed before calling the relay complete

### External and university sourced applications

The opportunity plan allows external/university sourced adverts without a `company_id`. The student opportunity feed renders Apply for every feed item. However, `Application.company_id` is non-nullable, `ApplicationService.apply` copies `Vacancy.companyId`, and application notifications/listing assume a company account. Therefore applying to an opportunity with no company record cannot currently complete. Decide who reviews and receives those applications (for example the super admin, the advertising university, or an external application link), then update the schema, authorization, notifications, and UI together. Do not treat a visible feed card as proof that this path works end to end.

### Placement traceability (S8.1)

The local diff has started `Placement.vacancyId` and a repository finder. No placement creation path currently sets that value, no `backend/migration` script adds the nullable `placements.vacancy_id` column, and accepting an application does not create or link a placement. S8.1 remains incomplete. Define whether accepted applications create placements automatically or whether a later placement action links the advert, then implement and verify that exact path. Existing placements must remain valid with a null advert id.

### Relay history and published edits (S8.2)

The local diff adds a scoped history endpoint and an expandable history component in the super-admin inbox. It has not yet been verified across the university and student surfaces, and no focused history endpoint/UI test has been run. The plan's D3 recommendation is to allow material edits but reset verification and remove the advert from live feeds until re-verification; that policy is not implemented by the history work and must be addressed before claiming published adverts are safe to edit.

## Runtime and startup diagnosis

The startup stall investigation has not been completed. Prior local observations were that the first frontend compilation was slow on a 2-core machine with high I/O wait; that is an observed resource condition, not proof of the root cause. Finish the opportunity paths above, then capture backend startup logs, frontend compile output, listening ports, and browser/network errors in a controlled run before diagnosing the stall.

## Local state to preserve

All current changes are uncommitted. The existing untracked `docs/BRANCH_ANALYSIS_PLAN.md` predates this handoff and must be preserved. The active checkout is `fred`; do not switch branches until the local changes have been reviewed or committed.
