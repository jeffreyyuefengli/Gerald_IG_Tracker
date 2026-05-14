# Project TODO

- [x] Database schema: users table with email/password/role, deliverables table
- [x] Custom email/password authentication (login, session management)
- [x] Seed 4 hardcoded users (Jeff Li manager, Chantel Hu, Greta Ivezaj, Oliver Bentley analysts)
- [x] Password change functionality for logged-in users
- [x] Analyst submission form: pre-filled date, repeatable deliverable rows (name, status, deadline, hours, notes)
- [x] Analyst history view: filterable table of own past submissions by date range
- [x] Manager dashboard: unified filterable table of all analysts' submissions
- [x] Manager dashboard: filters for analyst, date range, status, overdue items
- [x] Manager dashboard: deadline tracker with upcoming deadlines and overdue items flagged red
- [x] Manager dashboard: summary stats (hours/analyst/week, completion rate, deliverable counts)
- [x] Manager dashboard: CSV/Excel export (Date, Analyst, Deliverable, Status, Deadline, Hours Spent, Notes, Submitted At)
- [x] Role-based access control (analysts see only own data, manager sees all)
- [x] Dark navy (#1F3864) header, white background, light gray cards
- [x] Mobile-responsive design
- [x] Clean professional minimal UI
- [x] CSV export (spec says CSV/Excel - CSV covers both since Excel opens CSV)
- [x] Fix manager nav: manager should also see Submit/History for their own use, but dashboard is primary
- [x] Add weekly hours breakdown in manager stats

## Phase 2: Project Management Enhancement

- [x] DB: projects table (name, portfolio/sheet, category, commodity, startDate, endDate, strategicConsideration, status, notes)
- [x] DB: project_assignees table (projectId, userId, role)
- [x] DB: project_deliverables table (projectId, name, status, deadline, assignedUserId, hoursSpent, notes, order)
- [x] DB: link existing deliverables submissions to projects (optional projectId FK on deliverables)
- [x] API: project CRUD (create, update, delete) - manager only
- [x] API: project list (all users can view projects they are assigned to; manager sees all)
- [x] API: project detail with all deliverables and assignees
- [x] API: update project deliverable status (assigned analyst or manager)
- [x] API: project progress calculation (% completed deliverables)
- [x] API: seed all Excel data (Marampa, Soremi, Gerald sheets) into projects table
- [x] Frontend: Projects page - list of all projects with status, lead, deadline, progress bar
- [x] Frontend: Project detail page - multi-person deliverable board, progress tracker, notes
- [x] Frontend: Analyst can see their assigned projects and update deliverable status
- [x] Frontend: Manager can create/edit projects and assign deliverables to analysts
- [x] Frontend: Portfolio tabs (Marampa / Soremi / Gerald) on projects page
- [x] Frontend: Project status badge (Active / Hold / Closed) with color coding
- [x] Frontend: Manager dashboard: add project overview section
- [x] Seed all 3 sheets of Excel data into the live database

## Phase 3: Lead User & Project Visibility

- [x] DB: add leadUserId (nullable FK to users) to projects table
- [x] DB: migrate schema (pnpm db:push)
- [x] Backend: getProjectsByUser includes projects where leadUserId = userId
- [x] Backend: project list/detail returns leadUser name+email
- [x] Backend: project create/update accepts leadUserId
- [x] Frontend: ProjectFormDialog shows lead user picker (dropdown of analysts+manager)
- [x] Frontend: project cards show lead name and team member names
- [x] Frontend: Projects page and My Tasks both show lead-assigned projects

## Phase 4: UX Improvements

- [x] My Tasks: remove "Assigned Projects" section — show only deliverables assigned to the user
- [x] Projects page: add card/list view toggle (grid icon vs list icon), persist in localStorage
- [x] My Tasks page: add card/list view toggle (grid icon vs list icon), persist in localStorage

## Phase 5: Lead Permissions

- [x] Backend: allow project lead (leadUserId) to update their own project (not just admin)
- [x] Backend: allow project lead to add/edit/delete deliverables on their project
- [x] Frontend: show Edit Project button and Add Deliverable button to the lead user on ProjectDetail

## Phase 6: Project Timeline

- [x] DB: project_events table (id, projectId, eventType, description, userId, deliverableId, createdAt)
- [x] Backend: auto-log events on project create, deliverable create/update/delete, status changes
- [x] Backend: projects.getTimeline procedure returning events sorted oldest-first
- [x] Frontend: Timeline tab on ProjectDetail page with vertical chronological view
- [x] Frontend: Date/time stamps left, event description right, colored dot/icon per event type
- [x] Frontend: Event types: project_initiated, deliverable_added, status_changed, deliverable_completed, deliverable_deleted, note_added

## Phase 7: AI Features & Branding

- [x] Remove Manus branding/watermarks from the app
- [x] DB: add openaiApiKey (encrypted/masked) column to users table
- [x] DB: push schema migration
- [x] Backend: settings.saveApiKey procedure (store encrypted key per user)
- [x] Backend: settings.getApiKey procedure (return masked key — last 4 chars only)
- [x] Backend: AI key resolution helper (user key → system OPENAI_API_KEY fallback)
- [x] Backend: ai.insights procedure — analyst sees own workload, manager sees full team
- [x] Backend: ai.performanceReport procedure — manager only, per-analyst structured report
- [x] Frontend: Settings page — OpenAI API key input (masked after save, clear button)
- [x] Frontend: AI Insights button on Dashboard and Projects pages
- [x] Frontend: AI Insights modal with streaming/loading state and formatted output
- [x] Frontend: AI Report button on Manager Dashboard (manager only)
- [x] Frontend: AI Report modal with per-analyst sections, copy-to-clipboard button

## Phase 8: Deliverable File Attachments

- [x] DB: deliverable_attachments table (id, deliverableId, uploadedByUserId, filename, mimeType, fileKey, fileSize, createdAt)
- [x] DB: push schema migration
- [x] Backend: REST POST /api/attachments/upload (multipart, stores to S3, saves metadata to DB)
- [x] Backend: tRPC attachments.list query (by deliverableId, accessible by owner or admin)
- [x] Backend: tRPC attachments.delete mutation (owner or admin only)
- [x] Backend: REST GET /api/attachments/:id/download (direct /manus-storage/ URL used instead)
- [x] Frontend: DeliverableDetailModal (opens on click in My Tasks, shows deliverable info + attachments)
- [x] Frontend: File upload button in modal (multi-file, accepts PDF/Word/images/eml/msg)
- [x] Frontend: Attachment list with filename, size, uploader, date, download button, delete button
- [x] Frontend: Paperclip icon + count badge on deliverable cards in My Tasks (card and list view)
- [x] Frontend: Manager Dashboard deliverable table shows attachment count per row
- [x] Frontend: Manager can open deliverable detail and view/download attachments

## Phase 9: Role-Based Deliverable Permissions & Comment/Notification System

### 9A — Deliverable Permissions
- [x] DB: add startDate column to project_deliverables table
- [x] Backend: restrict createDeliverable to project lead or admin only
- [x] Backend: restrict deleteDeliverable to project lead or admin only
- [x] Backend: restrict updateDeliverable for analysts to only: status, hoursSpent, startDate, notes
- [x] Backend: analysts cannot change assignee or deadline
- [x] Frontend: remove Submit Update page from analyst nav (deliverables are project-owned now)
- [x] Phase 16: Fully removed AnalystSubmission.tsx, Home.tsx, route in App.tsx, and sidebar nav item
- [x] Frontend: DeliverableDetailModal — analysts can edit hours, start date, status, notes inline
- [x] Frontend: DeliverableDetailModal — analysts cannot edit name, deadline, or assignee

### 9B — Comment/Review System
- [x] DB: deliverable_comments table (id, deliverableId, userId, text, createdAt)
- [x] DB: push schema migration
- [x] Backend: comments.create procedure (any authenticated user on the project)
- [x] Backend: comments.list procedure (by deliverableId, chronological)
- [x] Frontend: comment thread below deliverable details in modal (author, timestamp, text)
- [x] Frontend: comment input box at bottom of thread for replies

### 9C — In-App Notifications
- [x] DB: notifications table (id, userId, type, title, message, deliverableId, isRead, createdAt)
- [x] DB: push schema migration
- [x] Backend: auto-create notification when manager/lead comments on a deliverable (notify assigned analyst)
- [x] Backend: notifications.list procedure (current user's notifications, newest first)
- [x] Backend: notifications.markRead procedure
- [x] Backend: notifications.unreadCount procedure
- [x] Frontend: notification bell icon in header with unread count badge
- [x] Frontend: notification dropdown/panel showing list of notifications
- [x] Frontend: clicking a notification opens the deliverable detail modal

## Phase 10: Weekly Schedule / Calendar View

### 10A — Database & Backend
- [x] DB: schedule_blocks table (id, userId, deliverableId, date, startTime, endTime, note, createdAt, updatedAt)
- [x] DB: push schema migration
- [x] Backend: schedule.list query (by userId + week range)
- [x] Backend: schedule.create mutation (validates no overlap, links to deliverable)
- [x] Backend: schedule.update mutation (move/resize block)
- [x] Backend: schedule.delete mutation
- [x] Backend: auto-recalculate hoursSpent on deliverable when blocks change
- [x] Backend: manager can query any analyst's schedule

### 10B — Frontend: Weekly Calendar Page
- [x] New page: /schedule with week view (Mon-Fri, 8am-6pm time slots)
- [x] Week navigation (prev/next week, Today button)
- [x] Time blocks rendered as colored cards on the calendar grid
- [x] Color-coded by project/portfolio
- [x] Click empty slot to add a new block (pick deliverable, set time, optional note)
- [x] Click existing block to edit or delete
- [x] Grey/empty slots clearly visible for unallocated time
- [x] Sidebar nav: add "Schedule" item for all users

### 10C — Multi-Entry Points & Manager View
- [x] My Tasks modal: "Schedule Time" button that opens a day/time picker to create a block
- [x] Manager: dropdown to view any analyst's weekly schedule
- [x] Hours auto-update on deliverable when schedule blocks are added/modified/deleted

## Phase 11: Non-Project Activity Tracking

### 11A — Database & Backend
- [x] DB: add blockType enum column to schedule_blocks (project | non_project)
- [x] DB: add activityType varchar column (compliance_training | skill_development | hr_admin | internal_meetings | pto_sick | other)
- [x] DB: add activityNote text column (free text for "Other" type)
- [x] DB: make deliverableId nullable (null for non-project blocks)
- [x] DB: push schema migration
- [x] Backend: update schedule.create to accept non-project blocks (no deliverableId required)
- [x] Backend: update schedule.update to handle non-project blocks
- [x] Backend: update schedule.list to return activityType/activityNote for non-project blocks
- [x] Backend: add manager.utilizationByWeek query (productive hours vs non-productive per analyst)

### 11B — Frontend: Schedule Modal
- [x] ScheduleBlockModal: toggle between "Project Task" and "Non-Project Activity"
- [x] ScheduleBlockModal: category dropdown for non-project type
- [x] ScheduleBlockModal: free text field for "Other" category
- [x] ScheduleBlockModal: hide deliverable selector for non-project blocks

### 11C — Frontend: Calendar & Dashboard
- [x] Schedule calendar: non-project blocks rendered in grey/neutral color palette
- [x] Schedule calendar: show activity type label on non-project block cards
- [x] Manager Dashboard: utilization panel showing productive vs non-productive hours per analyst per week
- [x] Manager Dashboard: utilization rate percentage (productive / total scheduled)

## Phase 12: Recurring Tasks

### 12A — Database & Backend
- [x] DB: recurring_tasks table (id, userId, name, blockType, deliverableId, activityType, activityNote, startTime, endTime, frequency, customDays, startDate, endDate, isPaused, createdAt)
- [x] DB: recurring_task_exceptions table (id, recurringTaskId, exceptionDate, type: skip|override, overrideStartTime, overrideEndTime, overrideNote)
- [x] DB: push schema migration
- [x] Backend: recurringTasks.list query (current user's recurring tasks)
- [x] Backend: recurringTasks.create mutation
- [x] Backend: recurringTasks.update mutation (edit rule)
- [x] Backend: recurringTasks.delete mutation
- [x] Backend: recurringTasks.pause/unpause mutation
- [x] Backend: recurringTasks.exceptions.add mutation (skip or override single occurrence)
- [x] Backend: recurringTasks.expand query (expand recurring tasks into concrete blocks for a date range, respecting exceptions)

### 12B — Frontend: Schedule Modal
- [x] ScheduleBlockModal: "Make recurring" handled via separate Routine Tasks page (RecurringTaskModal)
- [x] ScheduleBlockModal: frequency selector (daily, weekly, bi-weekly, monthly, custom) in RecurringTaskModal
- [x] ScheduleBlockModal: custom days picker (Mon-Fri checkboxes) in RecurringTaskModal
- [x] ScheduleBlockModal: optional end date for the recurrence in RecurringTaskModal

### 12C — Frontend: Routine Tasks Page
- [x] New page: /routine-tasks
- [x] List all recurring tasks: name, category, frequency, time slot, next occurrence, status (active/paused)
- [x] Edit recurring task rule
- [x] Pause/unpause recurring task
- [x] Delete recurring task
- [x] Sidebar nav: add "Routine Tasks" item

### 12D — Frontend: Calendar Integration
- [x] Schedule page: merge recurring task instances into the weekly calendar view
- [x] Recurring instances visually distinguished (dashed border + repeat icon)
- [x] Click recurring instance: show options to skip this occurrence or edit the recurring rule
- [x] Skip single occurrence without affecting the rule

## Phase 13: Three-Category Activity Restructure

- [x] DB: add blockType enum column to schedule_blocks (project | routine | other)
- [x] DB: add 'routine' value to blockType enum in recurring_tasks
- [x] DB: push schema migration (no structural change needed — varchar field already accepts any value)
- [x] Backend: schedule.create — accept blockType 'routine' (no deliverableId, no activityType required)
- [x] Backend: schedule.update — handle 'routine' blockType
- [x] Backend: schedule.list — return 'routine' blocks with null deliverable/project fields
- [x] Backend: schedule.utilizationByWeek — split into project hours, routine hours, other hours; utilization = (project + routine) / total
- [x] Backend: recurringTasks.create/update — accept blockType 'routine'
- [x] Frontend: ScheduleBlockModal — three-option toggle: Projects / Routine / Other
- [x] Frontend: ScheduleBlockModal — Routine option: show note field only (no deliverable, no activityType)
- [x] Frontend: ScheduleBlockModal — Other option: keep existing activityType sub-categories
- [x] Frontend: Schedule calendar — routine blocks rendered in teal/blue color
- [x] Frontend: Schedule calendar — other blocks remain grey
- [x] Frontend: Manager Dashboard utilization panel — three columns: Project hours, Routine hours, Other hours
- [x] Frontend: Manager Dashboard utilization — utilization rate = (Project + Routine) / Total
- [x] Frontend: Routine Tasks page — RecurringTaskModal updated with three-category toggle
## Phase 14: Meeting Schedule Sync + AI Hours Estimation

### 14A — Meetings Block Type & Import
- [x] DB: 'meeting' value accepted in schedule_blocks.blockType (varchar already supports it)
- [x] DB: add meetingProjectId nullable column to schedule_blocks (optional project tag for meetings)
- [x] DB: push schema migration
- [x] Backend: ICS file parser (extract event title, date, start/end time)
- [x] Backend: LLM vision endpoint — upload calendar screenshot, AI extracts meeting details
- [x] Backend: LLM email parser — upload .eml/.msg, AI extracts meeting invite details
- [x] Backend: schedule.importMeetings mutation — accepts parsed meetings array, creates blocks
- [x] Frontend: ScheduleBlockModal — add "Meetings" as fourth option (purple/orange color)
- [x] Frontend: Schedule page — "Import Meetings" button
- [x] Frontend: Import flow — file upload (ics/image/eml/msg), show preview of detected meetings
- [x] Frontend: Preview allows analyst to confirm/deselect meetings before import
- [x] Frontend: Meetings optionally tagged to a project (dropdown in preview)
- [x] Frontend: Calendar — meetings rendered in distinct color (purple)
- [x] Frontend: Meetings visually distinct from task work on calendar

### 14B — AI Hours Estimation
- [x] DB: add aiEstimatedHours decimal column to project_deliverables table
- [x] DB: push schema migration
- [x] Backend: deliverables.estimateHours mutation — uses LLM to estimate hours for a deliverable
- [x] Backend: deliverables.bulkEstimate mutation — estimate hours for multiple deliverables at once
- [x] Backend: AI prompt considers: deliverable name, notes, project context, deadline, IB/finance benchmarks
- [x] Frontend: "Estimate Hours" button on deliverable detail (manager only)
- [x] Frontend: Show AI estimate next to actual hours in deliverable views

### 14C — Hours Variance Report
- [x] Backend: report.hoursVariance query — returns per-deliverable and per-analyst variance data
- [x] Frontend: Hours Variance Report page (/variance-report, admin only)
- [x] Frontend: Time period selector for the report
- [x] Frontend: Per-deliverable table: name, AI estimate, actual hours, variance, efficiency indicator
- [x] Frontend: Color coding: green (within range), amber (20%+ over), red (50%+ over)
- [x] Frontend: Summary stats: total estimated vs actual per analyst, team efficiency rate
- [x] Frontend: CSV export button for the report
- [x] Frontend: AI estimation can be re-run (button to refresh estimate)

## Phase 15: Portfolio Restructure

- [x] DB: rename all projects with portfolio='Gerald' to portfolio='Investment/STF' (28 rows migrated)
- [x] DB: add 'Gerald Other' as a valid portfolio option
- [x] Shared constants: update PORTFOLIOS list to ['Investment/STF', 'Gerald Other', 'Marampa', 'Soremi']
- [x] Frontend: project creation form — only show commodity + location fields when portfolio = 'Investment/STF'
- [x] Frontend: project edit form — same context-aware logic
- [x] Frontend: project cards/list — show commodity/location only for Investment/STF projects
- [x] Frontend: filter dropdowns — update portfolio options to new names

## Phase 16: Priority Levels

- [x] DB: add priority enum column to projects (Critical | High | Medium | Low, default Medium)
- [x] DB: add priority enum column to project_deliverables (Critical | High | Medium | Low, default Medium)
- [x] DB: push schema migration
- [x] Backend: include priority in projects.list, projects.get, projects.create, projects.update
- [x] Backend: include priority in deliverables queries and mutations
- [x] Backend: only admin/lead can set priority on deliverables (analyst update restricted)
- [x] Frontend: PriorityBadge shared component (red=Critical, orange=High, blue=Medium, grey=Low)
- [x] Frontend: priority field in ProjectFormDialog (manager only)
- [x] Frontend: priority badge on project cards and list rows in Projects page
- [x] Frontend: priority sort/filter on Projects page
- [x] Frontend: priority field in AddDeliverableDialog and EditDeliverableDialog
- [x] Frontend: priority badge on deliverable rows in ProjectDetail
- [x] Frontend: priority badge on deliverable cards and list rows in My Tasks
- [x] Frontend: sort by priority toggle in My Tasks (Critical first)

## Phase 17: Append-Only Project Notes

- [x] DB: project_notes table (id, projectId, userId, text, createdAt)
- [x] DB: push schema migration
- [x] DB: migrate existing pastWeekNotes/nextWeekNotes text into project_notes rows (preserve history)
- [x] Backend: notes.add mutation (manager or project lead only)
- [x] Backend: notes.list query (by projectId, newest first)
- [x] Backend: notes.delete mutation (manager only, optional)
- [x] Backend: auto-log note_added event on project timeline when a note is added
- [x] Frontend: ProjectDetail — "Add Note" button (manager/lead only)
- [x] Frontend: ProjectDetail — notes history section (author, timestamp, text, newest first)
- [x] Frontend: ProjectDetail — notes appear as note_added events on the Timeline tab
- [x] Frontend: ProjectFormDialog — remove pastWeekNotes and nextWeekNotes fields from create form
- [x] Frontend: ProjectFormDialog — remove pastWeekNotes and nextWeekNotes fields from edit form

## Phase 18: From / To / Type Project Fields

- [x] DB: add fromField, toField, typeField varchar columns to projects table
- [x] DB: push schema migration
- [x] DB: migrate existing data — 'Business Development' category → typeField='Deal' (28 rows)
- [x] Backend: add fromField/toField/typeField to projects.create schema
- [x] Backend: add fromField/toField/typeField to projects.update schema
- [x] Frontend: ProjectFormDialog — remove Category and Strategic Consideration fields
- [x] Frontend: ProjectFormDialog — add From dropdown (Board/CEO/Trading Desk/CFO/External Party/Internal/Other + free text)
- [x] Frontend: ProjectFormDialog — add To dropdown (Board/Auditor/Lender/Counterparty/Internal/Regulator/Other + free text)
- [x] Frontend: ProjectFormDialog — add Type dropdown (Deal/Capex/Opex/Ops/Financials/Corporate Governance/Government Relations/Public Relations/Strategy)
- [x] Frontend: Projects page — add Type filter dropdown
- [x] Frontend: Projects page card view — show typeField badge (colour-coded), show From/To labels
- [x] Frontend: Projects page list view — add Type column, remove Commodity column (moved to detail)
- [x] Frontend: ProjectDetail — replace category badge with typeField badge
- [x] Frontend: ProjectDetail — replace Strategy meta card with From/To/Type meta cards

## Phase 19: Fix .msg Meeting Import

- [x] Install @kenjiuno/msgreader library for Outlook .msg binary parsing
- [x] Backend: parseMSG() — extract subject, apptStartWhole, apptEndWhole, apptLocation from .msg binary (base64 input)
- [x] Backend: extractMSGText() — fallback text extraction for non-calendar .msg files (AI parsing)
- [x] Backend: meetingsRouter.parse — add 'msg' type; structured parse first, AI fallback if no calendar data
- [x] Backend: ICS parser wrapped in try/catch with error logging
- [x] Frontend: ImportMeetingsModal — .msg files sent as base64 data URL (not text) with type='msg'
- [x] Frontend: ImportMeetingsModal — .eml/.txt still use text/email path; .msg uses dedicated binary path

## Phase 20: Meeting-to-Project Allocation + Timezone Fix

- [x] DB: add meetingDeliverableId to schedule_blocks; add timezone to users table; push migration
- [x] Backend: schedule update procedure accepts meetingDeliverableId
- [x] Backend: userPrefs.getTimezone / setTimezone procedures
- [x] Backend: userPrefs.getMeetingHoursForDeliverable query
- [x] Backend: meetings.parse accepts timezone param; ICS/MSG times converted via utcToLocal helper
- [x] Backend: meetings.import accepts deliverableId per meeting
- [x] Backend: projects.list now returns deliverables[] (id+name) for meeting tagging
- [x] Frontend: ImportMeetingsModal — timezone selector (auto-detects browser tz), project+deliverable pickers per meeting in preview step
- [x] Frontend: ScheduleBlockModal — project+deliverable pickers for meeting blocks
- [x] Frontend: Schedule.tsx — pass projects (with deliverables) to ScheduleBlockModal; show tagged project name on meeting block subtitle
- [x] Frontend: DeliverableDetailModal — show meeting hours section (purple, from tagged meetings)
- [x] Frontend: Settings.tsx — timezone card with persistent save via userPrefs.setTimezone

## Phase 21: Seven New Features

### Feature 1: Deadline Reminder Notifications
- [x] DB: deadline_reminders table (tracks which reminders have been sent)
- [x] Backend: digest.checkDeadlines procedure (24hr/48hr reminders + overdue escalation to manager)
- [x] Frontend: "Check Deadlines" button on Weekly Digest page (manual trigger)

### Feature 2: Workload Heatmap
- [x] DB: uses schedule_blocks data (no new tables)
- [x] Backend: workload.heatmap procedure (calculates utilization per analyst per day)
- [x] Frontend: Workload page with week/month view, color-coded tiles, legend
- [x] Sidebar: Workload nav item added for all users

### Feature 3: Task Dependencies
- [x] DB: deliverable_dependencies table (deliverableId, dependsOnId)
- [x] Backend: dependencies router (getForDeliverable, getForProject, add with cycle check, remove)
- [x] Frontend: Dependencies section in DeliverableDetailModal (add/remove/view blocking status)

### Feature 4: Weekly Digest
- [x] DB: weekly_digests table (weekStartDate, weekEndDate, htmlContent, aiCommentary)
- [x] Backend: digest.generate (AI commentary), digest.list, digest.get procedures
- [x] Frontend: Weekly Digest page with report list and detail view
- [x] Sidebar: Weekly Digest nav item (admin only)

### Feature 5: Deliverable Templates
- [x] DB: deliverable_templates + deliverable_template_items tables
- [x] Backend: templates router (list, create, delete, applyTemplate)
- [x] Frontend: Templates page (CRUD for templates)
- [x] Frontend: "Apply Template" button on ProjectDetail page
- [x] Sidebar: Templates nav item for all users

### Feature 6: Activity Log / Audit Trail
- [x] DB: activity_log table (userId, action, entityType, entityId, entityName, details)
- [x] Backend: activityLog.list procedure (filterable by user, date range, paginated)
- [x] Frontend: Activity Log page with filters and pagination
- [x] Sidebar: Activity Log nav item (admin only)

### Feature 7: Goal/KPI Tracking
- [x] DB: goals table (userId, title, metricType, targetValue, currentValue, unit, quarter, status)
- [x] Backend: goals router (list, create, delete, recalculate)
- [x] Frontend: Goals page with quarter filter, progress bars, status badges, create dialog
- [x] Sidebar: Goals nav item for all users

## Phase 22 — QA Fixes (All 17 items)

- [x] Fix #13: Comments/discussion thread UI in DeliverableDetailModal (backend already existed, UI confirmed present)
- [x] Fix #14: Analyst sidebar personalised (My Tasks, Projects, Schedule, Routine Tasks, Goals, Notifications, Settings)
- [x] Fix #15: Attachment visibility — added project-membership checkDeliverableAccess to attachments.ts list procedure
- [x] Fix #16: Project-wide notifications fan-out (comments, status changes, notes) to all project members; new /notifications page with type filter + unread-only toggle; Notifications nav item for all users
- [x] Fix #17: Deliverable deadlines shown as orange banner blocks on calendar; filter toggle chips (Tasks/Meetings/Routine/Other/Deadlines) in Schedule page header
- [x] MyTasks inline time logging (+ Log Time expandable panel per card) and overdue indicators (⚠ OVERDUE)
- [x] Negative hours validation (server-side min=0)
- [x] Activity logging wired into all mutations
- [x] Dashboard analyst card queries fixed
- [x] "User 1" display name fixed in utilizationByWeek
- [x] Workload heatmap day names fixed
- [x] Goals dropdown z-index fixed
- [x] ImportMeetingsModal project dropdown z-index fixed
- [x] Apply Template dialog SelectContent z-index fixed
- [x] Duplicate Deadline label removed from EditDeliverableDialog
- [x] Template item reset bug fixed

## Phase 23 — Analyst Experience Features

- [x] Feature 1: Today page (due today, due this week, upcoming meetings, AI focus suggestion)
- [x] Feature 2: Personal scratchpad per deliverable (rich-text notes attached to each task)
- [x] Feature 3: Done for Today summary (one-click end-of-day auto-summary)
- [x] Feature 4: Saved views / filters (save and recall custom filter combos)
- [x] Feature 6: Document preview (PDF/Excel thumbnail previews for attachments)
- [x] Feature 7: AI task breakdown (AI suggests sub-steps with time estimates for big deliverables)
- [x] Feature 8: Focus timer / Pomodoro (built-in timer that auto-logs hours to schedule)
- [x] Feature 9: Cross-project search (global search across deliverables, notes, comments, attachments)
- [x] Feature 10: Weekly reflection prompt (Friday prompt visible to analyst + manager)

## Phase 23 — Analyst Experience Features

- [x] Quick Daily View / "Today" page (due today, due this week, meetings, AI focus suggestion)
- [x] Personal scratchpad per deliverable (rich-text notes in DeliverableDetailModal)
- [x] "Done for today" summary (one-click end-of-day auto-summary)
- [x] Saved views / filters (save + apply filter combos on My Tasks)
- [x] Document preview (image thumbnails, colored type icons for PDF/Excel/CSV)
- [x] AI task breakdown (AI generates sub-steps with time estimates, toggle completion)
- [x] Focus timer / Pomodoro (25min timer, auto-logs hours to schedule)
- [x] Cross-project search (global search across deliverables, comments, notes)
- [x] Weekly reflection prompt (Friday reflection: went well, blocked, need from manager)
- [x] Navigation updated: Today, Focus Timer, Search, Reflection added to sidebar
- [x] Default landing page changed to /today

## Phase 24 — Data Export

- [x] Backend: /api/export JSON endpoint (all data, admin-only auth via session or apiKey)
- [x] Backend: /api/export/excel endpoint (multi-sheet .xlsx with all app data)
- [x] Frontend: "Export Report (.xlsx)" button on Manager Dashboard
- [x] Excel sheets: Projects, Deliverables, Schedule Blocks, Hours Summary, Comments, Notes, Timeline, Goals, Recurring Tasks, Team Members

## Phase 25 — Approval Workflow

- [x] Schema: approvalStatus + rejectionReason + submittedBy on projects and projectDeliverables
- [x] DB migration pushed
- [x] Backend: submit/approve/reject procedures for projects and deliverables
- [x] Backend: mySubmissions for analysts to track their own submissions
- [x] Frontend: /approvals page (manager) with approve/reject + rejection reason dialog
- [x] Frontend: /my-submissions page (analyst) with submit forms and status tracking
- [x] Notifications: admins notified on new submissions; analyst notified on approve/reject
- [x] Nav: Approvals in admin sidebar, My Submissions in analyst sidebar

## Phase 26 — Jeff's 7 Fixes
- [x] Fix #1: File download bug — Added /api/attachments/download/:id Express route; any authenticated user can download any attachment; all download/preview links updated to use this route
- [x] Fix #2: Document preview — Images and PDFs render inline; Office docs (Word/Excel/PPT) use Microsoft Office Online Viewer via signed S3 URL; preview button shown for all file types
- [x] Fix #3: Deliverables UX — Deliverables clickable from project Deliverables and Timeline tabs, navigate to full /deliverables/:id page
- [x] Fix #4: Analyst permissions — Analysts cannot change status or delete projects/deliverables directly; must submit change request; managers approve/reject; Change Requests tab in Approvals; withdraw own pending requests in My Submissions
- [x] Fix #5: Default status — New projects default to "Active"; new deliverables default to "In Progress"
- [x] Fix #6: Deadline mandatory — Frontend validation (form won't submit without deadline) + backend Zod validation (rejects if missing) for both projects and deliverables
- [x] Fix #7: Timeline only shows approved status changes — Status change events only logged to project_events when a manager directly changes status or approves an analyst's change request; pending proposals do NOT appear on timeline

## Phase 27 — Jeff's 2 Additional Fixes
- [x] Fix: Analysts cannot assign projects/tasks to managers — Lead and assignee dropdowns now filter to role="user" only when the current user is an analyst (ProjectFormDialog, AddDeliverableDialog, EditDeliverableDialog, MySubmissions ProjectSubmitDialog and DeliverableSubmitDialog)
- [x] Fix: Duplicate user Jeffrey Li (id=5) removed from DB — All FK references checked (no rows affected); duplicate deleted cleanly; only Jeff Li (jli@gerald.com, id=1) remains

## Phase 28 — Efficiency Formula Fix
- [x] Fix efficiency calculation: changed from actual/estimated to estimated/actual everywhere — VarianceReport.tsx summary card, CSV export column, and color thresholds updated; backend aiEstimate.ts per-analyst and team efficiencyRate were already correct (estimated/actual)
