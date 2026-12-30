import { createContext, useContext } from "react";
import type { CadenceRepository } from "../persistence/repository";
import type { RubricRevision, Session } from "../domain/types";
import type { InstallState } from "../pwa";

export type ToastTone = "info" | "success" | "error";

export type AppContextValue = {
  repo: CadenceRepository;
  rubrics: RubricRevision[];
  sessions: Session[];
  refresh: () => Promise<void>;
  notify: (message: string, tone?: ToastTone) => void;
  navigate: (path: string) => void;
  online: boolean;
  install: InstallState;
};

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside the Cadence app shell.");
  return value;
}
