import { Injectable } from '@nestjs/common';
import { AccessService } from '../access/access.service.js';
import type { Ctx } from '../access/context.js';
import { daysBetween, toDate, toDay } from '../common/dates.js';
import { conflict, invalid, notFound } from '../common/errors.js';
import { PrismaService } from '../common/prisma.service.js';
import { type Attendance, Prisma } from '../generated/prisma/client.js';
import { HistoryService } from '../insights/history.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { AttendanceQuery, CorrectDto } from './attendance.dto.js';

const PAGE = 25;
const WHO = { user: { select: { id: true, name: true } } } as const;
const stamp = (time: Date) => time.toISOString().slice(0, 16).replace('T', ' ');
const view = ({ workspaceId: _ws, userId: _user, day, ...entry }: Attendance & { user: { id: string; name: string } }) => ({ ...entry, day: toDay(day) });

/** Working days: clocking in, clocking out with an end-of-day report, and the list of both. Times come from the server's clock, unless HR, an admin or a founder corrects them. */
@Injectable()
export class AttendanceService {
  constructor(private readonly db: PrismaService, private readonly access: AccessService, private readonly history: HistoryService, private readonly live: RealtimeService) {}

  async list(ctx: Ctx, { userId, day, page = 1 }: AttendanceQuery) {
    const where: Prisma.AttendanceWhereInput = { AND: [this.access.visibleAttendance(ctx), { ...(userId ? { userId } : {}), ...(day ? { day: this.day(day) } : {}) }] };
    const [total, rows] = await Promise.all([
      this.db.attendance.count({ where }),
      this.db.attendance.findMany({ where, include: WHO, orderBy: [{ clockIn: 'desc' }, { id: 'desc' }], skip: (page - 1) * PAGE, take: PAGE }),
    ]);
    return { items: rows.map(view), total, page, pages: Math.max(1, Math.ceil(total / PAGE)) };
  }

  async mine(ctx: Ctx) {
    const open = await this.open(ctx);
    return { open: open && view(open) };
  }

  async clockIn(ctx: Ctx) {
    const entry = await this.db.attendance.create({ data: { workspaceId: ctx.workspaceId, userId: ctx.user.id, day: toDate(ctx.today) }, include: WHO }).catch((e: unknown) => {
      // The database allows one open entry per person, so two quick clicks cannot start two days.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw conflict('already_clocked_in', 'You are already clocked in.');
      throw e;
    });
    await this.changed(ctx);
    return view(entry);
  }

  async clockOut(ctx: Ctx, report: string) {
    const open = await this.open(ctx);
    const { count } = open ? await this.db.attendance.updateMany({ where: { id: open.id, clockOut: null }, data: { clockOut: new Date(), report } }) : { count: 0 };
    if (!open || !count) throw conflict('not_clocked_in', 'You are not clocked in.');
    await this.changed(ctx);
    return view(await this.db.attendance.findUniqueOrThrow({ where: { id: open.id }, include: WHO }));
  }

  /** Corrects someone's times. The report stays as they wrote it, and the audit log keeps the old times. */
  async correct(ctx: Ctx, id: string, dto: CorrectDto) {
    const old = await this.db.attendance.findFirst({ where: { AND: [{ id }, this.access.visibleAttendance(ctx)] }, include: WHO });
    if (!old) throw notFound('Working day');
    const clockIn = dto.clockIn ? this.moment(dto.clockIn, 'clockIn') : old.clockIn;
    const clockOut = dto.clockOut ? this.moment(dto.clockOut, 'clockOut') : old.clockOut;
    const day = dto.day ? this.day(dto.day) : old.day;
    if (clockOut && clockOut <= clockIn) throw invalid('Clock-out must be after clock-in.', dto.clockOut ? 'clockOut' : 'clockIn');
    // A calendar day is never more than one day away from the same moment in UTC.
    if (Math.abs(daysBetween(toDay(clockIn), toDay(day))) > 1) throw invalid('The day does not fit the clock-in time.', 'day');

    // Saved only if the times are still the ones that were checked, for example when the person clocks out right now.
    const { count } = await this.db.attendance.updateMany({ where: { id, clockIn: old.clockIn, clockOut: old.clockOut }, data: { clockIn, clockOut, day } });
    if (!count) throw conflict('changed', 'These times were just changed. Check them and try again.');
    const text = (from: Date, to: Date | null) => `${stamp(from)} to ${to ? stamp(to) : 'open'}`;
    await this.history.audit(ctx, 'attendance.corrected', `${old.user.name}: ${text(old.clockIn, old.clockOut)} changed to ${text(clockIn, clockOut)} (UTC)`);
    await this.changed(ctx, old.userId);
    return view({ ...old, clockIn, clockOut, day });
  }

  private open(ctx: Ctx) {
    return this.db.attendance.findFirst({ where: { workspaceId: ctx.workspaceId, userId: ctx.user.id, clockOut: null }, include: WHO });
  }
  private async changed(ctx: Ctx, userId = ctx.user.id) {
    this.live.toUsers(ctx.workspaceId, await this.access.attendanceAudience(ctx.workspaceId, userId), { type: 'attendance' });
  }
  private moment(value: string, field: string) {
    const time = new Date(value);
    if (Number.isNaN(time.getTime())) throw invalid('That is not a time.', field);
    if (time.getTime() > Date.now()) throw invalid('This time is in the future.', field);
    return time;
  }
  private day(day: string) {
    try { return toDate(day); } catch { throw invalid('That is not a date.', 'day'); }
  }
}
