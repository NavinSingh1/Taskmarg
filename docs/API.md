# API reference

Made from the code by `npm run docs:api`. The same reference with a "Try it" button is at http://localhost:4000/api/docs while the API runs in development.

## Basics

- Base address: `/api/v1`. `{ws}` is a workspace id from `GET /api/v1/me`.
- The login is an HttpOnly cookie. Login routes come from Better Auth: `POST /api/auth/sign-up/email` `{ name, email, password }`, `POST /api/auth/sign-in/email` `{ email, password }`, `POST /api/auth/sign-out`, `GET /api/auth/get-session`, `POST /api/auth/request-password-reset` `{ email, redirectTo }`, `POST /api/auth/reset-password` `{ token, newPassword }`, `POST /api/auth/change-password` `{ currentPassword, newPassword, revokeOtherSessions }`.
- Requests with a login cookie that change something must come from the website itself (`Origin` header).
- Errors: `{ "error": { "code": "invalid", "message": "...", "fields": { "title": "..." } } }`. Main codes: `invalid` 400, `signed_out` 401, `forbidden` 403, `not_found` 404, `plan_limit` 409, `version` 409, `too_many_requests` 429, `server_error` 500.
- Send `x-today: YYYY-MM-DD` so "today" is the day where the person is.
- Unknown fields are refused.

## Live updates (Socket.IO)

Connect to the API address with the login cookie and `auth: { workspaceId }`.

| Direction | Event | Content |
|---|---|---|
| to the browser | `live` | `{ type: "project", projectId }`, `{ type: "workspace" }`, `{ type: "notification" }`, `{ type: "message", channelId }`, `{ type: "attendance" }` or `{ type: "removed" }`. Load the data again through the API. |
| to the browser | `presence` | ids of the people who are online |
| to the browser | `typing` | `{ channelId, name }` |
| to the server | `typing` | channel id |

