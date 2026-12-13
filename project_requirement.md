# Multi-Division Employee Timesheet and Work Management System

## Project Requirements Document

| Document field | Value |
|---|---|
| Version | 1.4 |
| Status | Approved baseline including task-based work logging, Meeting Minutes, and per-division-assignment department hierarchy |
| Amendment approval | Task-based work-logging decisions approved on 14 September 2026; final Division → Department → Team Lead → Employees hierarchy approved on 16 September 2026 |
| Source baseline | Multi-Division Timesheet & Work Management System Feature Requirements, Version 1.0, June 2026; Meeting Minutes to AI Task Generation and Assignment feature brief, September 2026; Recommended Task-Based Timesheet Model, 14 September 2026; organization hierarchy decision and `organization_hierarchy_milestone.md`, 16 September 2026 |
| Product owner | PowerInAI |
| Initial divisions | PowerInAI, PowerInAI Training, Government Projects, Computer Jagat, WesternCF |
| Intended audience | Product owners, designers, developers, QA engineers, operations, HR, Finance, and management |

## 1. Purpose and Objectives

The product is a centralized, responsive web application for tracking employee time and work across multiple divisions. It connects working hours to divisions, projects, and tasks and gives employees, Team Leads, HR, Finance, and management a consistent view of attendance, workload, performance, and labour cost.

The system must:

- Provide one authoritative record of employee time across all divisions.
- Distinguish active work from break time and apply the company's daily working-hour policy consistently.
- Relate time to measurable work through projects, tasks, descriptions, and completed-work details.
- Support Work From Home (WFH), leave, attendance, evaluations, reports, and controlled financial analysis.
- Preserve historical and audit information while enforcing role-, division-, and project-based access.
- Represent each division's departments, effective department leadership, and employee placement without collapsing multi-division assignments into one global department.
- Let every active user role access authorized meeting minutes and optionally turn meeting decisions into traceable tasks with AI assistance.
- Deliver a focused operational product before adding broad collaboration and AI capabilities.

### 1.1 Success Measures

- Employees can record a complete day as duration-based work logs against authorized tasks in one or more divisions.
- Team Leads can identify missing, unusual, incomplete, under-time, and overtime records without a daily approval queue.
- HR can verify each payroll period and produce reliable attendance and evaluation information.
- Finance can report verified hours and authorized cost information by employee, division, project, and payroll period.
- Management can understand planned allocation versus actual contribution.
- Every sensitive view, change, override, verification, and export is permission-controlled and auditable.

## 2. Scope and Delivery Boundaries

### 2.1 Full Product Scope

The full product vision includes identity and access, employee and division administration, projects and tasks, timesheets, WFH, leave and attendance, dashboards, evaluations, reporting, client hours and labour-cost analysis, workload planning, notifications, documents, lightweight communication, search, integrations, and advanced automation.

### 2.2 MVP Scope

The MVP must include:

- Secure login, roles, permissions, the five initial divisions, division-owned departments, effective department leads, employee profiles, and multi-division assignments with per-assignment departments.
- Projects, basic tasks and status transitions, daily duration-based work logs, copied work logs, active-time and break calculations, validation, and overtime highlighting.
- Work-location recording, including Office and WFH.
- A single general remark model and correction workflow without daily Team Lead approval.
- Employee, Team Lead, HR, and Finance dashboard summaries required for core operations.
- Basic employee-, division-, project-, task-, and period-based reports with Excel, CSV, PDF, and printable output.
- Monthly HR verification and authorized Finance access to verified hours.

### 2.3 Deferred Scope

- Phase 2 must add full leave management, WFH requests, evaluations, workload planning, project costing, Finance reports, notifications, and improved mobile workflows.
- Phase 3 must add messages, document and knowledge areas, announcements, task comments, and advanced search.
- Phase 4 must add AI-generated summaries, forecasting, anomaly detection, natural-language reporting, payroll integration, and accounting integration.
- The Meeting Minutes module and its optional AI task-generation workflow are a planned Phase 4 capability. The original minute must remain useful when AI is disabled, unavailable, or fails.
- A full Slack- or Notion-style collaboration suite, audio/video huddles, and advanced communication channels are outside the current product baseline.

## 3. Terminology and Policies

| Term | Definition |
|---|---|
| Active work | Valid time attributed to a division and, where applicable, a project or task. Breaks are excluded. |
| Break | Non-active time displayed separately from active work. The default is one hour per standard full working day. |
| Daily total | Active work plus the recognized daily break. |
| Normal full day | Exactly 7 active hours plus 1 break hour, totaling 8 scheduled hours. |
| Under-time | A day with an entry where active work is below 7 hours or the daily total is below 8 hours. |
| Overtime | A daily total greater than 8 hours and no more than 12 hours. |
| Critical exception | A daily total greater than 12 hours. |
| Missing timesheet | A required working day with no valid work log or applicable historical clock entry and no approved leave, holiday, or other approved exemption. |
| Verified period | A payroll/reporting period reviewed and locked or explicitly verified by HR. It is not a daily Team Lead approval. |
| Planned allocation | The expected division or project allocation percentage/hours assigned to an employee. |
| Actual contribution | Valid active work recorded in timesheets for a division or project. |
| Department | An administrative unit owned by exactly one division. Department names and codes are unique within that division, and each department has one effective Team Lead at a time. |
| Department lead appointment | An effective-dated appointment that gives an eligible employee Team Lead capabilities only for the appointed department; it is not a company-wide role grant. |
| Work log | An employee-reported duration of active work for one local work date, attributed to an authorized division, project, and task. A work log has no start or end time. |
| Task transition | An append-only record that a task moved between Pending, In Progress, and Completed. Its timestamp records workflow history and never creates active minutes. |
| Historical clock entry | A read-only time entry created before the task-based cutover, retaining its original start/end range and calculation treatment. |
| Actual time | The sum of valid work-log minutes attributed to a task, project, division, employee, or period; it is never a manually maintained total. |
| Estimate variance | Actual time minus estimated time, displayed as a signed duration such as `+1:15` or `-0:30`. |
| General remark | The single remark type used for clarification, correction, work quality, performance, or other review feedback. |
| WFH | Work From Home. |
| Meeting minute | A saved human-authored meeting record associated with a client and project and preserved independently of AI processing. |
| AI-generated task | A task proposal extracted from a meeting minute by AI, validated and assigned by application logic, and linked permanently to its source minute. |
| AI processing status | Not Processed, Pending, Processing, Processed, or Failed; it describes task generation, not the validity of the saved minute. |
| Client | A first-class organization receiving work through one or more linked projects; legacy project client labels remain readable until reviewed migration is complete. |
| Client Panel | The HR and Super Administrator view of employee active hours and internal labour cost grouped by client for a selected verified payroll period. |
| Internal labour cost | Active work minutes multiplied by the effective employee/project cost rate using exact money arithmetic; it excludes breaks, client billing, revenue, invoices, and margin. |
| Unassigned client work | Authorized work attributed to a project without a mapped Client record and reported as **Not assigned to a client** rather than omitted. |

## 4. Stakeholders, Roles, and Access

### 4.1 Role Responsibilities

#### Super Administrator

- `REQ-RBAC-001`: The system must allow a Super Administrator to create, edit, activate, and deactivate divisions.
- `REQ-RBAC-002`: The system must allow a Super Administrator to create, update, activate, and deactivate employees and assign them to one or more divisions.
- An archived employee must appear only in the administrative archive. Operational directories, team and timesheet views, search, report filters, report rows, and report totals must exclude archived employees. Existing work records and audit history must remain stored for retention and traceability.
- `REQ-RBAC-003`: The system must allow a Super Administrator to assign Team Lead, HR Manager, Finance Manager, management/view-only, and administrative roles.
- `REQ-RBAC-004`: The system must allow a Super Administrator to manage permissions, holidays, working-hour policies, overtime rules, integrations, and system settings.
- `REQ-RBAC-005`: The system must give authorized Super Administrators company-wide dashboards, reports, activity logs, and integration administration.
- `REQ-RBAC-025`: The system must grant an active Super Administrator every application capability and organization-wide access to every authorized record and protected field. This authority must not bypass authentication, input validation, workflow-state rules, payroll locks, optimistic concurrency, append-only audit, retention rules, or immutable historical records.
- `REQ-RBAC-021`: The system must allow only Super Administrators to create, view, update, and delete unreferenced departments and to assign each department's Team Lead.
- `REQ-RBAC-023`: The system must allow active Super Administrators to open Client Panel and view authorized employee active hours and internal labour cost.

#### Team Lead

- `REQ-RBAC-006`: The system must limit a Team Lead's operational access to assigned divisions, projects, teams, and employees unless a broader permission is explicitly granted.
- `REQ-RBAC-007`: The system must allow Team Leads to create projects, create and assign team tasks, create self-assigned tasks without approval, maintain their own timesheet, review team timesheets, add general remarks, and request corrections.
- `REQ-RBAC-008`: The system must allow Team Leads to review WFH and leave requests for assigned employees and conduct authorized evaluations.
- `REQ-RBAC-009`: The system must allow Team Leads to generate reports only for their authorized scope.
- `REQ-RBAC-022`: The system must grant department-scoped Team Lead capabilities to an employee while their DepartmentLeadAssignment is effective, without requiring or creating a company-wide Team Lead role, and must remove that future scope when the appointment ends.

#### Employee

- `REQ-RBAC-010`: The system must allow employees to view their assignments, projects, tasks, time, remarks, evaluations, leave, and WFH records.
- `REQ-RBAC-011`: The system must allow employees to create and correct their work logs, move authorized tasks through permitted statuses, provide transition notes and clarifications, request WFH, and apply for leave.
- `REQ-RBAC-012`: The system must prevent employees from viewing another employee's private, evaluation, salary, or cost information unless a separate role grants access.

#### HR Manager

- `REQ-RBAC-013`: The system must allow authorized HR Managers to manage employee profiles, employment status, assignments, holidays, leave, WFH, evaluation periods, and HR reports.
- `REQ-RBAC-014`: The system must allow authorized HR Managers to review company-wide attendance, timesheet exceptions, workload information, and Team Lead remarks.
- `REQ-RBAC-015`: The system must allow HR Managers to verify payroll/reporting periods and make audited WFH or leave overrides.
- `REQ-RBAC-024`: The system must allow active HR Managers to open Client Panel and view authorized employee active hours and internal labour cost.

#### Finance Manager

- `REQ-RBAC-016`: The system must allow authorized Finance Managers to view verified hours, overtime, project hours, division hours, billable status, and payroll-period summaries.
- `REQ-RBAC-017`: The system must grant `finance.cost.view` through the active HR Manager and Super Administrator roles, giving those roles access to authorized salary, cost-rate, budget, labour-cost, and protected financial views. Other active roles must receive no financial access unless a separate explicit permission grants it. Historical `finance_manager` values must remain readable but not assignable.
- `REQ-RBAC-018`: The system must allow Finance Managers to export authorized financial and payroll-ready reports.

#### Management or View-Only User

- `REQ-RBAC-019`: The system must allow a management/view-only user to view only explicitly authorized dashboards, summaries, progress, and reports.
- `REQ-RBAC-020`: The system must prevent a view-only user from creating, editing, approving, verifying, or deleting operational records.

### 4.2 Access-Control Matrix

