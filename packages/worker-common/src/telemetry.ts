import { getConfig, initConfig } from './config';
import { tracingFactory } from './tracing';

export async function initTelemetry(): Promise<void> {
  await initConfig();
  const config = getConfig();
  const tracing = tracingFactory({ ...config.get('telemetry.tracing'), ...config.get('telemetry.shared') });
  tracing.start();
}
