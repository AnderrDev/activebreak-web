import { buildRegisterRequest } from './register-rules';

describe('register rules', () => {
  it('sends the minutes when completed and never sends performedAt', () => {
    const body = buildRegisterRequest({
      userId: 3,
      breakId: 7,
      completed: true,
      actualDurationMinutes: 4,
    });
    expect(body).toEqual({ userId: 3, breakId: 7, completed: true, actualDurationMinutes: 4 });
    expect('performedAt' in body).toBe(false);
  });

  it('forces 0 minutes when the break was not completed', () => {
    expect(
      buildRegisterRequest({ userId: 3, breakId: 7, completed: false, actualDurationMinutes: 4 }),
    ).toEqual({ userId: 3, breakId: 7, completed: false, actualDurationMinutes: 0 });
  });
});
