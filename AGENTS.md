<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# Multi-Division Employee Timesheet and Work Management System

A centralized web application for tracking employee time and work across multiple divisions, for **PowerInAI**. It connects working hours to divisions, projects, and tasks, and gives Employees, Team Leads, HR, Finance, Management, and Administrators a consistent view of attendance, workload, performance, and labour cost.

| Field | Value |
|---|---|
| Divisions | PowerInAI, PowerInAI Training, Government Projects, Computer Jagat, WesternCF |
| Roles | Super Administrator, Team Lead, Employee, HR Manager, Management/View-Only. **Finance Manager was retired in frontend Phase 10** — HR absorbed it. Super Administrator now has wildcard capability and organization-wide record access, including `finance.cost.view`; HR still receives cost access only through a per-user grant until Backend Phase 14. `finance_manager` remains a legal *stored* value for historical rows. |
| Stack | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Vitest |
| Database | MySQL — **backend milestone only, not yet connected** |
| Business timezone / currency | Asia/Dhaka · BDT |
| Environment | Windows + WAMP, PowerShell. **Not a git repository.** |

---

## 1. Read This First — Document Map

Everything below already exists. Read the relevant one *before* starting work rather than re-deriving it.

| Document | Read it when |
|---|---|
| `project_requirement.md` | You need the authoritative business rule. `REQ-*` requirements and `AC-*` acceptance scenarios. **The source of truth — never contradict it.** |
| `docs/architecture.md` | You need to know how the system is structured and why. Architectural drivers, module boundaries, calculation engine, authorization model, data strategy, open technical decisions. |
| `MEMORY.md` | You want fast orientation: project state, conventions, decision log, what's assumed vs decided. |
| `frontend_milestone.md` | You are doing frontend work. `FE-*` tasks, Phases 0–9, progress table. |
| `backend_milestone.md` | You are doing backend work. `BE-*` tasks, Phases 0–9. Backend Phase 0 is blocked until frontend contracts are stable. |
| `modify_milestone.md` | You are implementing the approved task-based work-logging replacement. Phase 0 is done; follow F1–F4 before B1–B4 and preserve all historical clock records. |
| `organization_hierarchy_milestone.md` | You are changing divisions, departments, employee placements, Team Lead scope, or any workflow/report that depends on reporting lines. Phase 0 is done; F1 is next. |
| `docs/frontend/phase-0/traceability-and-priority.md` | You need a screen's route, roles, requirement ids, or MVP/Phase-2/3/4 label. |
| `docs/frontend/phase-0/information-architecture.md` | You are building navigation, a screen flow, breadcrumbs, deep links, or mobile behavior. Covers all six roles and ten flows. |
| `docs/frontend/phase-0/terminology-and-formats.md` | You are about to display a date, time, duration, money, percentage, status, name, or empty value. **Also lists forbidden wording.** |
| `docs/frontend/phase-0/demo-setup.md` | You need demo accounts, the sample org, or a named time scenario. Demo "today" is pinned to **2026-09-02**. |
| `docs/frontend/phase-1/contrast-audit.md` | You are changing a colour token or need the WCAG results. |
| `docs/frontend/phase-4/verification.md` | You need what Phase 4 delivered and how it was verified. |
| `docs/frontend/phase-5/verification.md` | You need what Phase 5 delivered and how it was verified, including the HR permission boundaries. |
| `docs/frontend/phase-6/verification.md` | You need what Phase 6 delivered and how it was verified, including the money-precision and redaction rules. |
| `docs/frontend/phase-7/verification.md` | You need what Phase 7 delivered and how it was verified, including the runtime feature-flag store and the print rules. |
| `docs/frontend/phase-8/verification.md` | You need the hardening evidence: the four QA gates, the nine defects they found, and the three checks that were wrong and removed. |
| `src/contracts/*.ts` | You are calling or implementing a data operation. Domain types, view models, service interfaces, result shapes, query shapes, feature flags. |

---

## 2. Domain Rules You Must Not Break

Each of these has a natural-looking wrong implementation that passes casual review and corrupts payroll or leaks protected data. Full detail in `project_requirement.md` §3, §5.3, §12.