Legend: **M** = manage, **O** = own records, **A** = assigned scope, **V** = view only when authorized, **F** = separately granted financial permission for roles other than HR or Super Administrator, **-** = no default access.

The **Team Lead** column applies both to users with an authorized global Team Lead role and to employees holding an effective department-lead appointment; appointment-derived access is limited to the appointed departments.

| Capability | Super Admin | Team Lead | Employee | HR | Finance | Management |
|---|---:|---:|---:|---:|---:|---:|
| Divisions, departments, and system policy | M | V | V | V | V | V |
| Employee profiles/assignments | M | A/V | O/V | M | V | V |
| Projects and tasks | M | A/M | O/A | V | V | V |
| Timesheet entry | M | A/V | O/M | V | V/verified | V |
| Remarks/correction requests | M | A/M | O/respond | V | V | V |
| WFH and leave decisions | M | A/M | O/request | M/override | V | V |
| Evaluations | M | A/M | O/self | M | - | V |
| Cost and salary data | V | - | - | V | F | F |
| Period verification | M | - | - | M | V | V |
| Reports/exports | M | A | O | M | F | V |
| Audit logs | M | A/V | O/V | V | F/V | - |
| Meeting minutes | M | A/M | V | M | V | V |

Meeting Minutes must be present for every active authenticated role. Record visibility must still follow client, project, division, government-project, and explicit permission scope. Employee and Management/View-Only users may search and view authorized minutes but may not create, edit, archive, retry processing, or generate tasks. Team Lead, HR, and Super Administrator may create minutes; edit, archive, retry, and AI actions are limited to the creator or an explicitly authorized administrator.

## 5. Functional Requirements

### 5.1 Employee and Division Management

- `REQ-ORG-001`: The system must seed PowerInAI, PowerInAI Training, Government Projects, Computer Jagat, and WesternCF as the initial divisions while allowing authorized administrators to configure divisions later.
- `REQ-ORG-002`: The system must store employee ID, full name, profile photo, designation, employment type, joining date, status, contact details, and office location.
- `REQ-ORG-003`: The system must store each employee's primary and additional division assignments, skills, active projects, standard daily hours, standard weekly hours, and normal work mode.
- `REQ-ORG-004`: The system must support Office, WFH, Hybrid, Field Work, Official Travel, Training, and Client Location as employee work modes.
- `REQ-ORG-005`: The system must allow an employee to have multiple concurrent division assignments.
- `REQ-ORG-006`: Each division assignment must store division, department, employee role in the division, allocation percentage, expected weekly hours, start date, end date, and active status.
- `REQ-ORG-007`: The system must retain historical assignment periods and must prevent destructive deletion when an assignment or employee is referenced by operational records.
- `REQ-ORG-008`: The system must support dated temporary assignments for events, campaigns, government work, training, client projects, content creation, emergency support, and implementation work.
- `REQ-ORG-009`: Every temporary assignment must have a start date and end date and must become unavailable for new work logs outside that range.
- `REQ-ORG-010`: The system must validate allocation percentages and visibly warn when an employee's concurrent planned allocation differs from 100 percent.
- `REQ-ORG-011`: Each department must belong to exactly one division, and a division must support zero or more independently managed departments.
- `REQ-ORG-012`: Department names and department codes must be unique within their owning division; the same name or code may be used by another division.
- `REQ-ORG-013`: Each department must have no more than one effective Team Lead at a time; an eligible lead must be an active employee with an effective assignment to the same division and does not need a pre-existing global Team Lead role.
- `REQ-ORG-014`: When an authorized administrator creates or edits an employee-division assignment, the system must show only active departments belonging to that assignment's division and must clear an incompatible selection when the division changes.
- `REQ-ORG-015`: Selecting an assignment's department must derive the effective department Team Lead; the client must not be able to substitute another Team Lead in the same placement operation.
- `REQ-ORG-016`: A referenced department must retain its division and historical identity and must not be physically deleted; authorized administrators must deactivate it to prevent new placements while preserving existing history.
- `REQ-ORG-017`: Department Team Lead scope must govern access to employees, requests, tasks, and timesheet exceptions in that department, subject to any narrower record restriction or explicitly broader permission.
- `REQ-ORG-018`: Every new active employee-division assignment must reference exactly one active department belonging to the same division; migration exceptions must be reported and resolved before cutover.
- `REQ-ORG-019`: One employee may hold effective Team Lead appointments for multiple departments, including across divisions in which that employee has effective assignments.
- `REQ-ORG-020`: Employee placement and department leadership must be effective-dated so historical membership, responsibility, and authorization can be reconstructed without rewriting past records.
- `REQ-ORG-021`: Every active authenticated user must be able to edit their own permitted profile fields, including full name, email, phone, normal work mode, and interface preferences; employee ID, role, designation, division assignments, employment status, and permissions must remain controlled by authorized HR or Super Administrators.

### 5.2 Projects and Tasks

- `REQ-WORK-001`: The system must associate each project with exactly one division and store its name, code, manager, team members, client/stakeholder, dates, priority, description, estimated hours, budget, completion percentage, documents, attachments, and notes.
- `REQ-WORK-002`: The system must calculate actual project hours from valid work logs and applicable historical clock entries rather than manually maintained totals.
- `REQ-WORK-003`: The system must store task title, division, project, assignee, supporting members, creator, priority, dates, estimate, description, checklist, attachments, and status.
- `REQ-WORK-004`: Task status must support Pending, In Progress, and Completed.
- `REQ-WORK-005`: Employees must be able to record time directly against an authorized task.
- `REQ-WORK-006`: A task view must show estimated and actual time, assigned employee, division, dated work entries, completed-work details, due date, and overdue state.
- `REQ-WORK-007`: The system must derive task actual time from valid linked work logs and applicable historical clock entries.
- `REQ-WORK-008`: The system must prevent new time from being recorded against an inactive project, completed/closed project that disallows time, or unauthorized task.
- `REQ-WORK-009`: Project and task attachments must inherit division-, project-, and role-based access controls.
- `REQ-WORK-010`: Task workflow status must allow Pending to In Progress, In Progress to Completed, and Completed to In Progress; reopening a Completed task must require a reason and preserve the original completion event.
- `REQ-WORK-011`: A Team Lead may move a Pending task directly to Completed only with a required note. For their own assigned task, the system must record its positive estimate as actual work on the current Asia/Dhaka date and save the work log and completion together. If the work log is refused, the task must stay Pending. Completing a teammate's task directly only changes its status. Employees must use the normal Pending to In Progress to Completed path.
- `REQ-WORK-012`: Every task transition must be append-only and must store task, previous status, new status, actor, business-timezone-aware timestamp, note when supplied, and an idempotency key.
- `REQ-WORK-013`: Moving a task between statuses must not create, change, infer, or prove active-work minutes.
- `REQ-WORK-014`: Employees must be able to supply an optional note when starting or completing a task; reopening and a Team Lead's direct Pending-to-Completed transition must require a note.
- `REQ-WORK-015`: Employees must have one Workflow board containing the Pending, In Progress, and Completed columns and one separate Rejected view derived from employee-raised-task review state. Rejected work must never render inside a workflow column or carry a competing Pending badge. Overdue and Upcoming must be due-date filters shared by both views rather than tabs or stored workflow statuses.
- `REQ-WORK-016`: A task must accept standalone work logs only while In Progress. Work logs must be against a task assigned or explicitly available to the employee, approved where employee-raised-task review applies, and attached to an active project and effective division assignment. Direct self-completion follows `REQ-WORK-011`.
- `REQ-WORK-017`: Task actual time and estimate variance must be derived from work logs, must not overwrite the estimate, and must not cap actual time at the estimate.
- `REQ-WORK-018`: The Team Lead task form must include an explicit `Self (me)` assignee option. Selecting it must force the creator and assignee to the authenticated Team Lead, remove supporting members so only that Team Lead can complete or log work against the task, store `review_state = not_required`, send no self-assignment or approval notification, and enter no review queue. The Team Lead can start the task before adding standalone work logs or use direct completion under `REQ-WORK-011`.
- HR Managers must be able to create a task for themselves in an eligible project within an assigned division. The task must start in Pending with `review_state = not_required`, record HR as the creator role, and send no approval request.
- `REQ-WORK-019`: A rejected employee-raised task must remain Pending as its stored task status, appear in the derived Rejected view rather than Pending, accept no work or status transition, and return to `pending_review` only when its current Team Lead or a Super Administrator reopens review with a required reason, optimistic-concurrency check, append-only audit evidence, and a fresh Team Lead notification where the actor is not that lead.
- `REQ-WORK-021`: Manually creating a task, including raising one for review, must require an active category, an active client, a valid start date, and a positive estimate in whole minutes. If supplied, the due date must be on or after the start date. Previously recorded tasks can still be edited with their existing missing values.
- `REQ-WORK-020`: When an assignee completes their own In Progress task, the completion flow must require a positive actual duration and accept an optional completed-work description. The duration field must initially show the task estimate when it is positive and allow the assignee to change it before submitting. If the description is blank, the completion form must use a work-log summary based on the task title. It must default the work date to today in Asia/Dhaka, allow the assignee to select an earlier work date, and save the work log for that date before submitting the separate task transition. The transition must retain its actual completion timestamp. A failed or locked work-log save must leave the task In Progress. A Team Lead or Super Administrator completing another employee's task must not create time on that employee's behalf.

### 5.3 Timesheet Management

