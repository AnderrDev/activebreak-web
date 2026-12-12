import { ToastService } from './toast.service';

describe('ToastService', () => {
  it('queues success, error and info toasts with ids', () => {
    const service = new ToastService();
    service.success('Guardado');
    service.error('Falló');
    service.info('Aviso');
    const toasts = service.toasts();
    expect(toasts.map((t) => t.kind)).toEqual(['success', 'error', 'info']);
    expect(toasts.map((t) => t.message)).toEqual(['Guardado', 'Falló', 'Aviso']);
    expect(new Set(toasts.map((t) => t.id)).size).toBe(3);
  });

  it('keeps errors on screen longer than other toasts', () => {
    const service = new ToastService();
    service.success('a');
    service.error('b');
    const [success, error] = service.toasts();
    expect(error.delay).toBeGreaterThan(success.delay);
  });

  it('dismisses one toast and clears all', () => {
    const service = new ToastService();
    service.info('a');
    service.info('b');
    service.dismiss(service.toasts()[0].id);
    expect(service.toasts().map((t) => t.message)).toEqual(['b']);
    service.clear();
    expect(service.toasts()).toEqual([]);
  });

  it('keeps only the latest four toasts', () => {
    const service = new ToastService();
    for (let i = 1; i <= 6; i += 1) service.info(`t${i}`);
    expect(service.toasts().map((t) => t.message)).toEqual(['t3', 't4', 't5', 't6']);
  });
});