- **A normal full day is 7 active hours + 1 separate break hour = 8 total.** Both thresholds must be met for "Complete".
- **The break is one recognized value per day.** It is *never* added per work log. This is the single most common misreading of the domain.
- **The standard working week is Sunday through Thursday.** Friday and Saturday are the default weekly holidays; authorized calendar and policy overrides remain effective-dated.
- **Classification:** Missing / Under-time / Complete / Overtime (above 8:00 through **exactly 12:00**, reason required) / Critical (above 12:00, explanation required + Team Lead and HR notification). Two traps: exactly 12:00 is **Overtime**, and Under-time triggers on failing *either* threshold, not both.
- **There is no daily Team Lead approval anywhere in this product.** Team Leads do exception review and correction requests; HR verifies and locks payroll periods. Approval wording is allowed only on WFH requests, leave requests, employee-raised task review, and HR period verification — never on a daily work log. Do not add an approve button, an "awaiting approval" state, or approval language to a timesheet.
- **HR may reduce, but never enlarge, a leave approval.** The original requested range and duration remain immutable. HR or a Super Administrator may approve the full request or one contiguous sub-range inside it; a reduced approval requires a reason. Only approved minutes are consumed and only approved dates affect attendance. Zero days means reject, not a zero-length approval.
- **One general remark type.** Not multiple remark categories.
- **Departments are division-owned; placement belongs to EmployeeDivisionAssignment.** Every new active division assignment selects one active department from that same division. Each department has at most one effective lead at a time; any eligible active employee in the division may be appointed, one employee may lead multiple departments, and the appointment itself grants only department-scoped Team Lead capabilities. Never trust a client-supplied lead or treat the appointment as a company-wide role. Only Super Administrators mutate departments and appointments.
- **New active time comes only from explicit duration-based work logs against eligible In Progress tasks.** A task transition creates no minutes. New logs have no start/end range, so overlap detection does not apply; reject a save that would raise active work above 24:00 for one local date.
- **Completing one's own task requires explicit final time.** The assignee supplies a positive duration and may describe what they finished. The completion form uses the task title in the work-log summary when the description is blank. The work log is saved for the selected work date before the separate completion transition. The date defaults to today in Asia/Dhaka and may be earlier. The transition records the actual completion time. If that save is rejected or the period is locked, the task stays In Progress. A Team Lead or Super Administrator must never record time on somebody else's behalf.
- **Task-screen presentation supersedes the older combined-view wording below:** the only primary views are Workflow board and Rejected. Pending, In Progress and Completed appear once as board columns; Overdue and Upcoming are due-date filters. A rejected review never renders in a workflow column or with a Pending badge.
- **Task workflow has three stored statuses:** Pending, In Progress, Completed. All is a combined view; Rejected is derived from employee-raised-task review state, while Overdue and Upcoming are derived from due dates — none is a stored task status. A rejected review is excluded from Pending and blocks every ordinary status move until the current Team Lead or Super Administrator reopens review with a required audited reason. Pending tasks reject logs, and Completed tasks reject logs until reopened with a required reason.
- **Team Lead capability is additive.** A Team Lead keeps employee self-service, including My Timesheet and personal tasks. A Team Lead self-created task is forced to themselves, has `review_state = not_required`, sends no approval request, and still must move from Pending to In Progress before it accepts work.
- **Historical clock entries are immutable operational history.** Preserve their original ranges and calculation behavior. The B4 production deployment UTC instant is the cutover boundary, based on record creation time rather than work date.
- **Deny by default** for government-project, salary, cost, evaluation, export, attachment, and audit data. Hiding it in the UI is *not* the control. A restricted field is omitted or explicitly marked `Restricted` — never blanked, never zeroed.
- **Super Administrator is full-access now; HR cost access remains pending.** The central policy gives an active Super Administrator every capability and organization-wide record reach, including government, salary, cost, evaluation, export, attachment and audit data. This never bypasses validation, workflow rules, locks, concurrency, retention, audit or immutable history. HR still receives `finance.cost.view` only through a per-user grant (`usr-4001` has it, `usr-4002` does not) until frontend Phase 12 (`FE-1204`) and backend Phase 14 (`BE-1401`, `BE-1402`) cut over together.
- **Durations are integer minutes. Money is a fixed-precision decimal string plus a currency code.** No floating-point hours, no bare numbers for money. `6:59` must never render as `7:00`.
- **Status is never colour alone** — always shape + text + colour.
- Store work-log local date, timezone, integer duration and audit instants; store task-transition instants separately; retain UTC ranges and applied policy version for historical clock entries so verified history stays reproducible.
- **Authorization is applied before aggregation.** Counts, totals, empty groups, search results, file names, and error timings must not reveal records the viewer cannot see. An unauthorized record returns the same not-found response as a nonexistent one.

