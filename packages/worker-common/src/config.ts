import { type ConfigInstance, config } from '@map-colonies/config';
import { commonWorkerBoilerplateV2, type commonWorkerBoilerplateV2Type } from '@map-colonies/schemas';

type WorkerConfig = ConfigInstance<commonWorkerBoilerplateV2Type>;

let configInstance: WorkerConfig | undefined;

async function initConfig(offlineMode?: boolean): Promise<void> {
  configInstance = await config({ schema: commonWorkerBoilerplateV2, offlineMode });
}

function getConfig(): WorkerConfig {
  if (!configInstance) {
    throw new Error('config not initialized');
  }
  return configInstance;
}

export { getConfig, initConfig };
export type { WorkerConfig };
