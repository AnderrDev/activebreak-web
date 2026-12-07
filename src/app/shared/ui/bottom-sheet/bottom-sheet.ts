import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  model,
  OnDestroy,
  signal,
  viewChild,
} from '@angular/core';
import { uniqueId } from '../../utils/unique-id';

/** Phones: below the Bootstrap `sm` breakpoint (576 px). Keep in step with `_mobile.scss`. */
const PHONE_QUERY = '(max-width: 575.98px)';

/** Desktop width of the dialog: ~560, ~800 and ~1100 px. */
export type SheetSize = 'md' | 'lg' | 'xl';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet (G5) and, from 576 px up, centered modal dialog (FE-36): the same component to
 * create or edit things on any screen.
 *
 * - Phones (< 576 px): offcanvas-bottom style panel with a grab handle, title, 44 px close button,
 *   scrollable body and sticky footer. Height follows the content up to 90 dvh and clears the
 *   bottom safe area.
 * - Desktop (>= 576 px): rounded modal over a dimmed backdrop, `size` wide (`md` 560 px, `lg`
 *   800 px, `xl` 1100 px, never wider than the viewport minus margins), up to 90 dvh high with a
 *   scrolling body and a sticky header and footer. No grab handle.
 *
 * Projected content: the default slot is the body; `[sheetFooter]` is the sticky footer. Give it
 * `class="ab-sheet-actions"` to get the buttons layout (phones: primary full width and «Cancelar»
 * below; desktop: «Cancelar» and the primary action right-aligned, primary last in reading order).
 *
 * ```html
 * <ab-bottom-sheet #sheet title="Nuevo recordatorio" subtitle="Elige días y hora" size="lg" [(open)]="sheetOpen">
 *   <form id="reminder-form">…</form>
 *   <div sheetFooter class="ab-sheet-actions">
 *     <button type="submit" form="reminder-form" class="btn btn-primary">Guardar</button>
 *     <button type="button" class="btn btn-outline-secondary" (click)="sheet.requestClose()">Cancelar</button>
 *   </div>
 * </ab-bottom-sheet>
 * ```
 *
 * Inputs: `title` (required, names the dialog), `subtitle` (optional muted line, described-by),
 * `size` (desktop width, default `md`), `beforeClose` (optional guard, see below), `[(open)]`.
 *
 * Behaviour: focus moves into the dialog when it opens, Tab/Shift+Tab stay inside, Esc and the
 * close button close it, and focus returns to the element that opened it. The page behind does not
 * scroll while it is open (also on desktop, where the scrollbar width is compensated). A tap on the
 * backdrop closes it on phones only; on desktop it just nudges the dialog, so a form never loses
 * its data by a stray click. Content is only rendered while open.
 *
 * `beforeClose` runs before the close button, Esc, a phone backdrop tap or `requestClose()` close
 * it; returning (or resolving) `false` keeps it open. Pages use it to ask «¿Descartar los
 * cambios?». Closing from code with `open.set(false)` or from the parent skips the guard.
 */