---

## 3. Code Conventions

### The service boundary is absolute

UI components **never** import fixtures. Pages and feature modules consume data only through the typed interfaces in `src/contracts/services.ts`. This is what lets the MySQL implementation replace mock adapters without redesigning screens — breaking it defeats the entire delivery strategy.

### Results are values, not exceptions

Every operation resolves to `Result<T>` from `src/contracts/results.ts`: success, validation failure (with field-level `guidance`), permission denied, unauthenticated, not found, conflict (including locked-period), or error. Components branch on `status`.

### Authorization lives in the service

A service returns `permission_denied` or omits restricted fields. The UI never decides what a viewer may see.

### The calculation engine is the single implementation

`src/lib/calculation/engine.ts` produces every daily total, classification and
contribution split. The preview, timesheet views, dashboards and later reports
all call it. Never recompute hours anywhere else — not in a component, not in a
service, not in an aggregate.

**A task accepts work only while In Progress and otherwise eligible.** A task an employee raised also accepts no work until their Team Lead approves it.
`taskAcceptsTime` in `src/contracts/domain.ts` is the single predicate; it is
read by `selectableTasks`, by `validation.ts` and by the review service, so the
rule cannot drift between them. This is *not* the approval chain below — one
person endorses a task and it then becomes ordinary work.

Task-transition history and work logs are separate contracts. Pending → In
Progress and In Progress → Completed may carry an optional note; Completed →
In Progress requires a reason; Team Lead-only Pending → Completed requires a
note. Transition timestamps must remain unreachable from the calculation
engine.

Requisition and conveyance share **one** approval chain —
`src/contracts/approval.ts` and `src/services/mock/approval-chain.ts`. A second
copy of the stage machine is how the two silently diverge, and the divergence
shows up as a record reaching a reviewer it should not have. Add a workflow by
extending `Approvable`, never by rewriting the transitions.

`src/lib/client-time.ts` regroups that output by client and is the only place
that happens. Time reaches a client only through its project; work on a
project with no client and work on no project at all share one reported "Not
recorded" bucket, and the split always sums back to the day's active total.
It adds integer minutes; it never derives a duration.

`Client` is now a **first-class record** (`src/contracts/meeting-minutes.ts`,
`REQ-MTG-005`), introduced for Meeting Minutes. The free-text `Project.client`
label is kept readable until every label is mapped, so historical reports
reconcile — do not delete it, and do not treat the two as interchangeable.
Client Panel (frontend Phase 12, backend Phase 14) reads these same regrouped
minutes and reports the unmapped bucket as **Not assigned to a client**; it
must never compute hours of its own.

`src/lib/calculation/validation.ts` holds the work-log rules. Every error it
returns carries a field, a message **and** corrective guidance, because
`REQ-TIME-025` requires all three.

### Mock state the calculation reads lives in the store

Assignments, holidays and payroll periods are held in `src/services/mock/store.ts`, not as fixture constants, because HR mutates them and the daily calculation reads them. Adding an assignment must immediately widen which divisions accept time; verifying a period must immediately lock its dates. That only holds while both sides read the same state — `mockStore.isDateLocked` is the single lock check, and nothing re-derives it.

