import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** «No tienes permiso»: shown by `adminGuard` (route `/sin-permiso`) and by screens that get a 403. */
@Component({
  selector: 'ab-forbidden',
  imports: [RouterLink],
  template: `
    <section
      class="ab-state-card card text-center mx-auto mt-4"
      aria-labelledby="ab-forbidden-title"
    >
      <div class="card-body py-4">
        <i class="bi bi-exclamation-circle fs-4 text-warning" aria-hidden="true"></i>
        <h1 class="h6 fw-bold my-2" id="ab-forbidden-title">
          No tienes permiso para ver esta página
        </h1>
        <a class="btn btn-outline-primary btn-sm" routerLink="/inicio">Ir al inicio</a>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Forbidden {}