- `REQ-TIME-001`: Employees, including employees whose primary role is Team Lead, must have daily, weekly, monthly, calendar, and list views of their own timesheets.
- `REQ-TIME-002`: Authorized Team Leads and HR users must have employee-, division-, project-, and month-based summary views.
- `REQ-TIME-003`: The system must provide focused views for missing timesheets, under-time, overtime, critical exceptions, and WFH work logs.
- `REQ-TIME-004`: A work log must store local work date, employee, division, project, task, positive integer duration minutes, work location, work description, completed work, source, idempotency key, and optional attachment or supporting link.
- `REQ-TIME-005`: New work logs must not store or request a start time or end time. Historical clock entries created before the approved cutover must retain their original ranges and remain readable and reproducible.
- `REQ-TIME-006`: The system must support direct duration-based work logging and copying an earlier work log as a new draft; it must not offer a timer or manual start/end entry for new records.
- `REQ-TIME-007`: A copied work log must use the target date, must not copy verification state, must be visibly identified as a draft, and must be fully revalidated before saving.
- `REQ-TIME-008`: The system must allow multiple append-only work logs for the same authorized task and local work date and must show their task/day total.
- `REQ-TIME-009`: Starting, completing, reopening, assigning, or reassigning a task must not automatically create a work log; logging active work must always be a separate explicit action.
- `REQ-TIME-010`: Work location must support Office, WFH, Hybrid, Field Work, Client Office, Official Travel, and Training Venue.
- `REQ-TIME-011`: The system must aggregate valid active work across every division for the employee's local calendar day while preserving the contribution of each division, project, and task.
- `REQ-TIME-012`: The system must display active work, recognized break, and daily total as separate values.
- `REQ-TIME-013`: The standard daily break must default to one hour and must be editable only by a user with the break-override permission.
- `REQ-TIME-014`: The system must calculate daily total as active work plus recognized break.
- `REQ-TIME-015`: The system must mark a standard day complete only when it has 7 active hours and an 8-hour daily total, subject to an employee's authorized work policy.
- `REQ-TIME-016`: The system must classify no required-day entry as Missing, a populated day below either normal threshold as Under-time, a normal full day as Complete, a total from 8:01 through 12:00 as Overtime, and a total above 12:00 as Critical.
- `REQ-TIME-017`: The system must use accessible text/status indicators in addition to the intended grey/red, yellow, green, orange, and red visual highlighting.
- `REQ-TIME-018`: The system must require an overtime reason whenever the daily total exceeds 8 hours.
- `REQ-TIME-019`: The system must require an explanation and notify the employee's Team Lead and HR whenever the daily total exceeds 12 hours.
- `REQ-TIME-020`: The system must not infer clock ranges or claim overlap detection for duration-only work logs. If exact attendance intervals are required, they must be provided by a separately approved attendance capability and must not be derived from task-transition timestamps.
- `REQ-TIME-021`: The system must prevent duplicate work logs through idempotent submission and must reject a save that would raise the employee's active work above 24 hours for the local work date.
- `REQ-TIME-022`: The system must reject work logs missing a valid division, required task/project relationship, description, completed-work information, or required break information.
- `REQ-TIME-023`: The system must reject a work log against an inactive project or a division to which the employee was not assigned on the work date.
- `REQ-TIME-024`: The system must flag or reject a work log during approved leave according to the leave type and duration and must explain the conflict.
- `REQ-TIME-025`: Every validation response must identify the affected field or work log and state how the user can correct it.
- `REQ-TIME-026`: Saving a daily work log must not require Team Lead approval.
- `REQ-TIME-027`: Changes made after HR verification must require an authorized unlock or amendment workflow and must preserve the before/after values and reason.
- `REQ-TIME-028`: All daily and period calculations must use the configured business timezone. New work logs must belong to one explicit local work date; cross-midnight splitting or attribution applies only to historical clock entries.
- `REQ-TIME-029`: Work-log duration must be stored as integer minutes, entered and displayed as `H:MM`, and must never be calculated from task-transition timestamps.
- `REQ-TIME-030`: The system must derive each day's active work from valid work logs plus preserved historical clock entries applicable to that date, using one authoritative calculation contract.
- `REQ-TIME-031`: Editing or correcting a work log must preserve before/after history, actor, timestamp, and reason where required, and must continue to use the verified-period amendment rules.
- `REQ-TIME-032`: New work-log creation must be idempotent; retrying the same idempotency key must return the original result and must not create additional minutes.
- `REQ-TIME-033`: Team Timesheets Details must open the selected employee's current month in the business timezone. A month and year filter must let the Team Lead review earlier months. Each authorized day must show its date, active work, break, total and status, with a link to daily work logs. The view must distinguish leave, holidays, weekly days off and missing timesheets, and must apply effective Team Lead scope and record restrictions before producing rows and totals.
- `REQ-TIME-034`: HR Managers and Super Administrators must be able to browse daily timesheets for active employees across all divisions, including dates outside configured payroll periods. The view must default to the current business date, support employee-name and inclusive date-range filters, and offer read-only daily work-log details within the viewer's existing permissions. Archived accounts must be excluded. Period verification must remain available separately.

### 5.4 General Remarks and Corrections

- `REQ-RMK-001`: The system must use one general remark type rather than multiple remark categories.
- `REQ-RMK-002`: An authorized Team Lead must be able to relate a remark to an employee and optionally to a timesheet or task.
- `REQ-RMK-003`: A remark must store its author, timestamp, employee, related record, message, correction-request state, and resolution state.
- `REQ-RMK-004`: Employees must be able to view remarks addressed to them and add a clarification response.
- `REQ-RMK-005`: A correction request must identify the record to change and must notify the employee.
- `REQ-RMK-006`: Correcting a record must preserve its change history and must not erase the original remark or employee response.
- `REQ-RMK-007`: Team Leads must be able to review missing, under-time, overtime, critical, incomplete, leave-conflicting, material estimate-variance, and otherwise unusual records without approving every normal daily record.

### 5.5 Work From Home

- `REQ-WFH-001`: Employees must be able to request WFH for a dated full day or half day.
- `REQ-WFH-002`: A WFH request must store request date, WFH date, duration, reason, planned tasks, division, contact availability, and optional required attachment.
- `REQ-WFH-003`: The primary Team Lead must be able to approve, reject, request information, and add a general remark to a WFH request.
- `REQ-WFH-004`: Authorized HR users must be able to oversee and override a WFH decision with a required reason and audit record.
- `REQ-WFH-005`: Employees must be notified of WFH requests, information requests, approval, rejection, and overrides.
- `REQ-WFH-006`: An approved WFH day must not itself create working hours; the employee must record normal work logs, break, division, project/task, and completed work with WFH as the location.
- `REQ-WFH-007`: WFH reporting must provide employee history, WFH-day counts, division summaries, decisions, hours, and completed-work information.

### 5.6 Leave and Attendance

- `REQ-ATT-001`: The system must support annual, sick, casual, unpaid, earned, and half-day leave.
- `REQ-ATT-002`: The attendance model must distinguish Office, WFH, Official Travel, Field Duty, Training Duty, approved leave, absence, holiday, and missing timesheet.
- `REQ-ATT-003`: The holiday calendar must support company-wide holidays, division-specific holidays, and weekly holidays.
- `REQ-ATT-004`: Approved full-day leave and applicable holidays must not appear as missing-timesheet dates.
- `REQ-ATT-005`: Half-day leave must proportionally adjust the employee's required active and scheduled time for that day.
- `REQ-ATT-006`: Team Leads must be the primary leave reviewers for assigned employees, and HR must have an audited oversight and override capability.
- `REQ-ATT-007`: Attendance results must be derived from approved leave/WFH, holidays, employee schedule, work location, and valid timesheets without conflating WFH with leave.
- `REQ-ATT-008`: A Super Administrator must be able to add a positive full-day or half-day entitlement to an active employee's leave balance for a selected active leave type and year. The operation must add to any existing entitlement without changing consumed or reserved leave, require a reason, execute transactionally, and create immutable before/after audit evidence; HR Managers and all other roles must be denied.
- `REQ-ATT-009`: An authorized HR Manager or Super Administrator must be able to approve either the complete leave request or a smaller contiguous date range inside it. A reduced approval must require a reason, preserve the employee's original requested dates and duration, deduct and report only the approved duration, affect attendance only on approved dates, and create immutable before/after audit evidence. The reviewer must never extend the range or approve more leave than the employee requested; a zero-day decision must be recorded as a rejection instead.
- `REQ-ATT-010`: Each active employee must receive 14 days of Casual Leave and 12 days of Sick Leave per calendar year, including employees who join midyear. A new balance starts on January 1 in Asia/Dhaka with no carryover. Existing used and reserved leave, additional entitlements, and prior-year records must remain intact. A leave request spanning two calendar years must be submitted separately for each year.

### 5.7 Dashboards

- `REQ-DASH-001`: The Employee dashboard must show today's active work, break, total, remaining active requirement, total-schedule progress, divisions, active tasks, deadlines, and recent work logs.
- `REQ-DASH-002`: The Employee dashboard must show weekly/monthly totals, overtime, missing dates, recent remarks, WFH requests, leave balance, division contribution, and recently completed tasks.
- `REQ-DASH-003`: The Employee dashboard must provide direct actions to log work, open My Tasks, add completed-work details, request WFH, and apply for leave when those modules are enabled.
- `REQ-DASH-004`: The Team Lead dashboard must show assigned headcount, employees working today, and office/WFH/field/travel/leave status.
- `REQ-DASH-005`: The Team Lead dashboard must identify missing, under-time, overtime, and critical records and summarize division hours, project progress, pending/overdue tasks, recent work logs, requests, workload warnings, and evaluation status.
- `REQ-DASH-006`: The HR dashboard must show total/active employees, division headcount, attendance states, missing timesheets, under-time, overtime, monthly hours, evaluation periods, performance trends, WFH trends, workload concerns, and assignment information.
- `REQ-DASH-007`: The Finance dashboard must show verified employee, division, project, and overtime hours plus authorized labour costs, billable/non-billable hours, payroll summaries, budget variance, and export history.
- `REQ-DASH-008`: Every dashboard metric must respect the viewer's access scope and must link to a filtered detail view where detail access is allowed.
- `REQ-DASH-009`: Dashboard totals must use the same calculation service and policy version as reports and timesheet views.

### 5.8 Employee Evaluation

- `REQ-EVAL-001`: The system must support monthly, quarterly, half-yearly, annual, project-based, and probation evaluation periods.
- `REQ-EVAL-002`: Authorized HR users must be able to create, open, close, and publish evaluation periods and assign eligible employees and reviewers.
- `REQ-EVAL-003`: Evaluations must automatically present required hours, active hours, breaks, overtime, missing timesheets, task results, overdue tasks, completion rate, estimate variance, division/project contribution, WFH days, leave summary, and relevant Team Lead remarks.
- `REQ-EVAL-004`: Team Lead evaluations must support work quality, timeliness, responsibility, communication, teamwork, problem-solving, initiative, documentation, and learning/improvement.
- `REQ-EVAL-005`: Employee self-evaluation must support achievements, completed projects, challenges, skills, training needs, goals, and required support.
- `REQ-EVAL-006`: The default weighted score must use task completion/results 30%, work quality 25%, timeliness 15%, teamwork/communication 10%, responsibility 10%, and learning/initiative 10%.
- `REQ-EVAL-007`: Authorized administrators must be able to version evaluation weighting without changing completed historical evaluations.
- `REQ-EVAL-008`: An evaluation must not use working hours as the sole performance measure and must preserve the greater combined weight of quality, outcomes, responsibility, and results.
- `REQ-EVAL-009`: Employees must see evaluation results only after publication, while authorized HR and reviewers must see status during the evaluation workflow.

### 5.9 Reports and Exports

- `REQ-RPT-001`: The system must provide daily, weekly, and monthly working-hour reports.
- `REQ-RPT-002`: Timesheet reports must support employee-, division-, project-, and task-based grouping and overtime, under-time, missing, critical, and WFH views.
- `REQ-RPT-003`: HR reports must cover attendance, leave, WFH, evaluations, performance history, workload, division assignments, and remarks.
- `REQ-RPT-004`: Finance reports must cover verified employee hours, overtime, project/division labour cost, billable/non-billable time, payroll preparation, and budget versus actuals.
- `REQ-RPT-005`: Report filters must support date/period, employee, division, project, task, Team Lead, employment type, work location, WFH/office state, overtime classification, and record status where applicable.
- `REQ-RPT-006`: Reports must export to Excel, CSV, and PDF and must provide a printable representation.
- `REQ-RPT-007`: Every report and export must respect row-level and field-level permissions, including restrictions on salary, cost, evaluation, and government-project data.
- `REQ-RPT-008`: An export must record requester, timestamp, report type, filters, format, status, and file access/expiry information in the export history.
- `REQ-RPT-009`: Generated reports must show the reporting period, filters, timezone, generation timestamp, and policy version used for calculations.
- `REQ-RPT-010`: Finance-facing hour and cost reports must default to HR-verified periods and must visibly identify unverified information when access to it is explicitly allowed.

### 5.10 Workload Planning