@Component({
  selector: 'ab-bottom-sheet',
  template: `
    @if (open()) {
      <div
        class="ab-sheet-backdrop"
        role="presentation"
        (mousedown)="$event.preventDefault()"
        (click)="onBackdrop()"
      ></div>
      <div
        #panel
        class="ab-sheet"
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        [class.ab-sheet-nudge]="nudge()"
        [attr.data-size]="size()"
        [attr.aria-labelledby]="titleId"
        [attr.aria-describedby]="subtitle() ? subtitleId : null"
        (keydown)="onKeydown($event)"
      >
        <div class="ab-sheet-handle" aria-hidden="true"></div>
        <div class="ab-sheet-header">
          <div class="ab-sheet-heading">
            <h2 class="ab-sheet-title" [id]="titleId">{{ title() }}</h2>
            @if (subtitle()) {
              <p class="ab-sheet-subtitle" [id]="subtitleId">{{ subtitle() }}</p>
            }
          </div>
          <button
            type="button"
            class="btn btn-link text-body-secondary ab-icon-btn"
            aria-label="Cerrar"
            (click)="requestClose()"
          >
            <i class="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>
        <div class="ab-sheet-body"><ng-content /></div>
        <div class="ab-sheet-footer"><ng-content select="[sheetFooter]" /></div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BottomSheet implements OnDestroy {
  readonly #document = inject(DOCUMENT);

  /** Visible title; it also names the dialog. */
  readonly title = input.required<string>();
  /** One muted line under the title; it also describes the dialog. */
  readonly subtitle = input<string>();
  /** Width of the desktop modal (phones always use the full-width sheet). */
  readonly size = input<SheetSize>('md');
  /**
   * Runs before the user closes the dialog (close button, Esc, phone backdrop tap,
   * `requestClose()`); `false` (or a promise of it) keeps it open.
   */
  readonly beforeClose = input<(() => boolean | Promise<boolean>) | undefined>(undefined);
  /** Two-way: `[(open)]`. */
  readonly open = model(false);

  protected readonly titleId = uniqueId('ab-sheet-title');
  protected readonly subtitleId = uniqueId('ab-sheet-subtitle');
  protected readonly nudge = signal(false);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  #opener: HTMLElement | null = null;
  #asking = false;
  #padding = '';
  #nudgeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterRenderEffect({
      write: () => {
        const panel = this.panel()?.nativeElement;
        if (panel) {
          if (!this.#opener) {
            this.#opener = this.#document.activeElement as HTMLElement | null;
            this.#lockScroll();
            (this.#focusables(panel)[0] ?? panel).focus();
          }
        } else if (this.#opener !== null) {
          this.#release();
        }
      },
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.#nudgeTimer);
    if (this.#opener !== null) this.#release();
  }

  /**
   * Closes the dialog the way the user would (close button, Esc): asks `beforeClose` first. Pages
   * call it from their own «Cancelar» button.
   */
  requestClose(): void {
    const guard = this.beforeClose();
    if (!guard) {
      this.open.set(false);
      return;
    }
    if (this.#asking) return;
    const answer = guard();
    if (typeof answer === 'boolean') {
      if (answer) this.open.set(false);
      return;
    }
    this.#asking = true;
    void answer
      .catch(() => false)
      .then((close) => {
        this.#asking = false;
        if (close) this.open.set(false);
      });
  }

  protected onBackdrop(): void {
    if (this.#isPhone()) {
      this.requestClose();
      return;
    }
    // Desktop: keep the dialog (a form could lose its data) and give a small nudge.
    if (this.nudge()) return;
    this.nudge.set(true);
    this.#nudgeTimer = setTimeout(() => this.nudge.set(false), 250);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.requestClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const panel = event.currentTarget as HTMLElement;
    const items = this.#focusables(panel);
    if (items.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = this.#document.activeElement;
    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  #focusables(panel: HTMLElement): HTMLElement[] {
    return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.getAttribute('aria-hidden') !== 'true',
    );
  }

  #isPhone(): boolean {
    return this.#document.defaultView?.matchMedia?.(PHONE_QUERY).matches ?? false;
  }

  /** Locks the page scroll; on desktop the vanished scrollbar must not shift the layout. */
  #lockScroll(): void {
    const body = this.#document.body;
    const view = this.#document.defaultView;
    const gap = view ? view.innerWidth - this.#document.documentElement.clientWidth : 0;
    this.#padding = body.style.paddingRight;
    if (gap > 0) body.style.paddingRight = `${gap}px`;
    body.classList.add('ab-sheet-open');
  }

  #release(): void {
    this.#document.body.classList.remove('ab-sheet-open');
    this.#document.body.style.paddingRight = this.#padding;
    const opener = this.#opener;
    this.#opener = null;
    if (opener?.isConnected) opener.focus();
  }
}
