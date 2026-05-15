import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Kunden, Mitarbeiter, Material, Auftraege } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

export function useDashboardData() {
  const [kunden, setKunden] = useState<Kunden[]>([]);
  const [mitarbeiter, setMitarbeiter] = useState<Mitarbeiter[]>([]);
  const [material, setMaterial] = useState<Material[]>([]);
  const [auftraege, setAuftraege] = useState<Auftraege[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [kundenData, mitarbeiterData, materialData, auftraegeData] = await Promise.all([
        LivingAppsService.getKunden(),
        LivingAppsService.getMitarbeiter(),
        LivingAppsService.getMaterial(),
        LivingAppsService.getAuftraege(),
      ]);
      setKunden(kundenData);
      setMitarbeiter(mitarbeiterData);
      setMaterial(materialData);
      setAuftraege(auftraegeData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Silent background refresh (no loading state change → no flicker)
  useEffect(() => {
    async function silentRefresh() {
      try {
        const [kundenData, mitarbeiterData, materialData, auftraegeData] = await Promise.all([
          LivingAppsService.getKunden(),
          LivingAppsService.getMitarbeiter(),
          LivingAppsService.getMaterial(),
          LivingAppsService.getAuftraege(),
        ]);
        setKunden(kundenData);
        setMitarbeiter(mitarbeiterData);
        setMaterial(materialData);
        setAuftraege(auftraegeData);
      } catch {
        // silently ignore — stale data is better than no data
      }
    }
    function handleRefresh() { void silentRefresh(); }
    window.addEventListener('dashboard-refresh', handleRefresh);
    return () => window.removeEventListener('dashboard-refresh', handleRefresh);
  }, []);

  const kundenMap = useMemo(() => {
    const m = new Map<string, Kunden>();
    kunden.forEach(r => m.set(r.record_id, r));
    return m;
  }, [kunden]);

  const mitarbeiterMap = useMemo(() => {
    const m = new Map<string, Mitarbeiter>();
    mitarbeiter.forEach(r => m.set(r.record_id, r));
    return m;
  }, [mitarbeiter]);

  const materialMap = useMemo(() => {
    const m = new Map<string, Material>();
    material.forEach(r => m.set(r.record_id, r));
    return m;
  }, [material]);

  return { kunden, setKunden, mitarbeiter, setMitarbeiter, material, setMaterial, auftraege, setAuftraege, loading, error, fetchAll, kundenMap, mitarbeiterMap, materialMap };
}