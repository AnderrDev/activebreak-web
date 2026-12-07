import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastContainer } from '@core/layout/toast-container/toast-container';
import { UpdateNotice } from '@core/pwa/update-notice';

/** Toasts and the «new version» notice sit at the root so they also show on /login and /registro. */
@Component({
  selector: 'ab-root',
  imports: [RouterOutlet, ToastContainer, UpdateNotice],
  template: `
    <ab-update-notice />
    <router-outlet />
    @defer (on idle) {
      <ab-toast-container />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
