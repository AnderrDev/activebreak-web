import { DatePipe, LowerCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SessionStore } from '@core/auth/session.store';
import { Clock } from '@core/time/clock';
import { CatalogStore } from '@shared/data-access/catalog.store';
import { HealthLevel } from '@shared/models';
import {
  GoalStatusLabelPipe,
  GoalStatusVariantPipe,
  HealthLevelLabelPipe,
  IntensityLabelPipe,
  IntensityVariantPipe,
} from '@shared/pipes';
import { ApiAlert, Badge, BadgeVariant, Loading, PageHeader, Progress } from '@shared/ui';
import { HomeStore } from '../../home.store';
import {
  dayLabel,
  firstName,
  formatLongDate,
  formatShortRange,
  formatWeekdays,
  remainingText,
  suggestionCandidates,
} from '../../utils/home-summary';

const LEVEL_VARIANTS: Record<HealthLevel, BadgeVariant> = {
  low: 'secondary-subtle',
  medium: 'warning-subtle',
  high: 'success-subtle',
};

/** Screen 15.4.3 (Figma 47-1419, mobile 52-580). */
@Component({
  selector: 'ab-home-page',
  imports: [
    DatePipe,
    LowerCasePipe,
    RouterLink,
    ApiAlert,
    Badge,
    Loading,
    PageHeader,
    Progress,
    GoalStatusLabelPipe,
    GoalStatusVariantPipe,
    HealthLevelLabelPipe,
    IntensityLabelPipe,
    IntensityVariantPipe,
  ],
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class HomePage {
  protected readonly store = inject(HomeStore);
  protected readonly catalog = inject(CatalogStore);
  readonly #session = inject(SessionStore);
  readonly #clock = inject(Clock);
  readonly #router = inject(Router);

  protected readonly user = this.#session.user;
  protected readonly greeting = computed(() => {
    const name = firstName(this.user()?.name);
    return name ? `Hola, ${name}` : 'Hola';
  });
  protected readonly subtitle = computed(
    () => `${formatLongDate(this.#clock.now())} · hora de Bogotá`,
  );
  protected readonly levelVariant = computed(
    () => LEVEL_VARIANTS[this.user()?.healthLevel ?? 'low'],
  );

  // Goal of the week.
  protected readonly goal = this.store.currentGoal;
  protected readonly goalHint = computed(() => {
    const goal = this.goal();
    return goal ? `${formatShortRange(goal.startDate, goal.endDate)} · ${remainingText(goal)}` : '';
  });

  protected readonly goalCompleted = computed(() => {
    const n = this.goal()?.completedBreaks ?? 0;
    return `${n} ${n === 1 ? 'pausa completada' : 'pausas completadas'}`;
  });
  protected readonly goalTarget = computed(() => {
    const n = this.goal()?.targetBreaks ?? 0;
    return `Meta: ${n} ${n === 1 ? 'pausa' : 'pausas'}`;
  });

  // Next reminder.
  protected readonly next = computed(() => {
    const next = this.store.nextReminder();
    if (!next) return null;
    const { reminder, days, at } = next;
    const now = this.#clock.now();
    return {
      at,
      when: dayLabel(at, now),
      summary: `Cada ${reminder.frequencyMinutes} min · ${reminder.startTime} – ${reminder.endTime} · ${formatWeekdays(days)}`,
    };
  });

  // Today.
  protected readonly today = this.store.today;
  protected readonly todayTitle = computed(() => {
    const completed = this.today().completed;
    return `${completed} ${completed === 1 ? 'pausa' : 'pausas'}`;
  });

  // Suggestion: «Otra sugerencia» moves to the next candidate of the same level.
  readonly #offset = signal(0);
  protected readonly candidates = computed(() =>
    suggestionCandidates(this.catalog.breaks(), this.user()?.healthLevel),
  );
  protected readonly suggestion = computed(() => {
    const candidates = this.candidates();
    return candidates.length === 0
      ? null
      : (candidates[this.#offset() % candidates.length] ?? null);
  });

  constructor() {
    void this.store.load();
    void this.catalog.load();
  }

  protected anotherSuggestion(): void {
    this.#offset.update((offset) => offset + 1);
  }

  protected openBreak(id: number): void {
    void this.#router.navigate(['/pausas', id]);
  }
}
