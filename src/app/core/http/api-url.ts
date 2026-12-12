import { InjectionToken } from '@angular/core';

/** Base URL of the ActiveBreak API (e.g. '/api'). Provided in app.config from the environment. */
export const API_URL = new InjectionToken<string>('API_URL');
