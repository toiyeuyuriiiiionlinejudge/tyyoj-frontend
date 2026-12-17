import React, { lazy } from 'react';

export type PreloadableComponent = React.FC & {
  preload: () => Promise<void>;
};

export function lazyWithPreload(
  factory: () => Promise<{ default: React.ComponentType }>
): PreloadableComponent {
  let resolved: React.ComponentType | null = null;
  let inflight: Promise<void> | null = null;

  const load = (): Promise<void> => {
    if (!inflight) {
      inflight = factory().then((mod) => {
        resolved = mod.default;
      });
    }
    return inflight;
  };

  const LazyComp = lazy(async () => {
    await load();
    return { default: resolved! };
  });

  const Component: PreloadableComponent = () =>
    resolved ? React.createElement(resolved) : React.createElement(LazyComp);
  Component.preload = load;
  return Component;
}
