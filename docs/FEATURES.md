# What works

**Website:** animated home page, product preview, a working day with attendance, 36-day delay demo, four views, pricing monthly and yearly, questions, help window with automatic answers, light and dark, privacy and terms drafts.

**Accounts:** sign up, log in, log out, forgotten password, change password (logs out other devices), profile, several workspaces, invitations by link or email.

**Work:** projects with templates, colours, lead and members; tasks with status, priority, label, dates, assignee, description, steps, comments, mentions, files, "waits for" links and history; undo for finishing, moving and deleting; board with mouse, touch and keyboard dragging; sortable list with pages; calendar; timeline with draggable bars; filters in the address and saved filters; CSV import with preview; CSV export; search with Ctrl K.

**Team:** six roles (founder, admin, manager, team lead, HR, employee); founders, admins, managers and team leads add people to one or several projects at once and remove them (team leads only in projects they lead); live chat with channels, direct messages, typing, online status, unread counts, mentions and task links; live updates between people; inbox; notification settings in the app and by email; reminders and a daily summary at 9:00.

**Chat:** private groups; replies with a quote; threads; reactions; editing; pinned messages; suggestions while typing `@`; several lines (Shift + Enter); voice messages up to 5 minutes; who has seen a message; muting; message search in chat and with Ctrl K; a task from a message; a button that posts a video call link; an AI summary of missed messages when `ANTHROPIC_API_KEY` is set.

**Attendance:** everyone clocks in and out; clocking out needs an EOD report, which starts with the tasks finished that day; the Attendance page shows clock-in, clock-out, total time and the report as soon as they are sent. Employees see their own days, team leads also the people in projects they lead, HR, managers, admins and founders everyone. HR, admins and founders can correct anyone's clock-in and clock-out times; each correction is in the audit log. A day that was never clocked out stays open until the person clocks out or someone corrects it.

**Management:** reports, workload, plans with limits, checkout, invoices, Slack updates, audit log, member roles.

**Safety:** hashed passwords, HttpOnly cookies, checks against requests from other websites, input validation, limits on tries, signed payment webhooks, one-time invitation links, separation between companies.

# What is limited

- **Video calls** are links to a room on another service (`MEETING_URL`, Jitsi Meet by default), not calls inside the app. Anyone with the link can try to join.
- **AI summaries** were tested against a stand-in, not the real service, because that needs your key.
- **Not tested against the real service**, because that needs your keys: Google login, Razorpay, Stripe, SMTP email, S3 storage and Slack. The code and settings are there. Razorpay and Stripe webhook signatures are tested with made-up events.
- **Not run here:** `docker-compose.yml` and Supabase. Browser tests used Chromium only, not Safari or Firefox.
- The website's help window answers from a fixed list. No person or AI is behind it.
- Email addresses are not verified at sign-up.
- After choosing a paid plan with Razorpay or Stripe, switching between Pro and Business means cancelling first.
- Privacy and terms are drafts and need a lawyer.
- No load test and no outside security review have been done.
