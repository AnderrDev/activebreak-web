import { Weekday } from './enums';

export interface Reminder {
  id: number;
  userId: number;
  /** 15-240. */
  frequencyMinutes: number;
  /** 'HH:mm' (24 h). */
  startTime: string;
  /** 'HH:mm' (24 h), later than `startTime`. */
  endTime: string;
  active: boolean;
}

export interface ReminderDay {
  id: number;
  reminderId: number;
  weekday: Weekday;
}

export interface ReminderCreateRequest {
  userId: number;
  frequencyMinutes: number;
  startTime: string;
  endTime: string;
  active?: boolean;
}
export type ReminderUpdateRequest = Partial<ReminderCreateRequest>;

export interface ReminderDaysCreateRequest {
  reminderId: number;
  weekdays: Weekday[];
}
