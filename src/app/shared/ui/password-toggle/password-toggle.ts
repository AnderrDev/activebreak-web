import { ChangeDetectionStrategy, Component, model } from '@angular/core';

/**
 * Show/hide button for a password input (G10). Put it right after the input inside an
 * `.input-group` and bind the input type to it through a template reference:
 *
 * `<div class="input-group"><input [type]="pw.visible() ? 'text' : 'password'" ... /><ab-password-toggle #pw /></div>`
 */
@Component({
  selector: 'ab-password-toggle',
  template: `
    <button
      type="button"
      class="btn btn-outline-secondary ab-icon-btn"
      [attr.aria-pressed]="visible()"
      [attr.aria-label]="visible() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
      (click)="visible.set(!visible())"
    >
      <i
        class="bi"
        [class.bi-eye]="!visible()"
        [class.bi-eye-slash]="visible()"
        aria-hidden="true"
      ></i>
    </button>
  `,
  host: { class: 'ab-password-toggle' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PasswordToggle {
  /** True while the password is shown as text. Two-way: `[(visible)]`. */
  readonly visible = model(false);
}
