import { FormControl, FormGroup } from '@angular/forms';
import {
  goalDatesValidator,
  matchValidator,
  nameValidator,
  passwordValidator,
  taxIdValidator,
  textValidator,
  timeRangeValidator,
  videoFileValidator,
} from './validators';

const messageOf = (control: FormControl, key: string): string | undefined =>
  (control.errors?.[key] as { message: string } | undefined)?.message;

const tick = () => new Promise<void>((resolve) => queueMicrotask(resolve));

describe('nameValidator', () => {
  const control = (value: string) => new FormControl(value, { validators: [nameValidator()] });

  it('accepts names of 5-150 letters with single spaces', () => {
    expect(control('Ana Torres').valid).toBe(true);
    expect(control('José Ñandú Pérez').valid).toBe(true);
    expect(control('  Ana Torres  ').valid).toBe(true);
  });

  it('ignores empty values (required handles them)', () => {
    expect(control('').valid).toBe(true);
  });

  it('rejects too short or too long names', () => {
    expect(messageOf(control('Ana'), 'name')).toContain('entre 5 y 150');
    expect(messageOf(control('a'.repeat(151)), 'name')).toContain('entre 5 y 150');
  });

  it('rejects digits, punctuation and double spaces', () => {
    expect(messageOf(control('Ana Torres 2'), 'name')).toContain('letras y espacios simples');
    expect(control("Ana O'Neil").invalid).toBe(true);
    expect(control('Ana  Ruiz').invalid).toBe(true);
  });
});

describe('passwordValidator', () => {
  const control = (value: string) => new FormControl(value, { validators: [passwordValidator()] });

  it('accepts 8-64 characters with a letter and a number', () => {
    expect(control('Clave1234').valid).toBe(true);
    expect(control('abcdefg1').valid).toBe(true);
  });

  it('rejects wrong length', () => {
    expect(messageOf(control('Ab1'), 'password')).toContain('entre 8 y 64');
    expect(messageOf(control('a1'.repeat(33)), 'password')).toContain('entre 8 y 64');
  });

  it('rejects passwords without letter, without number or with spaces', () => {
    expect(control('12345678').invalid).toBe(true);
    expect(control('abcdefgh').invalid).toBe(true);
    expect(messageOf(control('Clave 1234'), 'password')).toContain('sin espacios');
  });

  it('ignores empty values', () => {
    expect(control('').valid).toBe(true);
  });
});

describe('matchValidator', () => {
  function build() {
    return new FormGroup({
      password: new FormControl('', { nonNullable: true }),
      confirm: new FormControl('', { nonNullable: true, validators: [matchValidator('password')] }),
    });
  }

  it('is valid when both values are equal and ignores empty confirmation', () => {
    const form = build();
    expect(form.controls.confirm.valid).toBe(true);
    form.patchValue({ password: 'Clave1234', confirm: 'Clave1234' });
    expect(form.controls.confirm.valid).toBe(true);
  });

  it('flags a mismatch with a Spanish message', () => {
    const form = build();
    form.patchValue({ password: 'Clave1234', confirm: 'Otra1234' });
    expect(messageOf(form.controls.confirm, 'mismatch')).toBe('Las contraseñas no coinciden.');
  });

  it('re-validates the confirmation when the password changes afterwards', async () => {
    const form = build();
    await tick();
    form.controls.confirm.setValue('Clave1234');
    form.controls.password.setValue('Clave1234');
    expect(form.controls.confirm.valid).toBe(true);
    form.controls.password.setValue('Distinta99');
    expect(form.controls.confirm.hasError('mismatch')).toBe(true);
    expect(form.valid).toBe(false);
  });
});

describe('taxIdValidator', () => {
  const control = (value: string) => new FormControl(value, { validators: [taxIdValidator()] });

  it('accepts NITs with a correct check digit', () => {
    expect(control('900123456-8').valid).toBe(true);
    expect(control('860034313-7').valid).toBe(true);
  });

  it('rejects a wrong check digit', () => {
    expect(messageOf(control('900123456-7'), 'taxId')).toContain('dígito de verificación');
  });

  it('rejects a wrong format and ignores empty values', () => {
    expect(messageOf(control('900123456'), 'taxId')).toContain('formato');
    expect(control('').valid).toBe(true);
  });
});