Department administration itself is now final (`organization_hierarchy_milestone.md` Phase F2): `DepartmentAdministrationService` in `src/contracts/organization-hierarchy.ts`, implemented by `src/services/mock/department-admin.ts` and consumed by `/admin/departments`. The older `AdminService` department operations and `DepartmentAdminView` are **removed** — do not reintroduce them. The database carries the same model from migration `0013` (Phase B1): `departments` with uniqueness on generated normalized name and code **inside a division**, effective-dated `department_lead_assignments` with one open period per department, and `employee_division_assignments.department_id` whose foreign key is the pair `(department_id, division_id)` — so a cross-division placement is unrepresentable, not merely validated. `src/server/organization/departments.ts` owns the locked transactional checks and `department-rules.ts` the decisions themselves. **The legacy `employees.department` and `employee_division_assignments.lead_employee_id` columns are frozen, not removed**: triggers preserve their stored value and the services ignore a submitted lead, because HR, evaluation, notification and task-review routing still reads the latter until Phase B3. Removing them is a later cutover migration, and `npm run db:validate` fails the build if `0013` starts doing it. `npm run db:department-report` prints what the backfill settled and what it refused to guess. **Phase B2 connected the screen to that schema**: `src/server/organization/department-administration.ts` implements the same `DepartmentAdministrationService` contract, reached through the existing `/api/admin` envelope with namespaced methods (`department.catalogue`, …), and `src/services/runtime/department-admin.ts` now returns that adapter rather than the "not available yet" stub — while `src/test/runtime/department-admin.ts` keeps component tests on the mock. **Every rule a person reads lives in `src/lib/department-hierarchy.ts`**, imported by both implementations, so the mock cannot drift from the server; only row-dependent checks (uniqueness, eligibility, overlap) are implemented twice. An effective appointment grants the Team Lead capability set bounded to that department — derived per request in `src/server/authorization/mysql-context.ts`, never written as a role, and never widening `divisionIds`. **Phase B3 moved every workflow onto one resolver**: `src/server/organization/department-authority.ts` answers who leads an employee on a date (`primaryLeadOfEmployee` for a single reviewer, `leadsOfEmployee`, `employeesLedBy`) and `reachesEmployee` is the one reach test reports, notifications and search share — a division-only test silently excludes every department lead. Precedence is **per assignment**: a placed assignment resolves to its department appointment, an unplaced one keeps its frozen legacy lead until Phase V1. Never read `employee_division_assignments.lead_employee_id` for routing again; the mock equivalent is `teamLeadOf` in `src/services/mock/approval-chain.ts`. Department leadership is the default, not a replacement for authority somebody assigned: project manager and membership, an already-assigned evaluation reviewer, HR request overrides and period verification all keep their own, recorded in `docs/backend/organization-hierarchy/phase-b3-verification.md` §4. **Phase F3 finished the frontend side.** Placement is a control on every division assignment form (division-dependent options, a stale department cleared on division change, the effective lead as `readonly` context — never an editable Team Lead field), and `src/features/hr/placement-history.ts` derives placement history: a placement is `current`, `scheduled` or `ended`, and a move between departments inside one division is named as a transfer with its date. Department leadership reaches navigation through `src/features/access/capabilities.ts` — `effectiveRoleKeys` and `navigationRole` add Team Lead *capability* from `departmentLeadScopes` without writing a role, so access appears and disappears with the appointment's own dates. `TeamMemberView.departments` and `TeamLeadScopeView` carry the viewer's own scope, which is what the department selector on `/team` narrows. Two rules to keep: the session must **not** widen a lead's divisions (the mock did, the server never has), and project mutation needs the project's manager or a role that carries project management — `canManageProject` in `src/services/mock/team-lead.ts` — because an appointment grants authority over people, never over a project. The approved model is tracked in `organization_hierarchy_milestone.md`: Department is division-owned, EmployeeDivisionAssignment carries `departmentId`, DepartmentLeadAssignment is effective-dated, and authorization derives bounded lead scopes. Names/codes are unique within a division. Referenced departments are deactivated rather than moved or deleted. Do not extend the primary-department prototype as if it were final.

### Production imports are controlled release operations

`BE-0912` is implemented by `scripts/import-engine.mjs` and
`scripts/db-import.mjs`, backed by migration `0015`. Real owner extracts never
belong in the repository. Run `npm run db:import` only with the dedicated
`DATABASE_MIGRATION_URL`; runtime accounts have read-only access to `import_*`.
Every batch must dry-run, receive the dataset-specific checksum-bound approvals,
and revalidate the target snapshot before an atomic commit. Reruns use
`import_crosswalks`; rollback uses exact `import_mutations` fingerprints and
must refuse a row changed or referenced after commit. The binding mappings and
operations are in `docs/backend/phase-9/be-0911-import-strategy.md` and
`be-0912-verification.md`. Never replace this path with direct production SQL.

