/** Writes docs/API.md and docs/openapi.json from the running code, so the reference always matches it. Usage: npm run docs:api */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.LOG_LEVEL = 'silent';
process.env.REDIS_URL = '';
const { createApp } = await import('../dist/create-app.js');
const { app, docs } = await createApp();
const out = join(dirname(fileURLToPath(import.meta.url)), '../../../docs');
const name = (ref) => ref.split('/').pop();
const type = (p) => {
  if (p.$ref) return name(p.$ref);
  if (p.allOf) return type(p.allOf[0]);
  if (p.enum) return p.enum.map((v) => `\`${v}\``).join(', ');
  if (p.type === 'array') return `list of ${type(p.items ?? {})}`;
  return `${p.type ?? 'value'}${p.format ? ` (${p.format})` : ''}${p.maxLength ? `, up to ${p.maxLength}` : ''}`;
};

const groups = new Map();
for (const [path, methods] of Object.entries(docs.paths)) {
  for (const [method, op] of Object.entries(methods)) {
    const tag = op.tags?.[0] ?? 'Other';
    if (!groups.has(tag)) groups.set(tag, []);
    groups.get(tag).push({ method: method.toUpperCase(), path, op });
  }
}
const lines = [
  '# API reference', '',
  'Made from the code by `npm run docs:api`. The same reference with a "Try it" button is at http://localhost:4000/api/docs while the API runs in development.', '',
  '## Basics', '',
  '- Base address: `/api/v1`. `{ws}` is a workspace id from `GET /api/v1/me`.',
  '- The login is an HttpOnly cookie. Login routes come from Better Auth: `POST /api/auth/sign-up/email` `{ name, email, password }`, `POST /api/auth/sign-in/email` `{ email, password }`, `POST /api/auth/sign-out`, `GET /api/auth/get-session`, `POST /api/auth/request-password-reset` `{ email, redirectTo }`, `POST /api/auth/reset-password` `{ token, newPassword }`, `POST /api/auth/change-password` `{ currentPassword, newPassword, revokeOtherSessions }`.',
  '- Requests with a login cookie that change something must come from the website itself (`Origin` header).',
  '- Errors: `{ "error": { "code": "invalid", "message": "...", "fields": { "title": "..." } } }`. Main codes: `invalid` 400, `signed_out` 401, `forbidden` 403, `not_found` 404, `plan_limit` 409, `version` 409, `too_many_requests` 429, `server_error` 500.',
  '- Send `x-today: YYYY-MM-DD` so "today" is the day where the person is.',
  '- Unknown fields are refused.', '',
  '## Live updates (Socket.IO)', '',
  'Connect to the API address with the login cookie and `auth: { workspaceId }`.', '',
  '| Direction | Event | Content |', '|---|---|---|',
  '| to the browser | `live` | `{ type: "project", projectId }`, `{ type: "workspace" }`, `{ type: "notification" }`, `{ type: "message", channelId }`, `{ type: "attendance" }` or `{ type: "removed" }`. Load the data again through the API. |',
  '| to the browser | `presence` | ids of the people who are online |',
  '| to the browser | `typing` | `{ channelId, name }` |',
  '| to the server | `typing` | channel id |', '',
];
for (const [tag, list] of groups) {
  lines.push(`## ${tag}`, '', '| Method | Path | What it does | Query | Body |', '|---|---|---|---|---|');
  for (const { method, path, op } of list) {
    const query = (op.parameters ?? []).filter((p) => p.in === 'query').map((p) => `\`${p.name}\`${p.required ? '' : '?'}`).join(', ');
    const body = Object.values(op.requestBody?.content ?? {})[0]?.schema;
    lines.push(`| ${method} | \`${path}\` | ${op.summary ?? ''} | ${query} | ${body?.$ref ? `[${name(body.$ref)}](#${name(body.$ref).toLowerCase()})` : body ? 'form with `file`' : ''} |`);
  }
  lines.push('');
}
lines.push('## Bodies', '');
for (const [title, s] of Object.entries(docs.components?.schemas ?? {})) {
  lines.push(`### ${title}`, '', '| Field | Required | Value |', '|---|---|---|');
  for (const [k, p] of Object.entries(s.properties ?? {})) lines.push(`| \`${k}\` | ${s.required?.includes(k) ? 'yes' : 'no'} | ${type(p)}${p.nullable ? ' or null' : ''}${p.description ? `. ${p.description}` : ''} |`);
  lines.push('');
}
await mkdir(out, { recursive: true });
await writeFile(join(out, 'API.md'), lines.join('\n'));
await writeFile(join(out, 'openapi.json'), JSON.stringify(docs, null, 2));
await app.close();
console.log(`Wrote docs/API.md with ${[...groups.values()].flat().length} endpoints`);
process.exit(0);
