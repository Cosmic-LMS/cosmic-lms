import { useState, useCallback, useEffect } from 'react';
import type {
  ExternalDatabase,
  ExternalDatabaseForm,
  ParsedDatabaseUrl,
  ConnectionTestResult,
} from '@/app/types';
import { authFetch } from '@/lib/auth-fetch';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

export function useDatabases() {
  const [databases, setDatabases] = useState<ExternalDatabase[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDatabases = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await authFetch(`${API_URL}/databases`);

      if (!response.ok) {
        if (response.status === 401) return;
        throw new Error('Failed to fetch databases');
      }

      const data = await response.json();
      setDatabases(data.databases);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch databases');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDatabases();
  }, [fetchDatabases]);

  const parseUrl = useCallback(
    async (url: string): Promise<ParsedDatabaseUrl | null> => {
      const response = await authFetch(`${API_URL}/databases/parse-url`, {
        method: 'POST',
        body: JSON.stringify({ url }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to parse URL');
      }

      return await response.json();
    },
    []
  );

  const addDatabase = useCallback(
    async (formData: ExternalDatabaseForm): Promise<boolean> => {
      setIsSaving(true);
      setError(null);

      try {
        const response = await authFetch(`${API_URL}/databases`, {
          method: 'POST',
          body: JSON.stringify(formData),
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || 'Failed to create database');
        }

        await fetchDatabases();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create database');
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [fetchDatabases]
  );

  const editDatabase = useCallback(
    async (id: string, formData: Partial<ExternalDatabaseForm>): Promise<boolean> => {
      setIsSaving(true);
      setError(null);

      try {
        const response = await authFetch(`${API_URL}/databases/${id}`, {
          method: 'PATCH',
          body: JSON.stringify(formData),
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || 'Failed to update database');
        }

        await fetchDatabases();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update database');
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [fetchDatabases]
  );

  const removeDatabase = useCallback(
    async (id: string): Promise<boolean> => {
      setIsSaving(true);
      setError(null);

      try {
        const response = await authFetch(`${API_URL}/databases/${id}`, {
          method: 'DELETE',
        });

        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || 'Failed to delete database');
        }

        await fetchDatabases();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to delete database');
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [fetchDatabases]
  );

  const testConnection = useCallback(
    async (id: string): Promise<ConnectionTestResult> => {
      try {
        const response = await authFetch(`${API_URL}/databases/${id}/test`, {
          method: 'POST',
        });

        const data = await response.json();

        // Refresh databases to get updated test status
        await fetchDatabases();

        return data;
      } catch (err) {
        return {
          success: false,
          message: err instanceof Error ? err.message : 'Connection test failed',
        };
      }
    },
    [fetchDatabases]
  );

  const testConnectionInline = useCallback(
    async (formData: ExternalDatabaseForm): Promise<ConnectionTestResult> => {
      try {
        const response = await authFetch(`${API_URL}/databases/test-connection`, {
          method: 'POST',
          body: JSON.stringify(formData),
        });

        return await response.json();
      } catch (err) {
        return {
          success: false,
          message: err instanceof Error ? err.message : 'Connection test failed',
        };
      }
    },
    []
  );

  return {
    databases,
    isLoading,
    isSaving,
    error,
    fetchDatabases,
    parseUrl,
    addDatabase,
    editDatabase,
    removeDatabase,
    testConnection,
    testConnectionInline,
  };
}