## System

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/health` | Is the API up and connected to the database? |  |  |
| GET | `/api/v1/config` | Which optional features are turned on |  |  |

## Workspace

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/me` | Who I am and which workspaces I belong to |  |  |
| POST | `/api/v1/workspaces` | Set up an organization with its details. I become its founder. |  | [CreateOrgDto](#createorgdto) |
| GET | `/api/v1/workspaces/{ws}` | Workspace, my role and everyone in it |  |  |
| PATCH | `/api/v1/workspaces/{ws}` | Change the organization name or details (admin) |  | [UpdateOrgDto](#updateorgdto) |
| DELETE | `/api/v1/workspaces/{ws}` | Delete the workspace and everything in it (admin) |  | [NameDto](#namedto) |

## People

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/members` | Everyone in the workspace |  |  |
| PATCH | `/api/v1/workspaces/{ws}/members/{userId}` | Change a role or job title |  | [UpdateMemberDto](#updatememberdto) |
| DELETE | `/api/v1/workspaces/{ws}/members/{userId}` | Remove someone from the workspace |  |  |
| GET | `/api/v1/workspaces/{ws}/invitations` | Invitations that are still open |  |  |
| POST | `/api/v1/workspaces/{ws}/invitations` | Invite someone by email |  | [InviteDto](#invitedto) |
| DELETE | `/api/v1/workspaces/{ws}/invitations/{id}` | Cancel an invitation |  |  |
| GET | `/api/v1/invitations/{token}` | What an invitation link is for |  |  |
| POST | `/api/v1/invitations/{token}/accept` | Join the workspace |  |  |

## Billing

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/billing` | Plan, seats, storage and invoices (admin) |  |  |
| POST | `/api/v1/workspaces/{ws}/billing/checkout` | Start a payment. Answers with the payment page address. |  | [PlanDto](#plandto) |
| POST | `/api/v1/workspaces/{ws}/billing/mock-confirm` | Test payments only: finish the test checkout |  | [PlanDto](#plandto) |
| POST | `/api/v1/workspaces/{ws}/billing/cancel` | Cancel the paid plan |  |  |
| POST | `/api/v1/webhooks/{provider}` | Payment events from Razorpay or Stripe, checked by signature |  |  |

## Projects

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/projects` | Projects I can see |  |  |
| POST | `/api/v1/workspaces/{ws}/projects` | Create a project (manager, admin) |  | [CreateProjectDto](#createprojectdto) |
| PATCH | `/api/v1/workspaces/{ws}/projects/{id}` | Change a project (its lead, manager, admin) |  | [UpdateProjectDto](#updateprojectdto) |
| DELETE | `/api/v1/workspaces/{ws}/projects/{id}` | Delete a project with its tasks, files and chat (manager, admin) |  |  |
| POST | `/api/v1/workspaces/{ws}/projects/{id}/members` | Give someone access to the project |  | [AddMemberDto](#addmemberdto) |
| DELETE | `/api/v1/workspaces/{ws}/projects/{id}/members/{userId}` | Remove someone from the project |  |  |
| PATCH | `/api/v1/workspaces/{ws}/projects/members/{userId}` | Add someone to and remove them from several projects at once (project lead, manager, admin) |  | [MemberProjectsDto](#memberprojectsdto) |
| POST | `/api/v1/workspaces/{ws}/projects/{id}/import` | Add up to 500 tasks from a spreadsheet |  | [ImportDto](#importdto) |

## Tasks

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/tasks` | Tasks I can see, with filters, sorting and pages | `projectId`?, `assigneeId`?, `status`?, `priority`?, `label`?, `q`?, `sort`?, `dir`?, `page`?, `pageSize`? |  |
| POST | `/api/v1/workspaces/{ws}/tasks` | Create a task (project lead, manager, admin) |  | [CreateTaskDto](#createtaskdto) |
| GET | `/api/v1/workspaces/{ws}/tasks/{id}` | One task with steps, comments, files and history |  |  |
| PATCH | `/api/v1/workspaces/{ws}/tasks/{id}` | Change a task. Assignees may change status and description only. |  | [UpdateTaskDto](#updatetaskdto) |
| DELETE | `/api/v1/workspaces/{ws}/tasks/{id}` | Delete a task. It can be restored for 30 days. |  |  |
| POST | `/api/v1/workspaces/{ws}/tasks/{id}/move` | Move a card to a column and position |  | [MoveTaskDto](#movetaskdto) |
| POST | `/api/v1/workspaces/{ws}/tasks/{id}/restore` | Bring back a deleted task |  |  |
| POST | `/api/v1/workspaces/{ws}/tasks/{id}/steps` | Add a step |  | [StepDto](#stepdto) |
| PATCH | `/api/v1/workspaces/{ws}/tasks/{id}/steps/{stepId}` | Tick or rename a step |  | [UpdateStepDto](#updatestepdto) |
| DELETE | `/api/v1/workspaces/{ws}/tasks/{id}/steps/{stepId}` | Delete a step |  |  |
| POST | `/api/v1/workspaces/{ws}/tasks/{id}/comments` | Comment. "@Full Name" notifies that person. |  | [CommentDto](#commentdto) |
| POST | `/api/v1/workspaces/{ws}/tasks/{id}/comments/files` | Comment with files attached (up to 10). The text may be empty when there are files. |  | form with `file` |
| DELETE | `/api/v1/workspaces/{ws}/tasks/{id}/comments/{commentId}` | Delete a comment |  |  |

## Search

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/search` | Find tasks, projects, people and chat messages | `q` |  |

## Saved filters

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/filters` | My saved filters |  |  |
| POST | `/api/v1/workspaces/{ws}/filters` | Save the current filter |  | [SaveFilterDto](#savefilterdto) |
| DELETE | `/api/v1/workspaces/{ws}/filters/{id}` | Delete a saved filter |  |  |

## Chat

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/channels` | Conversations I can read, with unread counts |  |  |
| POST | `/api/v1/workspaces/{ws}/channels/direct` | Open a direct conversation with someone |  | [DirectDto](#directdto) |
| POST | `/api/v1/workspaces/{ws}/channels/group` | Start a group conversation |  | [GroupDto](#groupdto) |
| PATCH | `/api/v1/workspaces/{ws}/channels/{id}/group` | Rename a group, add people or take them out |  | [UpdateGroupDto](#updategroupdto) |
| POST | `/api/v1/workspaces/{ws}/channels/{id}/leave` | Leave a group. The last person to leave deletes it. |  |  |
| GET | `/api/v1/workspaces/{ws}/channels/{id}/messages` | Messages of a conversation or one thread, 50 at a time, oldest first | `before`?, `thread`? |  |
| POST | `/api/v1/workspaces/{ws}/channels/{id}/messages` | Send a message |  | [MessageDto](#messagedto) |
| POST | `/api/v1/workspaces/{ws}/channels/{id}/messages/files` | Send a message with files (up to 10). The text may be empty when there are files. |  | form with `file` |
| GET | `/api/v1/workspaces/{ws}/channels/{id}/files/{fileId}` | Download a file sent in a conversation. With ?inline=1, PNG, JPEG, GIF and WebP pictures and voice messages are shown instead. | `inline` |  |
| GET | `/api/v1/workspaces/{ws}/channels/{id}/messages/{messageId}` | One message |  |  |
| PATCH | `/api/v1/workspaces/{ws}/channels/{id}/messages/{messageId}` | Edit my message |  | [EditMessageDto](#editmessagedto) |
| DELETE | `/api/v1/workspaces/{ws}/channels/{id}/messages/{messageId}` | Remove my message (admins: any message outside direct chats) |  |  |
| POST | `/api/v1/workspaces/{ws}/channels/{id}/messages/{messageId}/reactions` | Add my reaction, or take it back |  | [ReactionDto](#reactiondto) |
| PUT | `/api/v1/workspaces/{ws}/channels/{id}/messages/{messageId}/pin` | Pin or unpin a message |  | [PinDto](#pindto) |
| PUT | `/api/v1/workspaces/{ws}/channels/{id}/messages/{messageId}/task` | Link the task that was made from a message |  | [LinkTaskDto](#linktaskdto) |
| GET | `/api/v1/workspaces/{ws}/channels/{id}/pins` | Pinned messages, newest pin first |  |  |
| POST | `/api/v1/workspaces/{ws}/channels/{id}/meeting` | Post a link to a new video room |  |  |
| POST | `/api/v1/workspaces/{ws}/channels/{id}/summary` | Summarize what was said since a moment (needs ANTHROPIC_API_KEY) |  | [SummaryDto](#summarydto) |
| GET | `/api/v1/workspaces/{ws}/channels/{id}/reads` | When the other people last read this conversation |  |  |
| PUT | `/api/v1/workspaces/{ws}/channels/{id}/mute` | Mute or unmute a conversation for me |  | [MuteDto](#mutedto) |
| POST | `/api/v1/workspaces/{ws}/channels/{id}/read` | Mark a conversation as read |  |  |

## Files

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/projects/{id}/files` | Files attached to tasks in a project |  |  |
| POST | `/api/v1/workspaces/{ws}/tasks/{id}/files` | Attach a file to a task |  | form with `file` |
| GET | `/api/v1/workspaces/{ws}/files/{id}` | Download a file. With ?inline=1, PNG, JPEG, GIF and WebP pictures are shown instead. | `inline` |  |
| DELETE | `/api/v1/workspaces/{ws}/files/{id}` | Delete a file (who added it, or who manages the project) |  |  |

## Home and reports

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/overview` | All tasks I can see, in short form |  |  |
| GET | `/api/v1/workspaces/{ws}/activity` | Latest activity in my projects |  |  |
| GET | `/api/v1/workspaces/{ws}/reports` | Finished work against plan (team lead and up, Pro plan) |  |  |
| GET | `/api/v1/workspaces/{ws}/workload` | Open tasks per person and day (team lead and up, Pro plan) |  |  |
| GET | `/api/v1/workspaces/{ws}/export.csv` | All tasks I can see as a CSV file |  |  |
| GET | `/api/v1/workspaces/{ws}/audit` | Audit log (admin, Business plan) |  |  |

## Notifications

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/notifications` | My notifications, newest first | `show`?, `page`? |  |
| POST | `/api/v1/workspaces/{ws}/notifications/read` | Mark some or all as read |  | [ReadBody](#readbody) |
| GET | `/api/v1/workspaces/{ws}/notifications/settings` | What I am told about, and where |  |  |
| PATCH | `/api/v1/workspaces/{ws}/notifications/settings` | Turn one notification on or off |  | [PrefBody](#prefbody) |

## Attendance

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/attendance` | Clock-in and clock-out times with EOD reports, newest first (own; team leads their people; HR, manager, admin, founder everyone) | `userId`?, `day`?, `page`? |  |
| GET | `/api/v1/workspaces/{ws}/attendance/me` | Am I clocked in? |  |  |
| POST | `/api/v1/workspaces/{ws}/attendance/clock-in` | Start my working day |  |  |
| POST | `/api/v1/workspaces/{ws}/attendance/clock-out` | Send my EOD report and end my working day |  | [ClockOutDto](#clockoutdto) |
| PATCH | `/api/v1/workspaces/{ws}/attendance/{id}` | Correct anyone's clock-in or clock-out time (HR, admin, founder) |  | [CorrectDto](#correctdto) |

## Connected apps

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| GET | `/api/v1/workspaces/{ws}/integrations/slack` | Is Slack connected? |  |  |
| PUT | `/api/v1/workspaces/{ws}/integrations/slack` | Connect Slack with an incoming webhook |  | [SlackDto](#slackdto) |
| DELETE | `/api/v1/workspaces/{ws}/integrations/slack` | Disconnect Slack |  |  |
| POST | `/api/v1/workspaces/{ws}/integrations/slack/test` | Send a test message |  |  |

## Demo

| Method | Path | What it does | Query | Body |
|---|---|---|---|---|
| POST | `/api/v1/demo/login` | Open the shared demo as one of the six roles (DEMO_MODE only) |  | [DemoDto](#demodto) |

## Bodies

### CreateOrgDto

| Field | Required | Value |
|---|---|---|
| `industry` | no | string, up to 80 |
| `teamSize` | no | string, up to 20 |
| `country` | no | string, up to 80 |
| `website` | no | string, up to 200 |
| `phone` | no | string, up to 40 |
| `address` | no | string, up to 300 |
| `name` | yes | string, up to 60 |

### UpdateOrgDto

| Field | Required | Value |
|---|---|---|
| `industry` | no | string, up to 80 |
| `teamSize` | no | string, up to 20 |
| `country` | no | string, up to 80 |
| `website` | no | string, up to 200 |
| `phone` | no | string, up to 40 |
| `address` | no | string, up to 300 |
| `name` | no | string, up to 60 |

### NameDto

| Field | Required | Value |
|---|---|---|
| `name` | yes | string, up to 60 |

### UpdateMemberDto

| Field | Required | Value |
|---|---|---|
| `role` | no | `EMPLOYEE`, `HR`, `TEAM_LEAD`, `MANAGER`, `ADMIN`, `FOUNDER` |
| `jobTitle` | no | string, up to 80 |

### InviteDto

| Field | Required | Value |
|---|---|---|
| `email` | yes | string (email) |
| `name` | no | string, up to 80 |
| `role` | yes | `EMPLOYEE`, `HR`, `TEAM_LEAD`, `MANAGER`, `ADMIN`, `FOUNDER` |
| `jobTitle` | no | string, up to 80 |

### PlanDto

| Field | Required | Value |
|---|---|---|
| `plan` | yes | `PRO`, `BUSINESS` |
| `yearly` | yes | boolean |

### CreateProjectDto

| Field | Required | Value |
|---|---|---|
| `name` | yes | string, up to 80 |
| `about` | no | string, up to 600 |
| `isPrivate` | no | boolean |
| `color` | no | `#00B3CC`, `#00835B`, `#FF5FA2`, `#FF8A1F`, `#7A35E8`, `#2733E6`, `#9A3412`, `#52606D` |
| `template` | no | `blank`, `launch`, `client`, `sprint`. Adds starter tasks |

### UpdateProjectDto

| Field | Required | Value |
|---|---|---|
| `name` | no | string, up to 80 |
| `about` | no | string, up to 600 |
| `isPrivate` | no | boolean |
| `color` | no | `#00B3CC`, `#00835B`, `#FF5FA2`, `#FF8A1F`, `#7A35E8`, `#2733E6`, `#9A3412`, `#52606D` |
| `leadId` | no | string. Must be a team lead, manager or admin |

### AddMemberDto

| Field | Required | Value |
|---|---|---|
| `userId` | yes | string |

### MemberProjectsDto

| Field | Required | Value |
|---|---|---|
| `add` | yes | list of string. Projects to add the person to |
| `remove` | yes | list of string. Projects to remove the person from |

### ImportRowDto

| Field | Required | Value |
|---|---|---|
| `title` | yes | string, up to 200 |
| `description` | no | string, up to 5000 |
| `status` | no | string, up to 20. To do, In progress, In review or Done |
| `priority` | no | string, up to 20. None, Low, Medium or High |
| `label` | no | string, up to 40 |
| `assignee` | no | string (email). Email of someone in the workspace |
| `start` | no | string (date) |
| `due` | no | string (date) |

### ImportDto

| Field | Required | Value |
|---|---|---|
| `rows` | yes | list of ImportRowDto |

### CreateTaskDto

| Field | Required | Value |
|---|---|---|
| `description` | no | string, up to 10000 |
| `status` | no | `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE` |
| `priority` | no | `0`, `1`, `2`, `3`. 0 none, 1 low, 2 medium, 3 high |
| `label` | no | `Planning`, `Content`, `Design`, `Engineering`, `Quality`, `Research` |
| `start` | no | string (date) |
| `due` | no | string (date) |
| `assigneeId` | no | string or null |
| `dependsOnId` | no | string (uuid) or null. Task in the same project that has to finish first |
| `projectId` | yes | string (uuid) |
| `title` | yes | string, up to 200 |

### UpdateTaskDto

| Field | Required | Value |
|---|---|---|
| `title` | no | string, up to 200 |
| `description` | no | string, up to 10000 |
| `status` | no | `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE` |
| `priority` | no | `0`, `1`, `2`, `3`. 0 none, 1 low, 2 medium, 3 high |
| `label` | no | `Planning`, `Content`, `Design`, `Engineering`, `Quality`, `Research` |
| `start` | no | string (date) |
| `due` | no | string (date) |
| `assigneeId` | no | string or null |
| `dependsOnId` | no | string (uuid) or null. Task in the same project that has to finish first |
| `version` | no | number. Version you last saw. A newer version answers 409. |

### MoveTaskDto

| Field | Required | Value |
|---|---|---|
| `status` | yes | `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE` |
| `beforeId` | no | string (uuid) or null. Place it before this task. Leave out for the end of the column. |

### StepDto

| Field | Required | Value |
|---|---|---|
| `text` | yes | string, up to 200 |

### UpdateStepDto

| Field | Required | Value |
|---|---|---|
| `text` | no | string, up to 200 |
| `done` | no | boolean |

### CommentDto

| Field | Required | Value |
|---|---|---|
| `body` | yes | string, up to 5000 |

### SaveFilterDto

| Field | Required | Value |
|---|---|---|
| `name` | yes | string, up to 40 |
| `q` | no | string, up to 100 |
| `assigneeId` | no | string |
| `priority` | no | `0`, `1`, `2`, `3` |
| `label` | no | `Planning`, `Content`, `Design`, `Engineering`, `Quality`, `Research` |

### DirectDto

| Field | Required | Value |
|---|---|---|
| `userId` | yes | string |

### GroupDto

| Field | Required | Value |
|---|---|---|
| `name` | yes | string, up to 60 |
| `userIds` | yes | list of string. User ids of the other people |

### UpdateGroupDto

| Field | Required | Value |
|---|---|---|
| `name` | no | string, up to 60 |
| `add` | no | list of string. User ids to add |
| `remove` | no | list of string. User ids to take out (only by the person who runs the group) |

### MessageDto

| Field | Required | Value |
|---|---|---|
| `replyToId` | no | string (uuid). Message this one answers, shown as a quote |
| `threadId` | no | string (uuid). Message whose thread this one belongs to |
| `body` | yes | string, up to 4000 |

### EditMessageDto

| Field | Required | Value |
|---|---|---|
| `body` | yes | string, up to 4000 |

### ReactionDto

| Field | Required | Value |
|---|---|---|
| `emoji` | yes | `👍`, `❤️`, `😂`, `🎉`, `✅`, `👀`, `🙏`, `🚀` |

### PinDto

| Field | Required | Value |
|---|---|---|
| `pinned` | yes | boolean |

### LinkTaskDto

| Field | Required | Value |
|---|---|---|
| `taskId` | yes | string (uuid) |

### SummaryDto

| Field | Required | Value |
|---|---|---|

### MuteDto

| Field | Required | Value |
|---|---|---|
| `muted` | yes | boolean |

### ReadBody

| Field | Required | Value |
|---|---|---|
| `ids` | no | list of string. Leave out to mark everything as read |

### PrefBody

| Field | Required | Value |
|---|---|---|
| `type` | yes | `MENTION`, `ASSIGNED`, `COMMENT`, `REVIEW`, `DUE`, `DIGEST` |
| `channel` | yes | `inApp`, `email` |
| `on` | yes | boolean |

### ClockOutDto

| Field | Required | Value |
|---|---|---|
| `report` | yes | string, up to 5000. What was completed today |

### CorrectDto

| Field | Required | Value |
|---|---|---|
| `clockIn` | no | string (date-time) |
| `clockOut` | no | string (date-time). Also ends a day that is still open |
| `day` | no | string (date). The calendar day it counts for, when the clock-in moves to another day |

### SlackDto

| Field | Required | Value |
|---|---|---|
| `url` | yes | string, up to 300. Incoming webhook address from Slack |

### DemoDto

| Field | Required | Value |
|---|---|---|
| `role` | yes | `EMPLOYEE`, `HR`, `TEAM_LEAD`, `MANAGER`, `ADMIN`, `FOUNDER` |