- `REQ-CAP-001`: The system must track each employee's standard weekly capacity, assigned work, actual active work, and remaining capacity.
- `REQ-CAP-002`: Capacity calculations must account for division allocation, project allocation, approved leave, WFH schedule, holidays, and employee working policy.
- `REQ-CAP-003`: The default five-day capacity must be 35 active hours; the five daily one-hour breaks must produce a 40-hour scheduled week but must not be assigned to tasks.
- `REQ-CAP-004`: The system must warn when an employee is overallocated or underallocated against configurable thresholds.
- `REQ-CAP-005`: Authorized Team Leads and HR users must be able to view upcoming deadlines and a team workload calendar for their scope.
- `REQ-CAP-006`: Planned allocation must remain distinct from actual contribution calculated from timesheets.

### 5.11 Notifications

- `REQ-NOT-001`: Employees must receive notifications for missing time, under-time, overtime, new tasks, approaching/overdue deadlines, new remarks, WFH/leave decisions, and published evaluations.
- `REQ-NOT-002`: Team Leads must receive notifications for team overtime, critical time, missing timesheets, WFH/leave requests, overdue tasks, workload warnings, and due evaluations.
- `REQ-NOT-003`: HR must receive notifications for missing monthly records, high overtime, due evaluations, excessive workload, unusual WFH patterns, and incomplete employee information.
- `REQ-NOT-004`: Notifications must link to the authorized related record, record read state, and avoid exposing restricted content in notification text.
- `REQ-NOT-005`: The system must prevent duplicate notifications for the same rule occurrence and must record delivery status for configured channels.

### 5.12 Documents and Knowledge

- `REQ-DOC-001`: The system must support company policies, employee handbooks, division guidelines, procedures, training material, government-project documents, templates, meeting notes, client instructions, and FAQs.
- `REQ-DOC-002`: Each document must store title, owner, division/project scope, version or update timestamp, file/link, description, and access policy.
- `REQ-DOC-003`: Each division must be able to maintain a private document area accessible only to authorized users.
- `REQ-DOC-004`: Government-project documents must be denied by default to users without explicit authorization.
- `REQ-DOC-005`: Document downloads and permission changes must be auditable.

### 5.13 Lightweight Communication

- `REQ-COM-001`: Phase 3 must support division messages, project messages, direct messages, and task comments.
- `REQ-COM-002`: Messages must support attachments, mentions, announcements, and pinned content within the sender's authorized scope.
- `REQ-COM-003`: Message and attachment access must follow division-, project-, participant-, and role-based permissions.
- `REQ-COM-004`: The initial communication module must not be treated as a full Slack replacement and must exclude audio/video huddles and advanced channel administration.

### 5.14 Search

- `REQ-SRCH-001`: The system must provide authorized global search across employees, divisions, projects, tasks, timesheets, remarks, and documents as those modules become available.
- `REQ-SRCH-002`: Search must support date, division, employee, project, status, work location, and file-type filters where applicable.
- `REQ-SRCH-003`: Search results must never reveal the existence, title, snippet, metadata, or attachment of a record the user is not authorized to view.

### 5.15 Integrations and External Interfaces

- `REQ-INT-001`: The integration framework must support Google Calendar and Microsoft Outlook Calendar connectors.
- `REQ-INT-002`: Calendar events may be converted only into duration-based draft work logs and must require employee review and confirmation before saving.
- `REQ-INT-003`: The integration framework must support future Gmail, Microsoft 365, Google Drive, OneDrive, Google Meet, Zoom, Slack, and Jira connections where approved.
- `REQ-INT-004`: The integration framework must support future biometric attendance, payroll, accounting, and HR system connections.
- `REQ-INT-005`: The system must provide versioned REST API and webhook capabilities for authorized integrations and may support automation platforms such as Zapier or Make.
- `REQ-INT-006`: Integrations must use scoped credentials, configurable synchronization, retry handling, idempotency, error logging, and auditable administrative actions.
- `REQ-INT-007`: Single sign-on must be supported as an optional authentication integration.
- `REQ-INT-008`: External data must not bypass the same authorization, validation, verification, and audit rules applied to interactive entry.

### 5.16 Meeting Minutes and AI Task Generation

- `REQ-MTG-001`: The system must provide a Meeting Minutes module for every active authenticated role, subject to record-level client, project, division, government-project, and explicit permission scope.
- `REQ-MTG-002`: The Meeting Minutes list must show title, client, project, creator, created date, whether AI processing was requested, processing status, and only the actions allowed for the current user.
- `REQ-MTG-003`: The list must support search and filters for client, project, processing status, and created-date range without revealing unauthorized records through results, counts, suggestions, or empty groups.
- `REQ-MTG-004`: An authorized creator must provide a title, client, project, and meeting-minute content and may choose whether to generate tasks with AI.
- `REQ-MTG-005`: Project choices must be restricted to active, authorized projects belonging to the selected client. The system must introduce a first-class Client record and a project-to-client relationship while retaining legacy project client labels during migration and historical reads.
- `REQ-MTG-006`: The minute editor must support accessible long-form or rich-text content and must sanitize stored and rendered content against executable or unsafe markup.
- `REQ-MTG-007`: The system must commit the original meeting minute before checking or dispatching AI processing. Failure to enqueue or process AI must never roll back, delete, or corrupt the original minute.
- `REQ-MTG-008`: When AI processing is not requested, the system must set status to Not Processed, store no AI response or processed timestamp, dispatch no AI job, and keep the minute available normally.
- `REQ-MTG-009`: When AI processing is requested, the system must set status to Pending and dispatch an idempotent background job without blocking the successful form response.
- `REQ-MTG-010`: The worker must change the status to Processing and ask the configured AI provider to extract a meeting summary, decisions, and proposed tasks containing title, description, normalized priority, optional due date, optional explicitly mentioned assignee name, optional department, optional role, and dependencies.
- `REQ-MTG-011`: The server must validate AI output against a versioned structured schema, require a task array, normalize allowed priorities, validate dates, remove empty or invalid items, and prevent duplicate tasks before persistence.
- `REQ-MTG-012`: AI output must be treated as untrusted input and must not supply trusted employee IDs, permissions, project scope, task status, or final authorization decisions.
- `REQ-MTG-013`: The application must match each valid task using authorized current data in this order: a valid explicitly mentioned employee, then project membership, department, role, availability, current workload, and active status. The matching method and inputs must be explainable and versioned.
- `REQ-MTG-014`: If no eligible person meets the approved match threshold, the task must be created unassigned rather than assigned to an unsuitable person.
- `REQ-MTG-015`: Every generated task must inherit the minute's client and project context, link to the source meeting minute, start with Todo status, record source as Meeting Minute AI, and identify the system as generator while retaining the human minute creator for accountability.
- `REQ-MTG-016`: The detail view must show the minute, creator, date, AI choice, processing status, processed time, authorized AI summary and decisions, and linked generated tasks with assignee, priority, due date, status, and an Open Task action.
- `REQ-MTG-017`: On provider, schema, matching, or persistence failure, the system must set status to Failed, preserve the original minute, store a safe user-facing error, retain protected diagnostics, and allow an authorized idempotent retry.
- `REQ-MTG-018`: A meeting minute referenced by a generated task, AI run, audit event, or other operational record must not be physically deleted. Delete must archive or deactivate it; audited hard deletion is limited to unreferenced records under retention policy.
- `REQ-MTG-019`: Raw AI responses, prompts, processing errors, match scores, and diagnostic metadata must be protected as sensitive operational data, excluded from ordinary list/search responses, retention-controlled, and available only to explicitly authorized support or audit users.
- `REQ-MTG-020`: Creation, editing, archival, AI request, queue dispatch, processing start, success, failure, retry, task creation, automatic assignment, reassignment, and protected diagnostic access must be audited with actor or system identity, correlation ID, timestamps, source record, and relevant before/after state.
- `REQ-MTG-021`: AI-created tasks must obey every existing task, project, assignment, workload, notification, authorization, and time-entry rule; AI origin must never bypass employee-raised-task review rules where those rules apply.
- `REQ-MTG-022`: The system must notify the minute creator when processing succeeds or fails and notify an assigned employee of each new task without exposing minute content outside the recipient's authorized scope.
- `REQ-MTG-023`: Concurrent saves, duplicate queue delivery, retry, and worker restart must not create duplicate AI runs or duplicate generated tasks. Each processing attempt must be independently identifiable and safely resumable.
- `REQ-MTG-024`: The list, form, details, AI statuses, retry feedback, and task links must be fully responsive, keyboard accessible, understandable without color alone, and cover loading, empty, validation, processing, success, failure, and denied states.

### 5.17 Client Panel

- `REQ-CLIENT-001`: The system must provide a **Client Panel** at `/clients` and must allow access only to active HR Managers and Super Administrators.
- `REQ-CLIENT-002`: The Client Panel must default to the latest HR-verified payroll period and must show a clear empty state rather than silently using unverified data when no verified period exists.
- `REQ-CLIENT-003`: The Client Panel must display one row for each authorized Client and Employee pair with Client, Employee, Active Hours, and Internal Labour Cost columns.
- `REQ-CLIENT-004`: Client active hours must use only authoritative active work minutes attributed through projects; recognized breaks, task-transition timestamps, client billing, revenue, invoices, and margin must not contribute.
- `REQ-CLIENT-005`: Internal labour cost must use the effective employee/project cost rate for each contributing work period, exact fixed-precision money arithmetic in BDT, and one final rounding step for each reported aggregate.
- `REQ-CLIENT-006`: Work whose project has no mapped Client record must remain in authorized totals and must appear under **Not assigned to a client** rather than being dropped or merged with a named Client.
- `REQ-CLIENT-007`: The panel must support payroll-period, Client, and Employee filters, removable applied-filter indicators, clear-all, authorized sorting, and pagination while preserving filter state in the URL.
- `REQ-CLIENT-008`: Summary totals, table rows, pages, counts, empty groups, and filter options must be computed only after role, record, government-project, and other applicable authorization has been applied.
- `REQ-CLIENT-009`: The panel and its Excel, CSV, PDF, and printable outputs must reconcile with authoritative hour and labour-cost reports for identical filters and must include period, filters, timezone, generation timestamp, currency, and policy version.
- `REQ-CLIENT-010`: Exports must use the existing protected export workflow, record export history, enforce the same authorization as the screen, and prevent unauthorized rows, totals, filenames, or metadata from being inferred.

### 5.18 Requisitions