describe('timeRangeValidator', () => {
  function build(start = '08:00', end = '17:00') {
    return new FormGroup({
      startTime: new FormControl(start, { nonNullable: true }),
      endTime: new FormControl(end, {
        nonNullable: true,
        validators: [timeRangeValidator('startTime')],
      }),
    });
  }

  it('accepts an end later than the start', () => {
    const form = build();
    form.controls.endTime.setValue('17:30');
    expect(form.controls.endTime.valid).toBe(true);
  });

  it('rejects an end equal to or earlier than the start (no midnight crossing)', () => {
    const form = build();
    form.controls.endTime.setValue('08:00');
    expect(messageOf(form.controls.endTime, 'timeRange')).toContain('posterior');
    form.controls.endTime.setValue('02:00');
    expect(form.controls.endTime.invalid).toBe(true);
  });

  it('rejects values that are not HH:mm', () => {
    const form = build();
    form.controls.endTime.setValue('25:00');
    expect(messageOf(form.controls.endTime, 'timeRange')).toContain('HH:mm');
    form.controls.endTime.setValue('8:00');
    expect(form.controls.endTime.invalid).toBe(true);
  });

  it('re-validates the end when the start changes', async () => {
    const form = build('08:00', '09:00');
    await tick();
    form.controls.endTime.setValue('09:30');
    expect(form.controls.endTime.valid).toBe(true);
    form.controls.startTime.setValue('10:00');
    expect(form.controls.endTime.hasError('timeRange')).toBe(true);
  });
});

describe('goalDatesValidator', () => {
  const today = () => '2026-12-05';

  function build(start: string, end: string) {
    return new FormGroup({
      startDate: new FormControl(start, { nonNullable: true }),
      endDate: new FormControl(end, {
        nonNullable: true,
        validators: [goalDatesValidator('startDate', today)],
      }),
    });
  }

  it('accepts a week from Monday to Sunday', () => {
    const form = build('2026-12-07', '2026-12-13');
    form.controls.endDate.setValue('2026-12-13');
    expect(form.controls.endDate.valid).toBe(true);
  });

  it('accepts a start in the past while the end is today or later', () => {
    const form = build('2026-12-01', '2026-12-05');
    form.controls.endDate.setValue('2026-12-05');
    expect(form.controls.endDate.valid).toBe(true);
  });

  it('rejects an end before the start', () => {
    const form = build('2026-12-10', '2026-12-09');
    form.controls.endDate.setValue('2026-12-09');
    expect(messageOf(form.controls.endDate, 'goalDates')).toContain('igual o posterior');
  });

  it('rejects more than 7 days counting both ends', () => {
    const form = build('2026-12-07', '2026-12-14');
    form.controls.endDate.setValue('2026-12-14');
    expect(messageOf(form.controls.endDate, 'goalDates')).toContain('máximo 7 días');
  });

  it('rejects an end in the past', () => {
    const form = build('2026-11-25', '2026-12-04');
    form.controls.endDate.setValue('2026-12-04');
    expect(messageOf(form.controls.endDate, 'goalDates')).toContain('fecha pasada');
  });

  it('rejects an invalid format and ignores empty values', () => {
    const form = build('2026-12-07', '');
    expect(form.controls.endDate.valid).toBe(true);
    form.controls.endDate.setValue('13/12/2026');
    expect(messageOf(form.controls.endDate, 'goalDates')).toContain('AAAA-MM-DD');
  });

  it('re-validates the end when the start changes', async () => {
    const form = build('2026-12-07', '2026-12-13');
    await tick();
    form.controls.endDate.setValue('2026-12-13');
    expect(form.controls.endDate.valid).toBe(true);
    form.controls.startDate.setValue('2026-12-01');
    expect(form.controls.endDate.hasError('goalDates')).toBe(true);
  });
});

describe('videoFileValidator', () => {
  const MB = 1024 * 1024;
  const control = (file: { type: string; size: number } | null) =>
    new FormControl(file as File | null, { validators: [videoFileValidator()] });

  it('accepts MP4 and WebM up to 50 MB and an empty control', () => {
    expect(control({ type: 'video/mp4', size: 50 * MB }).valid).toBe(true);
    expect(control({ type: 'video/webm', size: MB }).valid).toBe(true);
    expect(control(null).valid).toBe(true);
  });

  it('rejects other types and files over 50 MB', () => {
    expect(messageOf(control({ type: 'video/quicktime', size: MB }), 'videoFile')).toContain(
      'MP4 o WebM',
    );
    expect(messageOf(control({ type: 'video/mp4', size: 51 * MB }), 'videoFile')).toContain(
      '50 MB',
    );
  });
});

describe('textValidator', () => {
  it('uses the given key, label and pattern message', () => {
    const control = new FormControl('Ab', {
      validators: [
        textValidator(
          'role',
          { min: 3, max: 40, pattern: /^[a-z_]+$/ },
          'El rol',
          'Solo minúsculas.',
        ),
      ],
    });
    expect(messageOf(control, 'role')).toBe('El rol debe tener entre 3 y 40 caracteres.');
    control.setValue('Abc');
    expect(messageOf(control, 'role')).toBe('Solo minúsculas.');
    control.setValue('abc_d');
    expect(control.valid).toBe(true);
  });
});
