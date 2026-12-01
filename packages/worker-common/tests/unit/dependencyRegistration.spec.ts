import { describe, it, expect } from 'vitest';
import { container as defaultContainer } from 'tsyringe';
import { registerDependencies } from '../../src/dependencyRegistration';

describe('registerDependencies', () => {
  it('should register the override instead of the dependency with the same token', () => {
    const token = Symbol('value');

    const container = registerDependencies([{ token, provider: { useValue: 'original' } }], [{ token, provider: { useValue: 'override' } }], true);

    expect(container.resolve(token)).toBe('override');
  });

  it('should register on the default container when no child is requested', () => {
    const token = Symbol('default');

    const container = registerDependencies([{ token, provider: { useValue: 'value' } }]);

    expect(container).toBe(defaultContainer);
    expect(defaultContainer.resolve(token)).toBe('value');
  });
});
