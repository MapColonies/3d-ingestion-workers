import { EventEmitter } from 'node:events';
import { jsLogger, type Logger } from '@map-colonies/js-logger';
import type { IWorker, TaskHandlerContext } from '@map-colonies/jobnik-sdk';
import { Registry } from 'prom-client';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { injectable } from 'tsyringe';
import { registerWorkerDependencies, type TaskHandlerClass } from '../../src/containerConfig';
import { SERVICES } from '../../src/constants';
import type { InjectionObject } from '../../src/dependencyRegistration';

const stopTracing = vi.fn();

vi.mock('../../src/tracing', () => ({
  getTracing: (): { stop: typeof stopTracing } => ({ stop: stopTracing }),
}));

interface Jobs {
  ingestion: { data: { modelId: string }; userMetadata: Record<string, unknown> };
}

interface Stages {
  validation: {
    data: Record<string, unknown>;
    userMetadata: Record<string, unknown>;
    task: { data: { path: string }; userMetadata: Record<string, unknown> };
  };
}

const handleSpy = vi.fn();

@injectable()
class ValidationHandler implements TaskHandlerClass<Jobs, Stages, 'validation'> {
  public readonly name = 'validation-handler';

  public async handle(...args: Parameters<TaskHandlerClass<Jobs, Stages, 'validation'>['handle']>): Promise<void> {
    handleSpy(this.name, ...args);
    return Promise.resolve();
  }
}

const workerOptions = { concurrency: 2 };

const createFakeConfig = (): { get: ReturnType<typeof vi.fn>; initializeMetrics: ReturnType<typeof vi.fn> } => ({
  get: vi.fn((key: string) => {
    const values: Record<string, unknown> = {
      'jobnik.worker': workerOptions,
      'jobnik.sdk': { baseUrl: 'http://jobnik' },
      'telemetry.logger': { level: 'info', enabled: false },
    };
    return values[key];
  }),
  initializeMetrics: vi.fn(),
});

class FakeWorker extends EventEmitter {
  public start = vi.fn();
  public stop = vi.fn();
}

describe('registerWorkerDependencies', () => {
  let fakeWorker: FakeWorker;
  let createWorker: ReturnType<typeof vi.fn>;
  let fakeConfig: ReturnType<typeof createFakeConfig>;
  let logger: Logger;

  const register = (
    override: InjectionObject<unknown>[] = [],
    dependencies?: InjectionObject<unknown>[]
  ): ReturnType<typeof registerWorkerDependencies> =>
    registerWorkerDependencies<Jobs, Stages, 'validation'>(
      { stageType: 'validation', taskHandler: ValidationHandler, dependencies },
      {
        useChild: true,
        override: [
          { token: SERVICES.CONFIG, provider: { useValue: fakeConfig } },
          { token: SERVICES.JOBNIK_SDK, provider: { useValue: { createWorker } } },
          ...override,
        ],
      }
    );

  beforeEach(() => {
    vi.clearAllMocks();
    fakeWorker = new FakeWorker();
    createWorker = vi.fn(() => fakeWorker);
    fakeConfig = createFakeConfig();
    logger = jsLogger({ enabled: false });
  });

  it('should create a worker for the stage with the configured worker options', () => {
    const container = register([{ token: SERVICES.LOGGER, provider: { useValue: logger } }]);

    const worker = container.resolve<IWorker>(SERVICES.WORKER);

    expect(worker).toBe(fakeWorker);
    expect(createWorker).toHaveBeenCalledWith('validation', expect.any(Function), workerOptions);
  });

  it('should call the task handler bound to its instance', async () => {
    const container = register([{ token: SERVICES.LOGGER, provider: { useValue: logger } }]);
    container.resolve<IWorker>(SERVICES.WORKER);
    const [, handler] = createWorker.mock.calls[0] as [string, (task: unknown, context: unknown) => Promise<void>];
    const task = { data: { path: 'a' } };
    const context = {} as TaskHandlerContext;

    await handler(task, context);

    expect(handleSpy).toHaveBeenCalledWith('validation-handler', task, context);
  });

  it('should log worker errors', () => {
    const errorSpy = vi.spyOn(logger, 'error');
    const container = register([{ token: SERVICES.LOGGER, provider: { useValue: logger } }]);
    container.resolve<IWorker>(SERVICES.WORKER);
    const err = new Error('boom');

    fakeWorker.emit('error', err);

    expect(errorSpy).toHaveBeenCalledWith(expect.objectContaining({ stageType: 'validation', err }));
  });

  it('should build the logger from the logger config', () => {
    const container = register();

    const resolvedLogger = container.resolve<Logger>(SERVICES.LOGGER);

    expect(resolvedLogger).toBeDefined();
    expect(fakeConfig.get).toHaveBeenCalledWith('telemetry.logger');
  });

  it('should initialize the metrics on a new registry', () => {
    const container = register();

    const registry = container.resolve<Registry>(SERVICES.METRICS);

    expect(registry).toBeInstanceOf(Registry);
    expect(fakeConfig.initializeMetrics).toHaveBeenCalledWith(registry);
  });

  it('should register the worker dependencies', () => {
    const token = Symbol('extra');
    const container = register([], [{ token, provider: { useValue: 'extra-value' } }]);

    expect(container.resolve(token)).toBe('extra-value');
  });

  it('should stop the worker and the tracing on signal', async () => {
    const container = register([{ token: SERVICES.LOGGER, provider: { useValue: logger } }]);

    const onSignal = container.resolve<() => Promise<void>>(SERVICES.ON_SIGNAL);
    await onSignal();

    expect(fakeWorker.stop).toHaveBeenCalledTimes(1);
    expect(stopTracing).toHaveBeenCalledTimes(1);
  });
});
