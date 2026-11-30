import { getOtelMixin } from '@map-colonies/tracing-utils';
import { trace } from '@opentelemetry/api';
import { Registry } from 'prom-client';
import { type DependencyContainer, type InjectionToken, instancePerContainerCachingFactory } from 'tsyringe';
import { jsLogger, type Logger } from '@map-colonies/js-logger';
import { type IJobnikSDK, type IWorker, JobnikSDK, type TaskHandler } from '@map-colonies/jobnik-sdk';
import type { JobTypesTemplate, StageTypesTemplate, ValidJobType, ValidStageType } from './sdkTypes';
import { type InjectionObject, registerDependencies } from './dependencyRegistration';
import { SERVICES, SERVICE_NAME } from './constants';
import { getConfig, type WorkerConfig } from './config';
import { getTracing } from './tracing';

export interface TaskHandlerClass<
  JobTypes extends JobTypesTemplate<JobTypes>,
  StageTypes extends StageTypesTemplate<StageTypes>,
  StageType extends ValidStageType<StageTypes>,
  JobType extends ValidJobType<JobTypes> = ValidJobType<JobTypes>,
> {
  handle: TaskHandler<JobTypes, StageTypes, JobType, StageType>;
}

export interface WorkerDefinition<
  JobTypes extends JobTypesTemplate<JobTypes>,
  StageTypes extends StageTypesTemplate<StageTypes>,
  StageType extends ValidStageType<StageTypes>,
> {
  stageType: StageType;
  taskHandler: InjectionToken<TaskHandlerClass<JobTypes, StageTypes, StageType>>;
  dependencies?: InjectionObject<unknown>[];
}

export interface RegisterOptions {
  override?: InjectionObject<unknown>[];
  useChild?: boolean;
}

export const registerWorkerDependencies = <
  JobTypes extends JobTypesTemplate<JobTypes>,
  StageTypes extends StageTypesTemplate<StageTypes>,
  StageType extends ValidStageType<StageTypes>,
>(
  definition: WorkerDefinition<JobTypes, StageTypes, StageType>,
  options?: RegisterOptions
): DependencyContainer => {
  const dependencies: InjectionObject<unknown>[] = [
    { token: SERVICES.CONFIG, provider: { useFactory: instancePerContainerCachingFactory(() => getConfig()) } },
    {
      token: SERVICES.LOGGER,
      provider: {
        useFactory: instancePerContainerCachingFactory((container) => {
          const loggerConfig = container.resolve<WorkerConfig>(SERVICES.CONFIG).get('telemetry.logger');
          return jsLogger({ ...loggerConfig, mixin: getOtelMixin() });
        }),
      },
    },
    { token: SERVICES.TRACER, provider: { useValue: trace.getTracer(SERVICE_NAME) } },
    {
      token: SERVICES.METRICS,
      provider: {
        useFactory: instancePerContainerCachingFactory((container) => {
          const registry = new Registry();
          container.resolve<WorkerConfig>(SERVICES.CONFIG).initializeMetrics(registry);
          return registry;
        }),
      },
    },
    {
      token: SERVICES.JOBNIK_SDK,
      provider: {
        useFactory: instancePerContainerCachingFactory((container) => {
          const config = container.resolve<WorkerConfig>(SERVICES.CONFIG);
          return new JobnikSDK<JobTypes, StageTypes>({
            ...config.get('jobnik.sdk'),
            logger: container.resolve<Logger>(SERVICES.LOGGER),
            metricsRegistry: container.resolve<Registry>(SERVICES.METRICS),
          });
        }),
      },
    },
    {
      token: SERVICES.WORKER,
      provider: {
        useFactory: instancePerContainerCachingFactory((container) => {
          const sdk = container.resolve<IJobnikSDK<JobTypes, StageTypes>>(SERVICES.JOBNIK_SDK);
          const logger = container.resolve<Logger>(SERVICES.LOGGER);
          const config = container.resolve<WorkerConfig>(SERVICES.CONFIG);
          const handler = container.resolve(definition.taskHandler);
          const worker = sdk.createWorker<ValidJobType<JobTypes>, StageType>(
            definition.stageType,
            handler.handle.bind(handler),
            config.get('jobnik.worker')
          );
          worker.on('error', (err) => {
            logger.error({ msg: 'worker encountered an error', stageType: definition.stageType, err });
          });
          return worker;
        }),
      },
    },
    {
      token: SERVICES.ON_SIGNAL,
      provider: {
        useFactory: (container) => {
          const worker = container.resolve<IWorker>(SERVICES.WORKER);
          return async (): Promise<void> => {
            await Promise.all([getTracing().stop(), worker.stop()]);
          };
        },
      },
    },
    ...(definition.dependencies ?? []),
  ];

  return registerDependencies(dependencies, options?.override, options?.useChild);
};
