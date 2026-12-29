import type { StorageAdapter } from '@progress-tracker/core';
import { render } from 'preact';
import { App } from './App';
import type { Platform } from './platform';
import './styles.css';

export { App } from './App';
export type { Platform, ViewKind, SyncClient, SyncPhase, SyncStatus } from './platform';

export function mount(el: HTMLElement, adapter: StorageAdapter, platform: Platform) {
  render(<App adapter={adapter} platform={platform} />, el);
}
