import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

/**
 * One decorator per kind of field. Each one validates the value and documents it in the API reference,
 * so the two can never disagree.
 */
interface Base { optional?: boolean; nullable?: boolean; about?: string }

const presence = ({ optional, nullable }: Base): PropertyDecorator[] => [
  ...(optional ? [IsOptional()] : []),
  ...(nullable ? [ValidateIf((_, v) => v !== null)] : []),
];
const doc = (o: Base, extra: object): PropertyDecorator => ApiProperty({ required: !o.optional, nullable: o.nullable, description: o.about, ...extra } as never);

/** Text with surrounding spaces and control characters removed. */
export const Text = (o: Base & { min?: number; max: number }) =>
  applyDecorators(
    ...presence(o),
    // eslint-disable-next-line no-control-regex
    Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim() : value)),
    IsString(), MinLength(o.min ?? 0, { message: '$property is required' }), MaxLength(o.max),
    doc(o, { type: String, maxLength: o.max }),
  );
export const Email = (o: Base = {}) => applyDecorators(...presence(o), Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)), IsEmail(), MaxLength(200), doc(o, { type: String, format: 'email' }));
/** Better Auth user ids are not UUIDs, so ids are checked by shape only. */
export const Id = (o: Base = {}) => applyDecorators(...presence(o), IsString(), Matches(/^[\w-]{8,64}$/), doc(o, { type: String }));
export const Uuid = (o: Base = {}) => applyDecorators(...presence(o), IsUUID(), doc(o, { type: String, format: 'uuid' }));
export const OneOf = (values: readonly (string | number)[], o: Base = {}) => applyDecorators(...presence(o), ...(typeof values[0] === 'number' ? [Type(() => Number)] : []), IsIn([...values]), doc(o, { enum: [...values] }));
export const Day = (o: Base = {}) => applyDecorators(...presence(o), Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '$property must be a date like 2026-12-31' }), doc(o, { type: String, format: 'date' }));
/** A moment with its time zone, for example 2026-12-31T09:00:00.000Z. */
export const Moment = (o: Base = {}) => applyDecorators(...presence(o), Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/, { message: '$property must be a time like 2026-12-31T09:00:00Z' }), doc(o, { type: String, format: 'date-time' }));
export const Whole = (o: Base & { min: number; max: number }) => applyDecorators(...presence(o), Type(() => Number), IsInt(), Min(o.min), Max(o.max), doc(o, { type: Number, minimum: o.min, maximum: o.max }));
export const Flag = (o: Base = {}) => applyDecorators(...presence(o), IsBoolean(), doc(o, { type: Boolean }));
/** A list of user ids. */
export const People = (o: Base & { max: number }) => applyDecorators(...presence(o), IsArray(), ArrayMaxSize(o.max), Matches(/^[\w-]{8,64}$/, { each: true }), doc(o, { type: [String] }));
export const Ids = (o: Base & { max: number }) => applyDecorators(...presence(o), IsArray(), ArrayMaxSize(o.max), IsUUID(undefined, { each: true }), doc(o, { type: [String] }));
