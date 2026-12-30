import type { AuditEvent, DraftRecord, FinalRecord, Id, Participant, RubricRevision, Session } from "../domain/types";

export const DB_NAME = "purysho-cadence";
export const DB_VERSION = 1;

export type StoredAudit = AuditEvent & { sessionId: Id };
export type StoredOperation = {
  operationId: string;
  sessionId: Id;
  fingerprint: string;
  sequence?: number;
  committedRevision: number;
  at: string;
};
export type MetaCounters = { sessions: number; rubrics: number; audit: number; finals: number };
export type StoredMeta = { key: string; value: unknown };

export type CadenceDatabase = IDBDatabase;

export function openCadenceDatabase(name: string = DB_NAME, version: number = DB_VERSION, factory?: IDBFactory): Promise<CadenceDatabase> {
  const resolvedFactory = factory ?? (typeof indexedDB !== "undefined" ? indexedDB : undefined);
  if (!resolvedFactory) return Promise.reject(new Error("IndexedDB is unavailable in this browser context."));
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = resolvedFactory.open(name, version);
    } catch (error) {
      reject(error instanceof Error ? error : new Error("Could not open local storage."));
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("rubrics")) db.createObjectStore("rubrics", { keyPath: "id" });
      if (!db.objectStoreNames.contains("sessions")) db.createObjectStore("sessions", { keyPath: "id" });
      if (!db.objectStoreNames.contains("audit")) {
        const audit = db.createObjectStore("audit", { keyPath: ["sessionId", "sequence"] });
        audit.createIndex("sessionId", "sessionId", { unique: false });
        audit.createIndex("eventId", "id", { unique: true });
        audit.createIndex("operationId", "operationId", { unique: true });
      }
      if (!db.objectStoreNames.contains("operations")) {
        const operations = db.createObjectStore("operations", { keyPath: "operationId" });
        operations.createIndex("sessionId", "sessionId", { unique: false });
      }
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
    };
    request.onblocked = () => reject(new Error("Another Cadence tab is preventing the local database upgrade. Close other tabs and retry."));
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("cadence:db-version-change"));
      };
      resolve(db);
    };
  });
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local storage request failed."));
  });
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Local storage transaction failed."));
    tx.onabort = () => reject(tx.error ?? new Error("Local storage transaction was aborted."));
  });
}

export function getInTx<T>(tx: IDBTransaction, store: string, key: IDBValidKey): Promise<T | undefined> {
  return requestToPromise<T | undefined>(tx.objectStore(store).get(key) as IDBRequest<T | undefined>);
}

export function putInTx(tx: IDBTransaction, store: string, value: unknown): Promise<IDBValidKey> {
  return requestToPromise(tx.objectStore(store).put(value));
}

export function deleteInTx(tx: IDBTransaction, store: string, key: IDBValidKey): Promise<void> {
  return requestToPromise(tx.objectStore(store).delete(key)).then(() => undefined);
}

export function countInTx(tx: IDBTransaction, store: string): Promise<number> {
  return requestToPromise(tx.objectStore(store).count());
}

export type { DraftRecord, FinalRecord, Participant, RubricRevision, Session };
