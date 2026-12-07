import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** «No encontramos lo que buscas»: unknown routes (`**`) and detail screens whose id does not exist. */
@Component({
  selector: 'ab-not-found',
  imports: [RouterLink],
  template: `
    <section
      class="ab-state-card card text-center mx-auto mt-4"
      aria-labelledby="ab-not-found-title"
    >
      <div class="card-body py-4">
        <i class="bi bi-search fs-4 text-body-secondary" aria-hidden="true"></i>
        <h1 class="h6 fw-bold my-2" id="ab-not-found-title">No encontramos lo que buscas</h1>
        <a class="btn btn-outline-primary btn-sm" routerLink="/">Volver</a>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class NotFound {}
