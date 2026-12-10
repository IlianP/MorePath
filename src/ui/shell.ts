import { signal } from '@preact/signals';

export type Tab = 'map' | 'course' | 'practice';

/** Aktiver Bereich der App. */
export const tab = signal<Tab>('map');