### Money arithmetic is exact and centralised

`src/lib/money.ts` is the only place a money value is computed. It works in minor units on `bigint` and rounds half-up once, at the end — never per row. A rate carrying more precision than the currency holds is rejected rather than truncated. Never use `number` for money, and never derive a cost from an already-rounded hours figure.

Cost reaches the UI as `RedactableMoneyView`, whose restricted variant carries **no** value or display string. A viewer without `finance.cost.view` therefore has no money in the view model at all — redaction is a type-level guarantee, not a rendering convention.

### Formatting is centralised

`src/lib/format.ts` is the single implementation of every date, time, duration, money, and percentage rule. Never build one of those strings by hand — a duration rendered two ways is a defect, and a rounded one is a calculation defect. Status presentation lives in `src/lib/status.ts`.

### Styling

The palette is the **PowerInAI brand** (powerinai.com) inverted onto a light
canvas: violet `#6c63ff`, pink `#ff3c7e`, ink `#18192b`. Neither brand colour
clears 4.5:1 on white, so each identity hue is split by job — full strength for
indicators, focus and charts, one step deeper (`#5b52e6`) for anything carrying
a label. Pink never appears on a control or a status, because it reads as the
Critical red. `docs/frontend/phase-1/contrast-audit.md` records the reasoning
and every ratio.

Tailwind v4 with semantic tokens in `@theme` (`src/app/globals.css`). Utilities stay inside typed component wrappers — screens compose `<Button variant="primary">`, not raw utility strings. Build new UI from `src/components/{ui,forms,feedback,data,charts,layout,shell}`; if something is missing, add it *there*, not inline in a feature screen.

> **Tailwind scans source text.** A class built by interpolation (`` `text-${tone}` ``) is never generated and the style silently vanishes. Use an explicit static map — see `src/components/ui/status-indicator.tsx`.

> **The type scale is registered with `tailwind-merge`** in `src/lib/cn.ts`. Without it, `twMerge` reads a custom size class such as `text-body-sm` as a text *colour* and drops the colour class before it — which shipped a 1.07:1 button once. Add any new named `text-*` size to `TYPE_SCALE` there.

Icons come from `lucide-react` only. Never emoji as interface icons.

### Accessibility is not optional

WCAG 2.2 AA. Visible labels, field-level errors, `aria-describedby` wiring (handled by `Field`), focus trapping and restoration in overlays, 24 px minimum effective target size, no page-level horizontal scrolling, reduced-motion support.

---

## 4. Repository Map

```
project_requirement.md          Requirements (REQ-*, AC-*)
frontend_milestone.md           Frontend plan (FE-*)
backend_milestone.md            Backend plan (BE-*)
modify_milestone.md             Task-based replacement plan (MOD-*, MFE-*, MBE-*)
organization_hierarchy_milestone.md Organization hierarchy plan (OH-*)
MEMORY.md                       Project context and decision log
AGENTS.md                       This file (CLAUDE.md imports it)

docs/
  architecture.md               Architecture, drivers, open decisions
  frontend/phase-0/             Traceability, demo setup, IA, terminology
  frontend/phase-1/             Contrast audit

src/
  app/                          Routes; globals.css holds all design tokens
  contracts/                    domain · view-models · services · results ·
                                query · feature-flags
  components/
    ui/                         Button, badge, status, avatar, skeleton,
                                progress, tooltip, misc
    forms/                      Field wrapper, all input controls
    feedback/                   Card, alert, empty state, overlays, toast,
                                tabs/accordion/steps
    data/                       DataTable, filters, pagination
    charts/                     ChartContainer, BarChart, DonutChart
    layout/                     PageHeader, breadcrumbs, grids, sticky bars
    shell/                      Sidebar, top bar, mobile nav, navigation model
  lib/                          cn · format · status · money · use-async
  features/                     access · dashboard · timesheet · tasks ·
                                team-lead · hr · finance · management ·
                                reports · workspace · admin · settings
  services/mock/                auth · organization · timesheet · work ·
                                team-lead · hr · finance · reporting ·
                                workspace · admin · department-admin ·
                                department-store · store
  fixtures/                     index.ts (core dataset) · hr.ts (employees,
                                evaluations, amendments) · finance.ts (rates,
                                billability, payroll periods, exports) ·
                                workspace.ts (notifications, documents,
                                messages, audit events)
  test/                         Vitest setup

scripts/
  contrast-audit.mjs            WCAG gate; parses tokens from globals.css
  responsive-audit.mjs          Playwright gate at 375/768/1024/1440 px
```