- `REQ-REQ-001`: The system must allow only an active Employee or an employee with effective Team Lead capability to submit an In-house or New requisition; every other role must be rejected by the service even if it calls the API directly.
- `REQ-REQ-002`: Every requisition must store its submitter, submitter role at submission, type, item, purpose, urgency, exact approximate amount and currency, model, approval stage, outcome, UTC submission instant, Asia/Dhaka local date and timezone, and audit identity.
- `REQ-REQ-003`: An In-house requisition must require a last recover date and model; a New requisition must require a model and must not persist an in-house detail row. The database and service must prevent mixed detail variants.
- `REQ-REQ-004`: Approximate amount must be stored as a non-negative fixed-precision decimal and currency code and must never be parsed, calculated, stored, or aggregated using floating-point money arithmetic.
- `REQ-REQ-005`: An Employee submission must first reach the effective Team Lead of the employee's primary placement. A Team Lead's own submission must skip Team Lead review and reach the parallel-review stage directly.
- `REQ-REQ-006`: Team Lead approval must advance an Employee requisition to parallel review. Team Lead rejection must end it as Rejected and must include a reason.
- `REQ-REQ-007`: Current parallel review must require separate approvals from HR and the Super Administrator. Either reviewer may reject with a reason. Historical Finance Manager review rows must remain readable but no new Finance Manager decision may be assigned.
- `REQ-REQ-008`: A requisition must become Approved only after every currently required parallel reviewer approves; a rejection at any stage must immediately end it as Rejected.
- `REQ-REQ-009`: The submitter must be able to withdraw an undecided requisition. A decided or withdrawn requisition must not be reopened or receive another decision.
- `REQ-REQ-010`: Team Lead reassignment or deactivation must reroute an open Team Lead-stage requisition to the new effective lead; if no effective lead remains, the system must audibly escalate it to parallel review so it cannot become unreviewable.
- `REQ-REQ-011`: Visibility must be applied before rows, counts, queues, search results, or notifications are produced: the submitter may see the record, its assigned Team Lead may see it, and HR/Super Administrator reviewers may see it only after it reaches their stage.
- `REQ-REQ-012`: An unauthorized requisition identifier must return the same not-found response as a nonexistent identifier and must reveal no item, amount, submitter, stage, count, or timing distinction.
- `REQ-REQ-013`: Reviewer decisions must be transactionally serialized and append-only, with at most one decision per required reviewer role; retries or concurrent decisions must return a defined conflict rather than duplicate or overwrite evidence.
- `REQ-REQ-014`: Submission, rerouting or no-lead escalation, every decision, withdrawal, and any future amount change must be audited with actor or system identity, role where applicable, reason, correlation identifier, and protected before/after state. Submitted amounts are immutable in the current workflow.
- `REQ-REQ-015`: Employee submission must notify the effective Team Lead; reaching parallel review must notify HR and Super Administrators; a final decision must notify the submitter. Notifications must use deduplicated, fixed safe templates and must pass live record authorization before creation.

### 5.19 Conveyance Claims

- `REQ-CONV-001`: The system must allow only an active Employee or an employee with effective Team Lead capability to submit a conveyance claim; the service must reject every other role even through a direct API request.
- `REQ-CONV-002`: A claim must store the submitter and their role at submission, business, client, visited instant, travel mode, exact non-negative BDT amount, workflow stage and outcome, server-assigned submission instant, business-local date and timezone, and audit identity.
- `REQ-CONV-003`: The server must derive the submission instant and must not accept it from the client. The visited date and time must form one Asia/Dhaka instant and must not be in the future.
- `REQ-CONV-004`: Amounts must be fixed-precision decimal money with a currency code and must never use floating-point arithmetic. Travel mode must be Self, Uber, or Other; Other must require a description, while the other modes must persist no description.
- `REQ-CONV-005`: Conveyance must use the same approval component and routing rules as requisition: an Employee first reaches their effective Team Lead, a Team Lead's own claim skips that stage, and the parallel stage requires separate HR and Super Administrator approvals.
- `REQ-CONV-006`: Any reviewer may reject with a required reason, rejection must be terminal, approval must require every current reviewer, and the submitter must be able to withdraw only while the claim is undecided.
- `REQ-CONV-007`: An optional receipt must use the protected Phase 7 file pipeline, including allowlisted type and size validation, integrity metadata, malware scanning, private storage, and authorized streamed or short-lived download.
- `REQ-CONV-008`: Receipt state must distinguish absent, uploading or scanning, rejected, and clean. A failed receipt upload must not silently appear attached, and a bound receipt must be immutable after submission in the current workflow.
- `REQ-CONV-009`: Receipt visibility must be identical to claim visibility and checked at download time. Guessing either a claim or attachment identifier must return the same not-found response as a nonexistent record and must disclose no metadata or timing distinction.
- `REQ-CONV-010`: Authorization must be applied before claim lists, queue counts, notifications, or future totals. A claim is visible only to its submitter, its effective assigned Team Lead while applicable, and the HR/Super Administrator reviewers after it reaches them.
- `REQ-CONV-011`: Reviewer decisions must be append-only, transactionally serialized, and unique per reviewer role. Open claims must reroute to a replacement effective Team Lead or audibly escalate to parallel review when no lead remains.
- `REQ-CONV-012`: Submission, rerouting, no-lead escalation, each decision, withdrawal, receipt binding, receipt download, and any future amount change must create protected audit evidence with actor or system identity, reason where applicable, and before/after state.
- `REQ-CONV-013`: Notifications must use deduplicated safe templates and live authorization. They must not include the business name, client, amount, receipt metadata, or another field that the recipient has not yet been authorized to read.

### 5.20 Clients Directory

- `REQ-CLIENT-DIR-001`: The **Clients** sidebar menu at `/client-directory` must let Super Administrators, HR Managers, and Team Leads list, add, rename, archive, and restore clients. Employees must have read-only access to active clients.
- `REQ-CLIENT-DIR-002`: Client names must be unique across active and archived records. The system must ignore case and normalize whitespace before accepting a new name.
- `REQ-CLIENT-DIR-003`: Create Task, Edit Task, and Raise a Task must provide an optional, searchable Select2 client field. New selections must reference an active client. Archiving must preserve existing task links.
- `REQ-CLIENT-DIR-004`: Client directory changes must be audited. The directory and task references must preserve the separate Client Panel reporting rules in §5.17.

## 6. Core Workflows

### 6.1 Employee Time Workflow

1. The employee must authenticate and see authorized assignments and tasks.
2. The employee must move an authorized Pending task to In Progress, optionally recording a transition note; this status change must not create active time.
3. The employee must choose Log Work and enter the local work date, task, duration in `H:MM`, division/project attribution, work location, description, and completed-work details.
4. The system must validate authorization, task availability and status, effective assignments, date, duration, daily cap, duplicate submission, leave conflicts, and required fields.
5. The system must calculate active work, break, daily total, remaining time, and daily status across all divisions.
6. The employee must provide an overtime reason when required and save the work log without daily Team Lead approval.
7. When work is finished, the employee must optionally log the final duration, then move the task from In Progress to Completed with an optional note; completion itself must add no minutes.
8. If work resumes, the employee must reopen the task to In Progress with a required reason before adding another work log.
9. If a Team Lead requests correction, the employee must amend the work log or provide clarification; the audit history must remain intact.

### 6.2 Team Lead Review Workflow

1. The Team Lead must see summaries and exceptions for assigned employees.
2. The Team Lead must inspect missing, under-time, overtime, critical, completed-work, task, workload, and material estimate-variance information.
3. The Team Lead must add a general remark and correction request when clarification is needed.
4. The Team Lead must review assigned WFH and leave requests.
5. The Team Lead must use verified operational information in periodic evaluations.

### 6.3 HR Verification Workflow

1. HR must select a reporting/payroll period and review employee time, attendance, leave, WFH, exceptions, and unresolved corrections.
2. HR must resolve or record authorized exceptions before verification.
3. HR must verify the period, causing its included records and calculation-policy version to be fixed for reporting.
4. Post-verification changes must use an audited unlock or amendment process.
5. HR must provide verified data to Finance and generate attendance and evaluation reports.

### 6.4 Finance Workflow

1. Finance must select a verified period within its permission scope.
2. Finance must review employee, overtime, division, project, billable, and non-billable hours.
3. Where authorized, Finance must apply protected cost rates and budgets to produce labour-cost and variance reports.
4. Finance must generate payroll-ready and financial exports, which the system must audit.

### 6.5 WFH and Leave Workflow

1. An employee must submit a dated request with the required details.
2. The Team Lead must approve, reject, or request more information.
3. HR must be able to exercise an audited override.
4. The system must notify the employee and update attendance expectations.
5. Approved WFH must still require a timesheet; approved leave must adjust or remove the time requirement according to its duration.

### 6.6 Evaluation Workflow

1. HR must create an evaluation period and assign employees and reviewers.
2. The system must calculate the period's factual time, attendance, task, contribution, leave, WFH, and remark information.
3. The employee must complete self-evaluation when required.
4. The Team Lead must score and comment on the defined evaluation areas.
5. HR must review and publish the evaluation.
6. The employee must be able to view the published result while the system retains the inputs, weighting version, reviewer, and publication history.

### 6.7 Meeting Minute and AI Task Workflow

1. An authorized user must select a client and one of that client's active authorized projects, enter the title and minute, and choose whether AI task generation is wanted.
2. The system must save and audit the original minute first.
3. If AI is not selected, the minute must remain available with Not Processed status and the workflow must end.
4. If AI is selected, the system must return success with Pending status and enqueue an idempotent background job.
5. The worker must mark the run Processing, request versioned structured output, validate and deduplicate it, and use the application matching engine to choose only eligible team members.
6. The system must create linked Todo tasks, leaving any task unassigned when no safe match exists, then mark the minute Processed and notify authorized users.
7. A failure must mark the minute Failed without changing its original content and must offer an authorized retry.
8. Every active role must be able to return to the module and view authorized minutes; mutation and diagnostics must remain permission-controlled.

### 6.8 Department and Employee Placement Workflow

1. A Super Administrator must create a department under one division with its name, code, description, and active status.
2. The system must allow two divisions to use the same department name or code while preventing duplicates inside one division.
3. A Super Administrator must appoint any eligible active employee from that division as department lead with an effective date; a later appointment must end the previous non-overlapping period rather than overwrite it.
4. When HR or a Super Administrator edits any employee-division assignment, the form must load only active departments from that assignment's division and clear an incompatible prior selection.
5. Selecting a department must display its effective Team Lead as read-only context; the placement save must not accept an authoritative Team Lead value from the client.
6. The service must reject a department that does not belong to the submitted assignment division.
7. A referenced department must be deactivated rather than moved or deleted, and all placement and leadership changes must be audited.
8. While a lead appointment is effective, the appointed employee must receive Team Lead capabilities only for the department's effective employees; the same person may hold several such scopes.

### 6.9 Client Panel Workflow

1. An HR Manager or Super Administrator opens **Client Panel** from the sidebar.
2. The system selects the latest HR-verified payroll period or explains that no verified period is available.
3. The user optionally filters by payroll period, Client, or Employee and receives authorized summary totals and a flat employee-by-client table.
4. The system derives active minutes from authoritative work results, attributes them through the project-to-Client relationship, and calculates internal labour cost from effective rates.
5. Work without a mapped Client remains visible as **Not assigned to a client**.
6. The user may request Excel, CSV, PDF, or print output; the output uses the same filters, authorization, totals, metadata, and audit trail as the screen.

### 6.10 Requisition Workflow

1. An Employee or Team Lead chooses In-house or New, enters the required fields, and submits an exact BDT amount.
2. The service validates identity, role, form variant, amount, date, and effective reporting line before creating one immutable submission record.
3. An Employee request waits for the effective Team Lead; a Team Lead's own request starts with HR and Super Administrator review.
4. Team Lead approval advances the request; any rejection ends it. HR and the Super Administrator then decide independently, and approval requires both.
5. The submitter may withdraw only while no terminal outcome exists. Each transition commits its audit and authorized notifications in the same transaction.

### 6.11 Conveyance Workflow

