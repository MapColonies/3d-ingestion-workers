import { createServer } from 'node:http';
import express from 'express';
import { metricsMiddleware } from '@map-colonies/prometheus';
import { createTerminus } from '@godaddy/terminus';
import type { Logger } from '@map-colonies/js-logger';
import type { IWorker } from '@map-colonies/jobnik-sdk';
import type { Registry } from 'prom-client';
import type { JobTypesTemplate, StageTypesTemplate, ValidStageType } from './sdkTypes';
import { SERVICES } from './constants';
import type { WorkerConfig } from './config';
import { registerWorkerDependencies, type WorkerDefinition } from './containerConfig';

export async function runWorker<
  JobTypes extends JobTypesTemplate<JobTypes>,
  StageTypes extends StageTypesTemplate<StageTypes>,
  StageType extends ValidStageType<StageTypes>,
>(definition: WorkerDefinition<JobTypes, StageTypes, StageType>): Promise<void> {
  try {
    const container = registerWorkerDependencies(definition);
    const logger = container.resolve<Logger>(SERVICES.LOGGER);
    const config = container.resolve<WorkerConfig>(SERVICES.CONFIG);
    const worker = container.resolve<IWorker>(SERVICES.WORKER);

    const app = express();
    app.use(metricsMiddleware(container.resolve<Registry>(SERVICES.METRICS), true));

    const port = config.get('server.port');
    const server = createTerminus(createServer(app), {
      healthChecks: { '/liveness': async (): Promise<void> => Promise.resolve() },
      onSignal: container.resolve<() => Promise<void>>(SERVICES.ON_SIGNAL),
    });
    server.listen(port, () => {
      logger.info({ msg: `worker started on port ${port}`, stageType: definition.stageType });
    });

    await worker.start();
  } catch (error) {
    console.error('failed initializing the worker');
    console.error(error);
    process.exit(1);
  }
}
