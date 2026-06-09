import { EventEmitter } from 'events';

// Decoupled EventEmitter for cross-component and asynchronous analytics integrations
export const eventBus = new EventEmitter();