---

## 5. Commands

| Command | Notes |
|---|---|
| `npm run dev` | Dev server on :3000. Component showcase at `/showcase`. |
| `npm run verify` | typecheck → lint → contrast audit → tests → production build |
| `npm run typecheck` | Runs `next typegen` first — Next 16 generates the `LayoutProps` global |
| `npm run lint` | ESLint incl. React Compiler rules |
| `npm run test` | Vitest |
| `npm run db:department-report` | Department migration review: what the `0013` backfill settled, what it left for review, and the live counts. Read-only |
| `npm run db:import -- help` | Production import CLI (`BE-0912`): dry-run, approve, commit, status, safe rejections and guarded rollback. Uses `DATABASE_MIGRATION_URL`; never point it at unapproved source files. |
| `npm run audit:contrast` | Requires no server |
| `npm run audit:responsive` | **Requires a dev server already running** |
| `npm run audit:flows` | Phase 2 auth and access flows. **Requires a dev server already running** |
| `npm run audit:flows3` | Phase 3 employee and calculation flows. **Requires a dev server already running** |
| `npm run audit:flows4` | Phase 4 Team Lead flows. **Requires a dev server already running** |
| `npm run audit:flows5` | Phase 5 HR flows. **Requires a dev server already running** |
| `npm run audit:flows6` | Phase 6 Finance and Management flows. **Requires a dev server already running** |
| `npm run audit:flows7` | Phase 7 reporting and supporting-module flows. **Requires a dev server already running** |
| `npm run audit:a11y` | Keyboard, focus, structure, semantics, zoom and reduced motion. **Requires a dev server already running** |
| `npm run audit:stress` | Extreme content at three widths, interaction feedback, type-scale consistency. **Requires a dev server already running** |
| `npm run audit:journeys` | End-to-end role journeys. **Requires a dev server already running** |
| `npm run audit:perf` | DOM size and layout stability. **Requires a dev server already running** |

### Layout constraints belong to the component

Three separate phases found the same defect in a new place: a flex or grid child sizes itself to its content's min-content width unless told not to. `min-w-0` is therefore already on `Card`, the chart `figure`, `DataTable`'s scroll region and the shell's content column — put it on the container, not on the forty call sites. The matching rule for a header row is `flex-wrap` plus `min-w-0` on the actions, never `shrink-0`.

`.table-scroll` is also `position: relative`, because `sr-only` text is absolutely positioned and escapes a static scroll container, stretching the document's scroll width.

### Quality gates are hard

When an audit fails, fix the **token or component** — never lower a threshold, add an exception, or narrow the checked set to make a run pass. The contrast script deliberately parses the real stylesheet instead of holding its own palette copy, so a colour changed without re-checking its pairings fails the build.

React Compiler lint errors (`set-state-in-effect`, render-phase mutation) are real. Fix the pattern; do not suppress the rule.

---

## 6. Current State

