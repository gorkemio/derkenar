import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { ApiStatus, DocumentSummary } from '../../shared/types.js';
import { api } from '@/lib/api';
import { humanError } from '@/lib/errors';

interface Library {
  status: ApiStatus | null;
  documents: DocumentSummary[] | null;
  /** Sunucuya hiç ulaşılamadıysa */
  offline: boolean;
  refreshStatus: () => Promise<void>;
  refreshDocuments: () => Promise<void>;
  acceptTerms: () => Promise<boolean>;
  termsRequired: boolean;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
}

const Ctx = createContext<Library | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ApiStatus | null>(null);
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await api.status());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  const refreshDocuments = useCallback(async () => {
    try {
      setDocuments(await api.documents());
      setOffline(false);
    } catch (err) {
      setOffline(true);
      setDocuments((d) => d ?? []);
      if (!(err instanceof TypeError)) toast.error(humanError(err));
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    void refreshDocuments();
  }, [refreshStatus, refreshDocuments]);

  const termsRequired = Boolean(status?.configured && status.terms && !status.terms.accepted);

  const acceptTerms = useCallback(async () => {
    const version = status?.terms?.currentVersion;
    if (!version) return false;
    try {
      await api.acceptTerms(version);
      await refreshStatus();
      return true;
    } catch (err) {
      toast.error(humanError(err));
      return false;
    }
  }, [status, refreshStatus]);

  const value = useMemo<Library>(
    () => ({
      status,
      documents,
      offline,
      refreshStatus,
      refreshDocuments,
      acceptTerms,
      termsRequired,
      commandOpen,
      setCommandOpen,
    }),
    [status, documents, offline, refreshStatus, refreshDocuments, acceptTerms, termsRequired, commandOpen],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLibrary(): Library {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLibrary, LibraryProvider içinde kullanılmalı.');
  return v;
}
