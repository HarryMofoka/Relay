"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaContextValue {
  isOnline: boolean;
  updateAvailable: boolean;
  canInstall: boolean;
  applyUpdate: () => void;
  promptInstall: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue>({
  isOnline: true,
  updateAvailable: false,
  canInstall: false,
  applyUpdate: () => undefined,
  promptInstall: async () => undefined,
});

export function usePwa() {
  return useContext(PwaContext);
}

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    () => navigator.onLine,
    () => true
  );
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  // Only reload on controllerchange when explicitly initiated by the user clicking "Reload to apply"
  const userRequestedUpdateRef = useRef(false);

  useEffect(() => {
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };

    const onControllerChange = () => {
      if (userRequestedUpdateRef.current) {
        userRequestedUpdateRef.current = false;
        window.location.reload();
      }
    };

    window.addEventListener("beforeinstallprompt", onInstallPrompt);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((registration) => {
          if (registration.waiting) {
            setWaitingWorker(registration.waiting);
          }
          registration.addEventListener("updatefound", () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (installing.state === "installed" && navigator.serviceWorker.controller) {
                setWaitingWorker(installing);
              }
            });
          });
        })
        .catch(() => undefined);

      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      }
    };
  }, []);

  const applyUpdate = () => {
    if (!waitingWorker) return;
    userRequestedUpdateRef.current = true;
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  };

  const promptInstall = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    setInstallEvent(null);
  };

  return (
    <PwaContext.Provider
      value={{
        isOnline,
        updateAvailable: Boolean(waitingWorker),
        canInstall: Boolean(installEvent),
        applyUpdate,
        promptInstall,
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}