| Milestone | Phase | Status |
|---|---|---|
| Frontend | 0 — Product and UX foundation | Done (19/19) |
| Frontend | 1 — Foundation and design system | Done (26/26) |
| Frontend | 2 — Authentication and role-based shell | Done (10/10) |
| Frontend | 3 — Employee core experience | Done (28/28) |
| Frontend | 4 — Team Lead experience | Done (21/21) |
| Frontend | 5 — HR experience | Done (17/17) |
| Frontend | 6 — Finance and Management experience | Done (11/11) |
| Frontend | 7 — Shared reporting and supporting modules | Done (52/52 · requisition, conveyance and employee-raised tasks included) |
| Frontend | 8 — Responsive, accessibility and quality hardening | Done (17/18 · `FE-0825` awaiting visual review) |
| Frontend | 9 — Demo packaging and backend handoff | **Next** (0/14) |
| Frontend | 10 — Role consolidation: Finance into HR | Done (14/14 · requirements amendment now made; its per-user cost decision superseded by Phase 12) |
| Frontend | 11 — Meeting Minutes and AI task generation | In progress (23/26) |
| Frontend | 12 — Client Panel | Pending (0/25) — new milestone; cuts over with backend Phase 14 |
| Backend | 0 — Architecture and delivery foundation | Done (25/25) |
| Backend | 1 — MySQL schema and data foundation | Done (26/26) |
| Backend | 2 — Authentication, authorization, and audit | Done (23/23) |
| Backend | 3 — Organization, projects, and tasks | Done (27/27) |
| Backend | 4 — Timesheet calculation and correction | Done (33/33) |
| Backend | 5 — HR workflows | Done (26/26); browser cutover completed by `BE-0902` |
| Backend | 6 — Reporting, Finance and exports | Done (19/19); browser cutover completed by `BE-0902` |
| Backend | 7 — Notifications, documents, search, and integrations | Done (23/23 · evidence in `docs/backend/phase-7/verification.md`; messaging and integrations ship off behind server module switches) |
| Backend | 8 — Quality, performance, backup, and security hardening | In progress (12/23; code hardening complete, target monitoring/approvals/load/restore drills remain) |
| Backend | 9 — Production readiness and frontend cutover | In progress (7/18 · `BE-0901`–`BE-0905`, `BE-0911`, and `BE-0912` done; `BE-0910` remains `[~]` pending owner source data) |
| Backend | 10 — Requisition | Done (20/20 · migration `0016`, authenticated runtime, shared approval engine and database integration tests) |
| Backend | 11 — Conveyance | Done (22/22 · migration `0017`, shared approval engine, claim-bound Phase 7 receipts, evidence in `docs/backend/phase-11/verification.md`) |
| Backend | 12 — Role consolidation: Finance into HR | Done (11/11 · migration `0018`, reversible audit/reconciliation evidence, historical values preserved; cost remains per-user until Phase 14) |
| Backend | 13 — Meeting Minutes and AI task generation | Pending (0/34) |
| Backend | 14 — Client Panel reporting | Pending (0/23) — new milestone; cuts over with frontend Phase 12 |
| Modify | B1 — Backend schema and data migration | Technical implementation done (9/10); HR rehearsal sign-off pending |
| Organization hierarchy | 0 — Product rules and architecture | Done (10/10) |
| Organization hierarchy | F1 — Frontend contracts and mock model | Done (12/12) |
| Organization hierarchy | F2 — Department administration | Done (11/11) |
| Organization hierarchy | F3 — Employee placement and department lead experience | Done (13/14 · `OH-FE-0314` still requires its dedicated cutover verification) |
| Organization hierarchy | V1 — Cutover and quality gates | **Next** (0/14) |
| Organization hierarchy | B1 — MySQL schema and migration | Done (14/15 · `OH-BE-0115` waits for Phase B3 and HR reconciliation sign-off) |
| Organization hierarchy | B2 — Services, authorization, and audit | Done (16/16 · `/admin/departments` now runs on MySQL) |
| Organization hierarchy | B3 — Workflow and reporting integration | Done (12/14 · `OH-BE-0305` and `OH-BE-0310` wait for Backend Phases 10, 11 and 13) |

Baseline gates before the preliminary hierarchy prototype: contrast 48/48, responsive 268/268, accessibility 217/217, content-stress 63/63, role journeys 41/41, performance 16/16, Phase 2 flows 16/16, Phase 3 flows 18/18, Phase 4 flows 20/20, Phase 5 flows 51/51, Phase 6 flows 40/40, Phase 7 flows 55/55. Modify F3 evidence is in `docs/frontend/modify/phase-f3-verification.md`. Modify B1 now has migration `0011`, guarded recovery, runtime-grant hardening and 7/7 focused database tests; evidence is in `docs/backend/modify/phase-b1-verification.md`. Its technical work is complete, but `MBE-0110` stays `[~]` until HR signs the rehearsal totals. The preliminary hierarchy prototype now type-checks, but it is not completion evidence for the approved per-assignment hierarchy. Complete `OH-FE-0101`–`OH-FE-0112` and rerun every applicable gate before claiming that milestone complete.

