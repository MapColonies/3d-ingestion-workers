import type { JobData, StageData } from '@map-colonies/jobnik-sdk';

export type JobTypesTemplate<JobTypes> = { [K in keyof JobTypes]: JobData };
export type StageTypesTemplate<StageTypes> = { [K in keyof StageTypes]: StageData };
export type ValidJobType<JobTypes> = Extract<keyof JobTypes, string> | (string & {});
export type ValidStageType<StageTypes> = Extract<keyof StageTypes, string> | (string & {});
