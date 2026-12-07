import { loadTranslations } from '@angular/localize';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Spanish text for the ng-bootstrap toast close button (its default label is English).
loadTranslations({ 'ngb.toast.close-aria': 'Cerrar aviso' });

bootstrapApplication(App, appConfig).catch((err) => console.error(err));