Signing in: `/login`, password `Demo1234!` for every demo account, picker on the sign-in page. Auth fixtures (2FA code, reset tokens, lockout) are in `docs/frontend/phase-0/demo-setup.md` §1.1.

**`PLANNED_ROUTES` is empty again.** It held `/meeting-minutes` from `FE-1101`, when Meeting Minutes joined every role's navigation ahead of its screens, until `FE-1120` shipped the last of the four routes; all of `/meeting-minutes`, `/new`, `/[id]` and `/[id]/edit` are now real pages. Their routes, breadcrumbs and deep links are in `docs/frontend/phase-0/information-architecture.md` §3.6. The mechanism stays: register a route in `src/features/access/planned-routes.ts` and `PlannedScreen` (`src/features/access/planned-screen.tsx`) renders it, which is the right answer whenever navigation runs ahead of a screen again.

Several routes serve more than one audience and branch on role rather than denying: `/wfh`, `/leave` and `/evaluations` are HR administration for HR and self-service for everyone else; `/dashboard` resolves to four different screens.

**Feature flags are runtime state**, not a build constant. `src/features/settings/flag-store.ts` is what the layout guard and shell read; `/settings` switches a module on or off and the navigation entry and route follow immediately. `DEMO_FEATURE_FLAGS` is only the default. Four modules — documents, messages, global search, integrations — ship **off**, so a screen that looks missing is usually a flag.

---

## 7. Assumptions, Not Decisions

These read as settled in the deliverable files, but **no stakeholder has confirmed them**. Flag them when a phase starts depending on them; do not silently expand them.

- **Demo accounts and dataset** (`docs/frontend/phase-0/demo-setup.md`) — invented to be internally consistent and to exercise every rule, not supplied by the business.
- **The MVP vs Phase-2 boundary** for attendance, HR reports, and Finance cost tiles — `project_requirement.md` §2.3 doesn't name these; they were read as Phase 2 by association.
- **Stakeholder approval of the component showcase** — the one Phase 1 exit criterion still at `[~]`.

Still owed by the business (`project_requirement.md` §11): authoritative employee list, every employee-division-to-department mapping, department catalogue per division, effective department Team Lead mapping, holiday calendars, schedules, leave balances, initial projects; HR approval of work policies and payroll periods; Finance approval of cost-rate and payroll-export rules.

Backend Phase 0 selected Drizzle/mysql2, Better Auth, Zod, BullMQ/Redis, private Amazon S3, Resend, persistent Node.js 24 LTS containers, and MySQL 8.4 LTS. See `docs/backend/phase-0/technology-decisions.md`; do not silently replace these choices.

---

## 8. How Work Is Run Here

The user drives delivery **one phase at a time** — "Start Phase 2" means complete every task in that phase, not a representative subset.

For organization hierarchy work, follow `organization_hierarchy_milestone.md` in order. Do not mark preliminary primary-department UI/service code complete against the final per-assignment model.

**Task markers.** Exactly one per task: `[ ]` pending, `[~]` in progress, `[x]` done. When status changes, update both the task line *and* the "Current Progress Summary" table at the bottom of the milestone file. Record which deliverable file satisfies which task id.

**Definition of done** (frontend, `frontend_milestone.md` §6): implemented against the typed service boundary; normal/loading/empty/validation/error/denied/success states covered; keyboard, focus, target-size, label, contrast and reduced-motion checked; verified at the relevant responsive widths; uses shared tokens and components with no one-off styling; totals and statuses agree with requirements and fixtures; tests pass with no lint, type-check, or build regression.

**Do not mark a task `[x]` you cannot substantiate.** An exit criterion needing human sign-off stays `[~]` with a note saying why — that is expected and correct, not a failure.

**Verify, don't assert.** Claims about contrast, responsiveness, or passing tests should come from a command that was actually run. Both audit scripts exist because their first runs found real defects that looked fine by inspection.
