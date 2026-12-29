import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { PLAN_INFO } from '@trestle/shared';
import type { Ctx } from '../access/context.js';
import { conflict, invalid, tooLarge } from '../common/errors.js';
import type { PrismaService } from '../common/prisma.service.js';
import { env } from '../config/env.js';
import type { StorageService } from './storage.service.js';

/** Most files one comment or chat message can carry. */
export const MAX_FILES = 10;

/** Programs and scripts are refused so the app cannot be used to pass them around. */
const BLOCKED = new Set(['.exe', '.msi', '.bat', '.cmd', '.com', '.scr', '.ps1', '.vbs', '.jar', '.apk', '.dll', '.sh']);

/** Pictures and sound that are safe to show inside the page. SVG is left out because it can carry scripts. */
export const PREVIEWABLE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav']);

export interface Checked { file: Express.Multer.File; fileName: string; mimeType: string; size: number }

/** Checks one upload and returns a safe file name for it. */
export function checkFile(file: Express.Multer.File): Checked {
  // Browsers send the name as UTF-8 bytes that arrive read as Latin-1.
  const fileName = Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/[\u0000-\u001f\u007f/\\"]/g, '_').slice(-160) || 'file';
  if (!file.size) throw invalid(`${fileName} is empty.`, 'file');
  if (file.size > env.files.maxBytes) throw tooLarge(`Files can be up to ${env.files.maxBytes / 1024 / 1024} MB.`);
  if (BLOCKED.has(extname(fileName).toLowerCase())) throw invalid('Programs and scripts cannot be attached.', 'file');
  return { file, fileName, mimeType: (file.mimetype || 'application/octet-stream').slice(0, 120), size: file.size };
}

/** Checks a batch of uploads against the per-message count and the workspace's storage allowance. */
export async function checkFiles(db: PrismaService, ctx: Pick<Ctx, 'workspaceId' | 'plan'>, files: Express.Multer.File[]) {
  if (files.length > MAX_FILES) throw invalid(`Send up to ${MAX_FILES} files at a time.`, 'file');
  const checked = files.map(checkFile);
  const adding = checked.reduce((n, f) => n + f.size, 0);
  if (adding) {
    const [tasks, chat] = await Promise.all([
      db.attachment.aggregate({ where: { workspaceId: ctx.workspaceId }, _sum: { size: true } }),
      db.messageFile.aggregate({ where: { workspaceId: ctx.workspaceId }, _sum: { size: true } }),
    ]);
    if ((tasks._sum.size ?? 0) + (chat._sum.size ?? 0) + adding > PLAN_INFO[ctx.plan].storageMb * 1024 * 1024) throw conflict('plan_limit', 'Your workspace has used all of its file storage.');
  }
  return checked;
}

/** Saves the files and returns their storage keys, in order. If one fails, the ones already saved are removed. */
export async function storeFiles(storage: StorageService, prefix: string, files: Checked[]) {
  const keys: string[] = [];
  try {
    for (const f of files) {
      const key = `${prefix}/${randomUUID()}`;
      await storage.put(key, f.file.buffer, f.mimeType);
      keys.push(key);
    }
  } catch (e) {
    await Promise.all(keys.map((k) => storage.remove(k).catch(() => {})));
    throw e;
  }
  return keys;
}

/** How a file is sent back: pictures and voice messages may be shown in the page when asked for, everything else always downloads. */
export function delivery(file: { fileName: string; mimeType: string }, inline: boolean) {
  const show = inline && PREVIEWABLE.has(file.mimeType);
  return { type: show ? file.mimeType : 'application/octet-stream', disposition: `${show ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.fileName)}` };
}
