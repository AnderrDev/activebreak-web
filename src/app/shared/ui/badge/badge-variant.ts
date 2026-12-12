type ThemeColor =
  'primary' | 'secondary' | 'success' | 'danger' | 'warning' | 'info' | 'light' | 'dark';

/** Solid (`success`) or soft (`success-subtle`) Bootstrap badge colors. */
export type BadgeVariant = ThemeColor | `${ThemeColor}-subtle`;
