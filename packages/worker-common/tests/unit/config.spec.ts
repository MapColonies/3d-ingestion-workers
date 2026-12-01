import { describe, it, expect } from 'vitest';
import { getConfig } from '../../src/config';

describe('getConfig', () => {
  it('should throw when the config was not initialized', () => {
    expect(() => getConfig()).toThrow('config not initialized');
  });
});
