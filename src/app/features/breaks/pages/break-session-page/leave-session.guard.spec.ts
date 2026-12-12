import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { ConfirmDialog } from '@core/feedback/confirm-dialog';
import { LeaveSessionAware, leaveSessionGuard } from './leave-session.guard';

function run(blocked: boolean, confirmed = true) {
  const confirm = vi.fn(() => Promise.resolve(confirmed));
  TestBed.configureTestingModule({
    providers: [{ provide: ConfirmDialog, useValue: { confirm } }],
  });
  const page: LeaveSessionAware = { leaveBlocked: () => blocked };
  const result = TestBed.runInInjectionContext(() =>
    leaveSessionGuard(
      page,
      {} as ActivatedRouteSnapshot,
      {} as RouterStateSnapshot,
      {} as RouterStateSnapshot,
    ),
  );
  return { confirm, result };
}

describe('leaveSessionGuard', () => {
  it('lets the user go without asking when nothing is lost', () => {
    const { confirm, result } = run(false);
    expect(result).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks first while the break runs, with «Seguir con la pausa» as the safe choice', async () => {
    const { confirm, result } = run(true, false);
    expect(await result).toBe(false);
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        body: 'Si sales ahora, la pausa no se registra.',
        confirmLabel: 'Salir sin registrar',
        cancelLabel: 'Seguir con la pausa',
        focusCancel: true,
      }),
    );
  });

  it('lets the user go after «Salir sin registrar»', async () => {
    const { result } = run(true, true);
    expect(await result).toBe(true);
  });
});
