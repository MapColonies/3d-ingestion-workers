# 3d-ingestion-workers

Jobnik workers for the `3D-Ingestion` and `3D-Delete` jobs created by [3d-ops-trigger](https://github.com/MapColonies/3d-ops-trigger). Stage names and task schemas come from [@map-colonies/3d-shared](https://github.com/MapColonies/3d-shared).

## Layout

| Path                       | Contents                                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/*`                   | One app per worker image. Each app's `package.json` names its Dockerfile in a `dockerfile` field, which adds it to the release build matrix. |
| `packages/worker-common`   | Shared bootstrap: config, logger, tracing, metrics, the Jobnik worker and the liveness server.                                               |
| `docker/worker.Dockerfile` | Builds any app: `--build-arg APP_NAME=<package name>`.                                                                                       |
| `helm/`                    | One chart for every worker. Each stage is its own release, so each deployment gets only the mounts and credentials its stage needs.          |

## Workers

| Image                      | Stages                                           |
| -------------------------- | ------------------------------------------------ |
| validation-worker          | validation                                       |
| extract-3tz-worker         | extract-3tz                                      |
| create-upload-tasks-worker | create-upload-tasks                              |
| storage-worker             | upload-files, delete-extracted-3tz, delete-files |
| parts-worker               | insert-parts, delete-parts                       |
| catalog-worker             | finalize                                         |

## Adding a worker

An app's entry point registers its task handler and calls `runWorker`:

```ts
import 'reflect-metadata';
import { runWorker } from 'worker-common';

void runWorker<Jobs3D, Stages3D, 'validation'>({ stageType: 'validation', taskHandler: ValidationHandler });
```

and its `src/instrumentation.mts` calls `await initTelemetry()`.

Its `helm/` chart depends on `worker-lib` and `mclabels`; its templates are `{{ include "worker-lib.deployment" . }}` and `{{ include "worker-lib.configmap" . }}`. Add it to `helm/Chart.yaml` once per stage it runs, with `alias: <stage>` and `condition: <stage>.enabled`.

## Releases

One version for the whole repo, like StaleMate: release-please bumps every `package.json` and chart (lines marked `x-release-please-version`) together and tags `vX.Y.Z`; that tag builds every image as `v<version>` and pushes the umbrella chart. A new app adds its `package.json` and `helm/Chart.yaml` to `extra-files` in `release-please-config.json`.

## Development

```bash
pnpm install
pnpm build
pnpm test
pnpm lint
```

Build one image:

```bash
docker buildx build --build-arg APP_NAME=validation-worker -f docker/worker.Dockerfile -t validation-worker .
```