1. An Employee or Team Lead records the business, client, completed visit date/time, travel mode, exact amount, and optionally selects one receipt.
2. When selected, the receipt must finish the protected upload pipeline before the claim is submitted; absent, processing, rejected, and clean remain distinguishable states.
3. The server assigns the submission time, validates that the visit is not in the future, binds the receipt immutably, and creates the claim atomically.
4. An Employee claim reaches the effective Team Lead; a Team Lead's own claim reaches HR and the Super Administrator directly.
5. Team Lead approval advances an Employee claim. HR and the Super Administrator decide independently, and both approvals are required.
6. Any rejection ends the claim with a reason; the submitter may withdraw only before a final decision.
7. Every protected receipt request repeats live claim authorization and records the successful download.

## 7. Data Requirements

### 7.1 Core Entities

| Domain | Required entities |
|---|---|
| Access | User, Role, Permission, UserRole, LoginHistory, Session/AuthenticationEvent |
| Organization | Employee, Division, Department, DepartmentLeadAssignment, EmployeeDivisionAssignment, Team, WorkPolicy, HolidayCalendar |
| Work | Project, ProjectMember, Task, TaskMember, TaskChecklistItem, TaskStatusTransition |
| Time | WorkLog, HistoricalClockEntry, DailyBreak, DailySummary, TimesheetPeriod, Verification/Amendment |
| HR | LeaveRequest, WFHRequest, AttendanceDay, EvaluationPeriod, Evaluation, EvaluationResponse, GeneralRemark |
| Finance/reporting | CostRate, Budget, PayrollPeriod, ReportDefinition, ReportExport |
| Collaboration | Document, DocumentVersion, Message, Comment, Announcement, Notification, Attachment |
| Meetings and AI | Client, MeetingMinute, MeetingMinuteProcessingAttempt, MeetingDecision, GeneratedTaskLink, TeamMatchResult |
| Requisition | Requisition, RequisitionInHouseDetail, RequisitionNewDetail, RequisitionReview |
| Conveyance | ConveyanceClaim, ConveyanceReview, protected Attachment |
| Control | AuditLog, IntegrationConnection, WebhookDelivery, PolicyVersion |

### 7.2 Relationship and Integrity Rules

- `REQ-DATA-001`: Every new work log must belong to one employee, one division, one project, and one authorized task consistent with that division and project.
- `REQ-DATA-002`: An employee-division assignment must be effective on the work date for new time to be accepted.
- `REQ-DATA-003`: A task linked to a work log must belong to the selected project and division.
- `REQ-DATA-004`: Daily summaries must be reproducible from source entries, daily break, work policy, leave, holidays, and the applicable policy version.
- `REQ-DATA-005`: Cost rates must be effective-dated and access-restricted so historical reports use the rate applicable to the reported work date or configured payroll policy.
- `REQ-DATA-006`: Attachments must identify their owning record, uploader, access scope, upload timestamp, media type, size, and integrity reference.
- `REQ-DATA-007`: Deactivation must preserve historical relationships, while hard deletion must be limited to legally permitted, unreferenced data through an audited administrative process.
- `REQ-DATA-008`: All business records must store created/updated timestamps and actor identity; sensitive state changes must additionally store reason and before/after values.
- `REQ-DATA-009`: Each meeting minute must belong to one client and one project, and the project must belong to the same client.
- `REQ-DATA-010`: Each AI processing attempt must belong to one meeting minute and store status, schema/provider/model identifiers, idempotency key, correlation ID, timestamps, protected raw response reference, safe error, and attempt number.
- `REQ-DATA-011`: Each generated task must retain an immutable origin link to its meeting minute and processing attempt after archival, reassignment, or later task edits.
- `REQ-DATA-012`: Match results must distinguish suggested, automatically assigned, unassigned, and later manually reassigned outcomes without rewriting the original matching evidence.
- `REQ-DATA-013`: A Department must reference exactly one Division, and every EmployeeDivisionAssignment department must belong to that same assignment division.
- `REQ-DATA-014`: Department Team Lead assignments must be effective-dated and audited so historical responsibility can be reconstructed without rewriting earlier records.
- `REQ-DATA-015`: DepartmentLeadAssignment periods for one department must not overlap, and the lead employee must have an effective assignment to the department's division for the appointment period.

## 8. Navigation Requirements

- `REQ-NAV-001`: Employee navigation must include Dashboard, My Timesheet, My Tasks, My Divisions, WFH, Leave, My Evaluation, Documents, Messages, Notifications, and Profile when the relevant modules are enabled.
- `REQ-NAV-002`: Team Lead navigation must include Dashboard, Employees, Team Timesheets, Projects, Tasks, Workload, WFH Requests, Leave Requests, Evaluations, Reports, Documents, and Messages when enabled.
- `REQ-NAV-003`: HR navigation must include HR Dashboard, Employees, Attendance, Timesheets, WFH, Leave, Evaluations, Reports, Documents, and Settings when enabled.
- `REQ-NAV-004`: Finance navigation must include Finance Dashboard, Employee Hours, Overtime, Project Costs, Division Costs, Payroll Reports, and Financial Reports when enabled and authorized.
- `REQ-NAV-005`: Navigation must hide unauthorized modules and must also enforce authorization at the server/API layer.
- `REQ-NAV-006`: Every active authenticated role must have a Meeting Minutes navigation entry when the module is enabled; list and detail access must be record-scoped, and mutation controls must be role- and ownership-scoped.
- `REQ-NAV-007`: Super Administrator navigation must include department administration; other roles must not receive department mutation controls or endpoints.
- `REQ-NAV-008`: An employee with at least one effective department-lead appointment must receive Team Lead navigation for only the effective department scopes, even when the employee has no global Team Lead role.
- `REQ-NAV-009`: HR Manager and Super Administrator navigation must include **Client Panel** linking to `/clients`; the item and route must be unavailable to Team Leads, Employees, Management/View-Only users, and historical Finance-role identities that do not hold an active authorized role.

## 9. Non-Functional Requirements

### 9.1 Security, Privacy, and Audit

- `REQ-NFR-SEC-001`: The system must enforce role-, division-, project-, record-, and field-level authorization on every protected request.
- `REQ-NFR-SEC-002`: The system must support secure login, configurable password policy, two-factor authentication, session management, and login history.
- `REQ-NFR-SEC-003`: Data must be encrypted in transit and sensitive data, credentials, and backups must be encrypted at rest.
- `REQ-NFR-SEC-004`: Salary, cost, evaluation, export, and government-project information must be denied by default and granted only through explicit permissions.
- `REQ-NFR-SEC-005`: Audit logs must be append-only for application users and must cover login events, record changes, approvals, overrides, verifications, permission changes, integration changes, file access, and exports.
- `REQ-NFR-SEC-006`: The system must apply configurable data-retention and deletion policies while preserving records required for payroll, audit, legal, and historical reporting.
- `REQ-NFR-SEC-007`: Logs, notifications, analytics, and error messages must not disclose passwords, tokens, salary/cost data, private evaluations, or unauthorized record content.

### 9.2 Performance and Availability

- `REQ-NFR-PERF-001`: Under the agreed production load, 95 percent of normal interactive read requests must complete within 2 seconds and write requests within 3 seconds, excluding file transfer and report generation.
- `REQ-NFR-PERF-002`: Dashboard and standard filtered report requests must complete within 5 seconds for an agreed normal reporting period and data volume.
- `REQ-NFR-PERF-003`: Long-running exports must execute asynchronously, show progress/status, and notify the requester when ready or failed.
- `REQ-NFR-PERF-004`: Work-log and task-transition saves must remain consistent and idempotent after refresh, reconnect, retry, or duplicate client submission.
- `REQ-NFR-PERF-005`: Production availability, recovery-time objective, and recovery-point objective must be agreed before go-live and verified through an operational test.

### 9.3 Backup and Recovery

- `REQ-NFR-BACKUP-001`: The system must perform automated, monitored backups of application data and protected file metadata/content according to the approved retention schedule.
- `REQ-NFR-BACKUP-002`: Backup restoration must be tested before production launch and at a defined recurring interval.
- `REQ-NFR-BACKUP-003`: Recovery procedures must document responsible roles, recovery order, verification steps, and communication paths.

### 9.4 Accessibility and Responsive Use

- `REQ-NFR-UX-001`: The product must support current mobile-phone, tablet, laptop, and desktop layouts without loss of core functionality.
- `REQ-NFR-UX-002`: Mobile users must be able to log work, move tasks through permitted statuses without relying on drag, view time/tasks/remarks/notifications, upload files, request WFH, and apply for leave.
- `REQ-NFR-UX-003`: User interfaces must meet WCAG 2.2 AA requirements for keyboard access, focus visibility, semantics, contrast, error identification, and non-colour status communication.
- `REQ-NFR-UX-004`: Date, time, duration, status, and calculation messages must be presented consistently and in plain language.

### 9.5 Maintainability and Observability

- `REQ-NFR-OPS-001`: Working-hour, overtime, evaluation, holiday, and notification policies must be configurable and versioned rather than embedded only in application code.
- `REQ-NFR-OPS-002`: The system must provide structured operational logs, error monitoring, job monitoring, and integration-delivery diagnostics without exposing restricted data.
- `REQ-NFR-OPS-003`: Calculation logic used by work-log views, dashboards, reports, exports, evaluations, and APIs must have a single authoritative implementation or contract.
- `REQ-NFR-OPS-004`: Public APIs and webhooks must be documented, versioned, authenticated, rate-limited, and backward-compatible within their published version.
- `REQ-NFR-OPS-005`: The deployed application must expose a non-cached server-side health endpoint that reports application, MySQL connectivity, core-schema, and migration readiness with HTTP 200 for healthy and HTTP 503 for unhealthy, without exposing credentials, connection details, protected data, or browser/mock state.

## 10. Delivery Phases

| Phase | Required outcome |
|---|---|
| Phase 1 - Core System / MVP | Identity and roles, five initial divisions, employees and assignments, projects/basic task workflow, duration-based work logs, calculations/validation, work locations, remarks/corrections, core dashboards, basic reports and exports. |
| Phase 2 - HR and Evaluation | Leave, WFH request decisions, evaluations, workload planning, notifications, Finance reports, project costing, the HR/Super Administrator Client Panel, and improved mobile workflows. |
| Phase 3 - Collaboration | Division/project/direct messages, task comments, documents, knowledge base, announcements, and advanced search. |
| Phase 4 - Advanced Features | AI summaries, workload forecasting, anomaly detection, automated monthly summaries, natural-language reporting, and payroll/accounting integrations. |
| Phase 4A - Meeting Intelligence | Meeting-minute capture for all roles, optional queued AI analysis, validated decision/task extraction, explainable team matching, linked task creation, retry, audit, and protected diagnostics. |

### 10.1 MVP Exit Checklist

- [ ] Employees can belong to and record authorized time for multiple divisions.
- [ ] Each division can maintain its own departments, each department has one effective Team Lead, and every employee-division assignment selects a department from the same division.
- [ ] Time can be linked to a division, project, and task and includes completed-work details.
- [ ] Employees can move authorized tasks through Pending, In Progress, and Completed with the required optional/mandatory transition notes and a non-destructive history.
- [ ] Task status changes create no minutes; actual time comes only from explicit duration-based work logs.
- [ ] New records require no start/end time or timer, while historical clock entries remain reproducible.
- [ ] Office, WFH, Hybrid, Field Work, Client Office, Official Travel, and Training Venue are supported.
- [ ] Seven active hours plus a separate one-hour break produces a complete eight-hour day.
- [ ] Under-time, overtime, critical, missing, and normal states are calculated consistently.
- [ ] Overtime and critical explanations/notifications follow the defined thresholds.
- [ ] Team Leads can review time and request corrections without daily approval.
- [ ] HR can verify a monthly/payroll period and audited amendments are supported.
- [ ] Core employee, Team Lead, HR, and Finance summaries are permission-correct.
- [ ] Authorized reports can be filtered and exported to Excel, CSV, PDF, and print.
- [ ] Security, audit, responsive use, accessibility, backup, and restoration acceptance tests pass.

