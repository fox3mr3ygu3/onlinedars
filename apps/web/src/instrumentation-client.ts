// Runs in the browser before the app hydrates. Turns on Sentry when the server set a DSN.
import { initClientMonitoring } from './lib/monitoring/client';

void initClientMonitoring();
