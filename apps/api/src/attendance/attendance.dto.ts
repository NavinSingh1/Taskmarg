import { EOD_MAX } from '@trestle/shared';
import { Day, Id, Moment, Text, Whole } from '../common/fields.js';

export class ClockOutDto {
  @Text({ min: 1, max: EOD_MAX, about: 'What was completed today' }) report: string;
}
/** Only what is sent changes. */
export class CorrectDto {
  @Moment({ optional: true }) clockIn?: string;
  @Moment({ optional: true, about: 'Also ends a day that is still open' }) clockOut?: string;
  @Day({ optional: true, about: 'The calendar day it counts for, when the clock-in moves to another day' }) day?: string;
}
export class AttendanceQuery {
  @Id({ optional: true }) userId?: string;
  @Day({ optional: true }) day?: string;
  @Whole({ min: 1, max: 100_000, optional: true }) page?: number;
}