## 11. Dependencies and Constraints

- The product owner must supply the authoritative employee list, all employee-division-to-department mappings, department list for every division, effective department Team Lead mapping, holiday calendars, employment schedules, leave balances, and initial projects.
- HR must approve the work-policy definitions, payroll periods, verification process, leave rules, and retention periods.
- HR must confirm whether exact attendance intervals are a compliance obligation; if required, a separately owned attendance capability must be approved before task-based cutover.
- Finance must approve cost-rate handling, billable classifications, budget rules, payroll export fields, and permissions before Finance features are released.
- Security owners must approve authentication, 2FA, government-project access, audit retention, backup, and integration credential handling.
- Email, calendar, storage, conferencing, biometric, payroll, accounting, SSO, webhook, or automation capabilities depend on approved external accounts and provider APIs.
- Exact production volume, availability, RTO, RPO, retention, and regional privacy obligations must be confirmed before production architecture and go-live approval.
- Product, security, and legal owners must approve the AI provider, data-processing location, prompt/response retention, model-use terms, acceptable automatic-assignment threshold, and whether meeting content may be used for provider training before AI processing is enabled.
- The product owner must supply an authoritative client list and approve the migration from project client labels to Client records.

## 12. Assumptions and Decisions

- The five named divisions are configurable seed records, not hard-coded permanent limits.
- Departments are owned by divisions rather than shared globally; PowerInAI and WesternCF may each have their own Sales department without conflict.
- Department belongs to EmployeeDivisionAssignment, not Employee. An employee may therefore belong to different departments in different divisions.
- A department lead appointment is itself the source of department-scoped Team Lead authority. It does not silently grant a permanent company-wide role.
- One eligible employee may lead multiple departments. Project manager, project member, and other explicit workflow-reviewer authority remain separate from department leadership.
- The standard policy is a five-day week with 7 active hours and 1 break hour per full day; authorized employee/work-policy overrides may define part-time or special schedules.
- The standard weekly holidays are Friday and Saturday; the standard working week is Sunday through Thursday. Authorized calendar or policy overrides remain effective-dated.
- Both the 7-hour active threshold and 8-hour total threshold must be satisfied for a normal full day.
- Break is a daily value displayed separately; individual work entries contribute active time and do not each receive an additional break.
- Daily Team Lead approval does not exist. Team Leads perform exception-based review, and HR performs period verification.
- Team Leads make the primary WFH and leave decision for assigned employees; HR may oversee and override with a reason and audit trail.
- Employees and assignments referenced by historical records are deactivated, not physically deleted.
- `Verified` refers to HR period verification and does not imply that Team Leads approved every entry.
- New active time comes from explicit duration-based work logs. Standalone logs require an In Progress task. Direct self-completion saves a work log for the estimate under `REQ-WORK-011`.
- Work logs may be appended more than once for a task and date, are deduplicated by idempotency key, and may not raise a local day's active total above 24:00.
- Pending tasks reject work logs; Completed tasks reject work logs until reopened with a required reason.
- A Team Lead may move Pending directly to Completed only with a required note; an employee follows Pending to In Progress to Completed.
- Actual time is never capped at the estimate, and estimate variance is informational with an optional note.
- Copy previous remains available for work logs and always creates a revalidated draft for the target date.
- New records have no timer or clock range. Historical clock entries remain read-only and retain their original timestamps and calculation treatment.
- Exact attendance intervals, if required, are a separate future capability and are never inferred from task-transition timestamps.
- Exact attendance intervals are not required for the approved task-based milestone. A later legal or HR requirement must be scoped and approved as a separate attendance capability.
- The task-based cutover boundary is the audited production deployment instant after backend Phase B4 verification. The exact UTC instant must be persisted as release metadata; record creation time, not the work date being reported, determines whether capture is historical clock-based or task-based.
- A timer running at cutover must be stopped into an audited, uncounted draft for employee review. Existing timer drafts remain reviewable and become duration-only work logs only when saved, with source provenance retained.
- HR Managers and Super Administrators inherit `finance.cost.view` from their active roles. Other active roles require an explicit financial permission; the historical Finance Manager value grants nothing by itself.
- Client Panel cost means internal labour cost from active minutes and effective rates; it never means client billing, revenue, invoices, or margin.
- All stored timestamps use a consistent canonical representation and are displayed/calculated using the configured business timezone.
- Technical framework, database engine, cloud provider, and deployment topology are intentionally not prescribed by this requirements document.
- Meeting Minutes is available to every active role, but "all users can access" means access to the module and authorized records; it does not override project, client, government-project, or view-only restrictions.
- AI proposes structured work; application services validate, match, authorize, and persist it. AI never makes a trusted access-control decision.

## 13. Risks and Mitigations

| Risk | Impact | Required mitigation |
|---|---|---|
| Assignment department does not belong to its division | Incorrect Team Lead scope and data exposure | Enforce the relationship in the database and service, filter dependent dropdowns by assignment division, and derive the Team Lead server-side. |
| Department Team Lead changes rewrite responsibility history | Reviews and audit evidence become ambiguous | Store effective-dated DepartmentLeadAssignment records and retain historical assignments. |
| Department appointment is mistaken for a global role grant | A lead gains unrelated employee or division access | Derive a bounded department capability at authorization time and test counts, search, routes, reports, and exports. |
| Incorrect cross-division aggregation | Payroll and reporting errors | Use one authoritative calculation contract and automated boundary tests. |
| Ambiguous break handling | False under-time/overtime results | Store and display one recognized daily break separately from active entries. |
| No daily approval misunderstood as no control | Unverified data reaches Finance | Use exception review, HR period verification, locks, and audited amendments. |
| Excessive permissions | Exposure of government, salary, cost, or evaluation data | Deny by default and test role-, scope-, and field-level access. |
| Retrospective policy changes | Historical totals change unexpectedly | Version policies and bind verified periods to the applied version. |
| Work-log or transition retries | Duplicate time or duplicate history | Make work-log and transition operations idempotent with unique request keys. |
| Duration logs cannot prove clock overlap | Inflated or double-counted active time may go undetected | Enforce a 24:00 daily plausibility cap, retain overtime/critical review, show task estimate variance, and decide separately whether exact attendance evidence is required. |
| Task movement is mistaken for time worked | Dragging a card creates false active time | Separate transition and work-log entities and prohibit calculation code from reading transition timestamps. |
| Task-based migration changes verified history | Payroll and reporting totals change | Preserve historical rows, compare before/after summaries, require a reversible audited migration, and obtain HR sign-off. |
| Scope growth into collaboration suite | MVP delay | Enforce phase boundaries and treat Phase 3/4 features as deferred. |
| Poor source data | Incorrect assignments and reports | Validate and obtain owner sign-off on migrated/seed data. |
| AI invents tasks, dates, or assignees | Incorrect commitments and workload | Validate structured output, apply confidence/match thresholds, preserve provenance, allow unassigned tasks, and make origin visible. |
| Sensitive meeting content reaches an unapproved provider or user | Confidentiality and contractual breach | Use an approved provider/data region, minimize payloads, encrypt protected artifacts, apply record scope before processing, and restrict diagnostics. |
| Duplicate or partial AI jobs | Duplicate tasks or misleading status | Use durable idempotent jobs, attempt records, transactional task creation, deduplication, retry limits, and dead-letter monitoring. |
| Legacy free-text clients do not map cleanly | Incorrect project filtering and meeting associations | Introduce Client records with a reviewed migration, retain legacy labels for history, and report unresolved mappings. |
| Client reporting drops unmapped project work | Client totals do not reconcile with authoritative hours or cost | Keep authorized unmapped work in a separately labelled **Not assigned to a client** group and include it in reconciliation tests. |
| Role-based financial access is deployed partially | HR or Super Administrators see inconsistent financial navigation or data | Change capability mapping, routes, services, exports, seeds, and tests atomically with a reversible audited migration. |

## 14. Acceptance and Verification

### 14.1 Calculation Scenarios

- `AC-CALC-001`: Given 3 hours for PowerInAI, 2 hours for Government Projects, 2 hours for WesternCF, and a 1-hour break, the system must show 7 active hours, 1 break hour, an 8-hour total, Complete status, and the three division contributions.
- `AC-CALC-002`: Given 6 hours 59 minutes active work and a 1-hour break on a standard day, the system must show Under-time.
- `AC-CALC-003`: Given 7 hours 1 minute active work and a 1-hour break, the system must show an 8-hour 1-minute total, require an overtime reason, and show Overtime.
- `AC-CALC-004`: Given a total of exactly 12 hours, the system must show Overtime; given 12 hours 1 minute, it must require an explanation, show Critical, and notify the Team Lead and HR.
- `AC-CALC-005`: Given a proposed work log that would raise the employee's active work above 24 hours on one local date, the system must reject the log with field-level corrective guidance.
- `AC-CALC-006`: Given approved full-day leave or an applicable holiday, the system must not show a missing timesheet for that date.
- `AC-CALC-007`: Given half-day leave, the system must use the proportionally adjusted daily requirements.

### 14.2 Authorization Scenarios

- `AC-AUTH-001`: An employee must not retrieve another employee's timesheet, evaluation, salary, or cost data through navigation, direct URL, search, export, or API.
- `AC-AUTH-002`: A Team Lead must access only assigned employees, divisions, and projects unless a broader permission is granted.
- `AC-AUTH-003`: A Finance user without cost permission must see verified hours but must not see cost rates, salaries, or calculated labour costs.
- `AC-AUTH-004`: An unauthorized user must not discover government-project records or documents through counts, notifications, search results, filenames, or exports.
- `AC-AUTH-005`: A view-only user must be unable to modify data through either the user interface or API.
- `AC-AUTH-006`: A non-Super-Administrator must be unable to create, edit, delete, move, or reassign the Team Lead of a department through the interface, direct request, or API.
- `AC-AUTH-007`: An employee appointed to lead one department without a global Team Lead role must receive Team Lead capabilities for that department only, must receive no access before the effective start or after the effective end, and must not gain unrelated division, project, government-project, salary, cost, evaluation, export, attachment, or audit access.

### 14.3 Workflow and Audit Scenarios

