'use client';
import { useQueryClient } from '@tanstack/react-query';
import { EOD_MAX } from '@trestle/shared';
import { useEffect, useState } from 'react';
import { keys, useMyAttendance } from '@/hooks/queries';
import { type Space, useSpace } from '@/hooks/space';
import { api } from '@/lib/api';
import { addDays, clock, dayOf, daysBetween, long, today, worked } from '@/lib/dates';
import type { Attendance } from '@/lib/types';
import { Field, FormError, useForm } from '@/components/ui/form';
import { Icon } from '@/components/ui/icon';
import { ModalHead, useUi } from '@/components/ui/overlay';

/** The current time, renewed twice a minute, for working time that is still running. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  return now;
}

function ClockOut({ space, entry }: { space: Space; entry: Attendance }) {
  const { close, toast } = useUi();
  const client = useQueryClient();
  const now = useNow();
  const finished = space.tasks.filter((t) => t.assigneeId === space.me.id && t.completedOn === today());
  const f = useForm({
    check: (v): Record<string, string> => (v.report ? {} : { report: 'Write what you completed today.' }),
    send: async (v) => {
      const done = await api.post<Attendance>(`/workspaces/${space.id}/attendance/clock-out`, { report: v.report });
      await client.invalidateQueries({ queryKey: keys.attendance(space.id) });
      close();
      toast(`Clocked out at ${clock(done.clockOut!)}. You worked ${worked(done.clockIn, done.clockOut!)}.`);
    },
  });
  return (
    <>
      <ModalHead>Today&apos;s EOD report</ModalHead>
      <p className="muted">You clocked in at {clock(entry.clockIn)} and have worked {worked(entry.clockIn, now)}. Sending the report clocks you out.</p>
      <form {...f.form} className="gap" style={{ gap: 16 }}>
        <Field label="What did you complete today?" error={f.fields.report} hint={finished.length ? 'The tasks you finished today are filled in. Change or add anything.' : undefined}>
          {(p) => <textarea {...p} className="in" name="report" rows={9} maxLength={EOD_MAX} defaultValue={finished.map((t) => `- ${t.title} (${t.code})`).join('\n').slice(0, EOD_MAX)} data-autofocus />}
        </Field>
        <FormError>{f.error}</FormError>
        <div className="row"><button className="btn main" disabled={f.busy}>Submit and clock out</button><button type="button" className="btn" onClick={close}>Keep working</button></div>
      </form>
    </>
  );
}

/** A moment as a date and time field shows it, in the reader's own time zone. */
const local = (time: string) => `${dayOf(time)}T${clock(time)}`;

/** HR, admins and founders correct someone's times, or end a day that was never clocked out. */
export function CorrectTimes({ space, entry }: { space: Space; entry: Attendance }) {
  const { close, toast } = useUi();
  const client = useQueryClient();
  const { clockIn, clockOut, day, user } = entry;
  const was = { in: local(clockIn), out: clockOut ? local(clockOut) : '' };
  const f = useForm({
    check: (v): Record<string, string> => {
      const now = Date.now();
      if (!v.clockIn) return { clockIn: 'Enter the date and time.' };
      if (new Date(v.clockIn).getTime() > now) return { clockIn: 'This time is in the future.' };
      if (!v.clockOut) return clockOut ? { clockOut: 'Enter the date and time.' } : {};
      if (new Date(v.clockOut).getTime() > now) return { clockOut: 'This time is in the future.' };
      return v.clockOut <= v.clockIn ? { clockOut: 'Clock-out must be after clock-in.' } : {};
    },
    send: async (v) => {
      // The fields have no seconds, so a time that was not touched is not sent.
      const moved = daysBetween(dayOf(clockIn), v.clockIn!.slice(0, 10));
      const change = {
        ...(v.clockIn !== was.in ? { clockIn: new Date(v.clockIn!).toISOString() } : {}),
        ...(v.clockOut !== was.out ? { clockOut: new Date(v.clockOut!).toISOString() } : {}),
        ...(moved ? { day: addDays(day, moved) } : {}),
      };
      if (Object.keys(change).length) {
        await api.patch(`/workspaces/${space.id}/attendance/${entry.id}`, change);
        await client.invalidateQueries({ queryKey: keys.attendance(space.id) });
        toast(`Times for ${user.name} saved`);
      }
      close();
    },
  });
  return (
    <>
      <ModalHead>Edit times</ModalHead>
      <p className="muted">{user.name}, {long(day)}. The change is written to the audit log. The EOD report stays as it was sent.</p>
      <form {...f.form} className="gap" style={{ gap: 16 }}>
        <div className="opts">
          <Field label="Clock in" error={f.fields.clockIn}>{(p) => <input {...p} className="in" type="datetime-local" name="clockIn" defaultValue={was.in} data-autofocus />}</Field>
          <Field label="Clock out" error={f.fields.clockOut} hint={clockOut ? undefined : 'Leave empty while they are still working.'}>{(p) => <input {...p} className="in" type="datetime-local" name="clockOut" defaultValue={was.out} />}</Field>
        </div>
        <FormError>{f.error}</FormError>
        <div className="row"><button className="btn main" disabled={f.busy}>Save times</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
      </form>
    </>
  );
}

/** Starts the working day, or opens the EOD report that ends it. */
export function ClockButton({ className = '' }: { className?: string }) {
  const space = useSpace();
  const client = useQueryClient();
  const { modal, toast, fail } = useUi();
  const { data } = useMyAttendance(space.id);
  const [busy, setBusy] = useState(false);
  if (!data) return null;
  const { open } = data;
  const clockIn = async () => {
    setBusy(true);
    try {
      const entry = await api.post<Attendance>(`/workspaces/${space.id}/attendance/clock-in`);
      toast(`Clocked in at ${clock(entry.clockIn)}`);
    } catch (e) { fail(e); }
    // Also after a refusal: the day may have been started in another tab.
    await client.invalidateQueries({ queryKey: keys.attendance(space.id) });
    setBusy(false);
  };
  return open
    ? <button className={`btn clockout ${className}`} title={`Clocked in at ${clock(open.clockIn)}`} onClick={() => modal(<ClockOut space={space} entry={open} />)}><Icon name="clock" />Clock out</button>
    : <button className={`btn ${className}`} disabled={busy} onClick={clockIn}><Icon name="clock" />Clock in</button>;
}