- `AC-WF-001`: A valid employee entry must save without Team Lead approval and must immediately update authorized summaries.
- `AC-WF-002`: A correction request, employee amendment, and clarification must remain connected and visible in the record history.
- `AC-WF-003`: HR verification must lock or version the period; any later amendment must require authorization, reason, and before/after audit evidence.
- `AC-WF-004`: An approved WFH request must update attendance context but must not create hours automatically.
- `AC-WF-005`: A calendar integration must create a draft that is excluded from totals until the employee confirms and saves it.
- `AC-WF-006`: Every protected export must appear in export history with requester, filters, format, timestamp, and status.
- `AC-WF-007`: Moving a task from Pending to In Progress must create an append-only transition with its optional note and must not change active work, break, daily total, or any report total.
- `AC-WF-008`: A task estimated at 8:00 with valid work logs totalling 9:15 must retain its 8:00 estimate, show 9:15 actual and `+1:15` variance, and allow completion with an optional note.
- `AC-WF-009`: A Completed task must reject a work log submitted through either the interface or API; after reopening to In Progress with a required reason, it must accept an otherwise valid work log.
- `AC-WF-010`: Retrying the same work-log or transition request with the same idempotency key must produce exactly one operational record.
- `AC-WF-011`: Historical clock entries must render read-only with their original ranges and must produce the same verified-period totals after migration.
- `AC-WF-012`: Given one employee with PowerInAI and WesternCF assignments, the assignment forms must allow Technical for PowerInAI and Operations for WesternCF; submitting either department against the other division must be rejected with field-level corrective guidance.
- `AC-WF-013`: Given one employee appointed to lead two departments, both scopes must coexist while effective; ending one appointment must remove only that future scope while historical decisions continue to identify the responsible lead.
- `AC-WF-014`: Given a Team Lead creates a personal task, the task must be self-assigned and Pending with no review required, must appear in no approval queue, and after moving to In Progress must accept duration work logs in that Team Lead's own timesheet.
- `AC-WF-015`: Given an employee-raised task is rejected, it must appear in Rejected and not Pending, expose no ordinary status move, refuse an Employee reopen attempt as not found, require a reason from the current Team Lead or Super Administrator, and after a successful reopen return to the Team Lead review queue without becoming approved, In Progress, or adding active time.
- `AC-WF-016`: Given a Super Administrator adds 2.5 annual-leave days to an employee's existing yearly balance, the entitlement and remaining balance must each increase by 2.5 days while consumed and reserved values remain unchanged, and the audit log must record the actor, reason, scope, and before/after values. The same request from an HR Manager or any other role must be denied.

### 14.4 Reporting and Quality Scenarios

- `AC-RPT-001`: Employee-, division-, project-, and task-based reports for the same filters must reconcile to the same active-time total.
- `AC-RPT-002`: Dashboard, report, export, and evaluation totals must reconcile for the same employee, period, timezone, and policy version.
- `AC-RPT-003`: Excel, CSV, PDF, and print outputs must contain the requested filters, reporting period, generation timestamp, and only authorized fields and rows.
- `AC-QUAL-001`: Core employee and reviewer workflows must operate at supported mobile, tablet, laptop, and desktop widths without clipped controls or horizontal page scrolling except for intentionally scrollable data tables.
- `AC-QUAL-002`: Keyboard-only and screen-reader testing must validate WCAG 2.2 AA behavior for authentication, task-board transitions, Log Work, requests, remarks, reports, and navigation; every drag operation must have a button and keyboard alternative.
- `AC-QUAL-003`: A production-like backup must be restored and reconciled before go-live.

### 14.5 Meeting Minutes and AI Scenarios

- `AC-MTG-001`: Every active role must see the Meeting Minutes module, while Employee and Management/View-Only must remain unable to create, edit, archive, retry, or request AI processing.
- `AC-MTG-002`: Selecting a client must show only active authorized projects for that client, and changing the client must clear an incompatible project selection.
- `AC-MTG-003`: Saving without AI must persist the original minute as Not Processed, dispatch no job, and create no task.
- `AC-MTG-004`: Saving with AI must persist the original minute before returning Pending and before dispatching the background job.
- `AC-MTG-005`: A valid AI response containing two distinct tasks must produce two Todo tasks linked to the minute, with normalized priorities and valid optional dates.
- `AC-MTG-006`: A mentioned employee who is inactive, unauthorized, unavailable, or outside the project must not be assigned; if no eligible alternative clears the threshold, the task must remain unassigned.
- `AC-MTG-007`: Malformed output, provider timeout, or persistence failure must leave the original minute readable, mark processing Failed, create no partial duplicate task set, and allow a safe retry.
- `AC-MTG-008`: Replaying the same job or retry key must not create a second processing attempt outcome or duplicate generated tasks.
- `AC-MTG-009`: An unauthorized user must not discover a meeting title, content, AI status, task count, raw response, error, client, or project through list counts, search, direct URL, notification, or task link.
- `AC-MTG-010`: A generated task opened from the minute and the source minute opened from the task must retain reciprocal traceability after reassignment and minute archival.
- `AC-MTG-011`: Raw prompts/responses and match evidence must be absent from ordinary user payloads and accessible only through separately authorized, audited diagnostics.
- `AC-MTG-012`: The list, create form, details, processing status, failure/retry state, and linked tasks must pass the supported responsive and WCAG 2.2 AA checks.

### 14.6 Client Panel Scenarios

- `AC-CLIENT-001`: Given an active HR Manager or Super Administrator, the sidebar and direct `/clients` route must open Client Panel; every other active role must receive the same safe denial behavior through navigation, direct URL, API, and export access.
- `AC-CLIENT-002`: Given a latest verified period containing two employees working for one Client, the table must contain one row per employee with exact active hours and internal labour cost, and its totals must reconcile with the authoritative hour and labour-cost reports.
- `AC-CLIENT-003`: Given work on a project without a mapped Client, the row must be labelled **Not assigned to a client**, remain included in authorized totals, and never be silently attributed to another Client.
- `AC-CLIENT-004`: Given a day containing active work and a recognized break, Client Panel hours and cost must use active work only and must not charge the break or infer time from task transitions.
- `AC-CLIENT-005`: Given identical authorized filters, the on-screen table, summary, Excel, CSV, PDF, and print output must contain the same rows and totals plus the required provenance metadata and export-history record.
- `AC-CLIENT-006`: Government-project work, unauthorized rows, counts, filter options, totals, filenames, and timing behavior must remain undiscoverable until the viewer has every required scope in addition to the permitted HR or Super Administrator role.

### 14.7 Requisition Scenarios

- `AC-REQ-001`: Given an Employee submits an In-house requisition with an exact amount of BDT 125000.50, the system must store one in-house detail, no new-item detail, display BDT 125,000.50, and route it only to the effective Team Lead.
- `AC-REQ-002`: Given the Team Lead approves an Employee requisition, HR and the Super Administrator must each receive one authorized notification and must each record one independent approval before the requisition becomes Approved.
- `AC-REQ-003`: Given a Team Lead submits their own New requisition, no Team Lead review row or notification must be created and the requisition must enter parallel review directly.
- `AC-REQ-004`: Given any required reviewer rejects with a reason, the requisition must become Rejected immediately; rejecting without a reason must return field-level guidance and change nothing.
- `AC-REQ-005`: Given two requests attempt the same reviewer-role decision concurrently, exactly one append-only review must be committed and the other request must receive a conflict result.
- `AC-REQ-006`: Given an unauthorized viewer requests an existing requisition and a nonexistent identifier, both responses must be indistinguishable and neither list nor queue count may reveal the existing record.
- `AC-REQ-007`: Given an open Employee requisition's Team Lead changes, the new effective lead must receive it and the prior lead must lose decision authority; if no lead remains, an audited escalation must keep the request reviewable by HR and the Super Administrator.

### 14.8 Conveyance Scenarios

- `AC-CONV-001`: Given an Employee submits a BDT 480.50 Uber claim for a completed visit, the server must preserve the exact amount, assign the submission instant, and expose it only to that employee and the effective Team Lead.
- `AC-CONV-002`: Given the Team Lead approves an Employee claim, HR and the Super Administrator must each record one independent approval before the claim becomes Approved; a Team Lead's own claim must enter that stage directly.
- `AC-CONV-003`: Given any required reviewer rejects with a reason, the claim must become Rejected immediately; rejecting without a reason must return field-level guidance and change nothing.
- `AC-CONV-004`: Given a future visited instant, an invalid money precision, or Other without a description, submission must fail without creating a claim, binding a receipt, or trusting a client-supplied submission timestamp.
- `AC-CONV-005`: Given a selected receipt, its bytes must pass the shared upload, integrity, type, size, and scan controls; until clean it must remain Processing, and a rejected upload must never appear as an attached receipt.
- `AC-CONV-006`: Given a receipt attached to an Employee claim still at Team Lead review, its submitter and assigned Team Lead may download it, while HR, Management, and a guessed direct file identifier receive the same response as a nonexistent file. After Team Lead approval, HR and the Super Administrator receive access.
- `AC-CONV-007`: Given concurrent decisions by the same reviewer role, exactly one append-only decision must commit and the other request must receive a conflict result.
- `AC-CONV-008`: Given an effective Team Lead changes while an Employee claim is open, the new lead must receive it and the old lead must lose authority; if no lead remains, audited escalation must keep it reviewable by HR and the Super Administrator.

## 15. Source Coverage Matrix

| Source section | Covered by this document |
|---|---|
| 1. System Purpose | Sections 1-3 |
| 2. User Roles | Section 4 |
| 3. Employee and Division Management | Section 5.1 |
| 4. Timesheet Management | Sections 3 and 5.3 |
| 5. Project and Task Management | Section 5.2 |
| 6. Remarks | Section 5.4 |
| 7. Timesheet Review and Correction | Sections 5.4 and 6.2-6.3 |
| 8. Work From Home Management | Sections 5.5 and 6.5 |
| 9. Employee Dashboard | Section 5.7 |
| 10. Team Lead Dashboard | Section 5.7 |
| 11. HR Dashboard | Section 5.7 |
| 12. Finance Dashboard | Section 5.7 |
| 13. Employee Evaluation | Sections 5.8 and 6.6 |
| 14. Reports | Section 5.9 |
| 15. Workload Planning | Section 5.10 |
| 16. Notifications | Section 5.11 |
| 17. Leave and Attendance | Section 5.6 |
| 18. Documents and Knowledge | Section 5.12 |
| 19. Communication | Section 5.13 |
| 20. Security and Permissions | Sections 4 and 9.1 |
| 21. Mobile Access | Section 9.4 |
| 22. Search | Section 5.14 |
| 23. Integrations | Section 5.15 |
| 24. Recommended Navigation | Section 8 |
| 25. Core Workflows | Section 6 |
| 26. Core Database Entities | Section 7 |
| 27. Development Phases | Section 10 |
| 28. Core MVP Requirements | Sections 2.2 and 10.1 |
| Meeting Minutes to AI Task Generation and Assignment amendment | Sections 2.3, 3, 4.2, 5.16, 6.7, 7, 8, 10, 11-14 |
| Meeting Minutes Employee read-only amendment, 15 September 2026 | Section 4.2 (matrix and access note), Section 14.5 (`AC-MTG-001`) |
| Client Panel amendment, 20 September 2026 | Sections 2, 3, 4.2, 5.17, 6.9, 8, 10-14.6 |
| Requisition and Conveyance workflow amendment, 16 November 2026 | Sections 5.18-5.19, 6.10-6.11, 7, 14.7-14.8 |

## 16. Requirement Governance

- Every change to a `REQ-*` business requirement must be reviewed by the product owner and the responsible business stakeholder.
- Changes affecting time, break, overtime, leave, attendance, verification, payroll, or evaluation calculations must include updated examples and regression acceptance criteria.
- Changes affecting permissions, government-project data, salary, cost, evaluations, exports, or integrations must receive a security review.
- A delivery phase is accepted only when its applicable requirements and acceptance scenarios are implemented, tested, documented, and approved by the designated business owners.
