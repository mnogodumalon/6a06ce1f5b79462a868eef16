import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichAuftraege } from '@/lib/enrich';
import type { EnrichedAuftraege } from '@/types/enriched';
import type { Auftraege } from '@/types/app';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService, createRecordUrl } from '@/services/livingAppsService';
import { formatDate, formatCurrency } from '@/lib/formatters';
import { useState, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/StatCard';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AuftraegeDialog } from '@/components/dialogs/AuftraegeDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import {
  IconAlertCircle, IconTool, IconRefresh, IconCheck, IconPlus, IconPencil, IconTrash,
  IconClipboardList, IconClock, IconCheckbox, IconCurrencyEuro, IconUser, IconHammer,
  IconSearch, IconX
} from '@tabler/icons-react';

const APPGROUP_ID = '6a06ce1f5b79462a868eef16';
const REPAIR_ENDPOINT = '/claude/build/repair';

type StatusKey = 'offen' | 'in_bearbeitung' | 'abgeschlossen' | 'abgerechnet' | 'storniert';

const STATUS_CONFIG: Record<StatusKey, { label: string; color: string; badgeClass: string }> = {
  offen: { label: 'Offen', color: 'bg-amber-50 border-amber-200', badgeClass: 'bg-amber-100 text-amber-800' },
  in_bearbeitung: { label: 'In Bearbeitung', color: 'bg-blue-50 border-blue-200', badgeClass: 'bg-blue-100 text-blue-800' },
  abgeschlossen: { label: 'Abgeschlossen', color: 'bg-green-50 border-green-200', badgeClass: 'bg-green-100 text-green-800' },
  abgerechnet: { label: 'Abgerechnet', color: 'bg-purple-50 border-purple-200', badgeClass: 'bg-purple-100 text-purple-800' },
  storniert: { label: 'Storniert', color: 'bg-gray-50 border-gray-200', badgeClass: 'bg-gray-100 text-gray-600' },
};

const KANBAN_COLUMNS: StatusKey[] = ['offen', 'in_bearbeitung', 'abgeschlossen', 'abgerechnet'];

function calcAuftragValue(a: Auftraege, mitarbeiterMap: ReturnType<typeof useDashboardData>['mitarbeiterMap'], materialMap: ReturnType<typeof useDashboardData>['materialMap']): number {
  let total = 0;
  const { arbeitsstunden, anfahrtspauschale, zusatzkosten, mitarbeiter_auftrag, material_auftrag, materialmenge } = a.fields;

  if (mitarbeiter_auftrag && arbeitsstunden) {
    const mid = mitarbeiter_auftrag.match(/([a-f0-9]{24})$/i)?.[1];
    const ma = mid ? mitarbeiterMap.get(mid) : undefined;
    if (ma?.fields.stundensatz) total += arbeitsstunden * ma.fields.stundensatz;
  }
  if (material_auftrag && materialmenge) {
    const mid = material_auftrag.match(/([a-f0-9]{24})$/i)?.[1];
    const mat = mid ? materialMap.get(mid) : undefined;
    if (mat?.fields.preis_pro_einheit) total += materialmenge * mat.fields.preis_pro_einheit;
  }
  total += anfahrtspauschale ?? 0;
  total += zusatzkosten ?? 0;
  return total;
}

export default function DashboardOverview() {
  const {
    kunden, mitarbeiter, material, auftraege,
    kundenMap, mitarbeiterMap, materialMap,
    loading, error, fetchAll,
  } = useDashboardData();

  const enrichedAuftraege = enrichAuftraege(auftraege, { kundenMap, mitarbeiterMap, materialMap });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<EnrichedAuftraege | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EnrichedAuftraege | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<StatusKey | 'alle'>('alle');

  const filteredAuftraege = useMemo(() => {
    return enrichedAuftraege.filter(a => {
      const matchesStatus = filterStatus === 'alle' || a.fields.status?.key === filterStatus;
      const search = searchTerm.toLowerCase();
      const matchesSearch = !search ||
        (a.fields.auftragsnummer ?? '').toLowerCase().includes(search) ||
        a.kundeName.toLowerCase().includes(search) ||
        (a.fields.beschreibung ?? '').toLowerCase().includes(search) ||
        a.mitarbeiter_auftragName.toLowerCase().includes(search);
      return matchesStatus && matchesSearch;
    });
  }, [enrichedAuftraege, filterStatus, searchTerm]);

  const statTotals = useMemo(() => {
    const offen = auftraege.filter(a => a.fields.status?.key === 'offen').length;
    const inBearbeitung = auftraege.filter(a => a.fields.status?.key === 'in_bearbeitung').length;
    const abgeschlossen = auftraege.filter(a => a.fields.status?.key === 'abgeschlossen' || a.fields.status?.key === 'abgerechnet').length;
    const totalValue = auftraege.reduce((sum, a) => sum + calcAuftragValue(a, mitarbeiterMap, materialMap), 0);
    return { offen, inBearbeitung, abgeschlossen, totalValue };
  }, [auftraege, mitarbeiterMap, materialMap]);

  const kanbanByStatus = useMemo(() => {
    const map: Record<StatusKey, EnrichedAuftraege[]> = {
      offen: [], in_bearbeitung: [], abgeschlossen: [], abgerechnet: [], storniert: []
    };
    filteredAuftraege.forEach(a => {
      const key = (a.fields.status?.key ?? 'offen') as StatusKey;
      if (map[key]) map[key].push(a);
    });
    return map;
  }, [filteredAuftraege]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await LivingAppsService.deleteAuftraegeEntry(deleteTarget.record_id);
    setDeleteTarget(null);
    fetchAll();
  };

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  return (
    <div className="space-y-6">
      {/* KPI Karten */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Offene Aufträge"
          value={String(statTotals.offen)}
          description="warten auf Bearbeitung"
          icon={<IconClipboardList size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="In Bearbeitung"
          value={String(statTotals.inBearbeitung)}
          description="aktive Aufträge"
          icon={<IconClock size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Abgeschlossen"
          value={String(statTotals.abgeschlossen)}
          description="fertige Aufträge"
          icon={<IconCheckbox size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Gesamtwert"
          value={statTotals.totalValue > 0 ? formatCurrency(statTotals.totalValue) : '—'}
          description="aller Aufträge"
          icon={<IconCurrencyEuro size={18} className="text-muted-foreground" />}
        />
      </div>

      {/* Suche + Filter + Neuer Auftrag */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <IconSearch size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground shrink-0" />
          <input
            className="w-full pl-9 pr-8 py-2 text-sm border border-border rounded-lg bg-background focus:outline-none focus:ring-2 focus:ring-ring"
            placeholder="Auftrag, Kunde oder Mitarbeiter suchen..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => setSearchTerm('')}>
              <IconX size={14} />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['alle', ...KANBAN_COLUMNS] as const).map(s => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterStatus === s
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              }`}
            >
              {s === 'alle' ? 'Alle' : STATUS_CONFIG[s].label}
            </button>
          ))}
        </div>
        <Button
          size="sm"
          onClick={() => { setEditRecord(null); setDialogOpen(true); }}
          className="shrink-0"
        >
          <IconPlus size={15} className="mr-1 shrink-0" />
          Neuer Auftrag
        </Button>
      </div>

      {/* Kanban Board */}
      {filteredAuftraege.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3">
          <IconHammer size={48} className="text-muted-foreground" stroke={1.5} />
          <p className="text-sm text-muted-foreground">Keine Aufträge gefunden</p>
          <Button size="sm" variant="outline" onClick={() => { setEditRecord(null); setDialogOpen(true); }}>
            <IconPlus size={14} className="mr-1" />Ersten Auftrag anlegen
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {KANBAN_COLUMNS.map(status => (
            <KanbanColumn
              key={status}
              status={status}
              auftraege={kanbanByStatus[status]}
              mitarbeiterMap={mitarbeiterMap}
              materialMap={materialMap}
              onEdit={a => { setEditRecord(a); setDialogOpen(true); }}
              onDelete={a => setDeleteTarget(a)}
            />
          ))}
        </div>
      )}

      {/* Dialog */}
      <AuftraegeDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setEditRecord(null); }}
        onSubmit={async (fields) => {
          if (editRecord) {
            await LivingAppsService.updateAuftraegeEntry(editRecord.record_id, fields);
          } else {
            await LivingAppsService.createAuftraegeEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editRecord?.fields}
        kundenList={kunden}
        mitarbeiterList={mitarbeiter}
        materialList={material}
        enablePhotoScan={AI_PHOTO_SCAN['Auftraege']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Auftraege']}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Auftrag löschen"
        description={`Auftrag "${deleteTarget?.fields.auftragsnummer ?? ''}" wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.`}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function KanbanColumn({
  status,
  auftraege,
  mitarbeiterMap,
  materialMap,
  onEdit,
  onDelete,
}: {
  status: StatusKey;
  auftraege: EnrichedAuftraege[];
  mitarbeiterMap: ReturnType<typeof useDashboardData>['mitarbeiterMap'];
  materialMap: ReturnType<typeof useDashboardData>['materialMap'];
  onEdit: (a: EnrichedAuftraege) => void;
  onDelete: (a: EnrichedAuftraege) => void;
}) {
  const cfg = STATUS_CONFIG[status];
  return (
    <div className={`rounded-2xl border ${cfg.color} p-3 flex flex-col gap-2 min-h-[200px]`}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm font-semibold text-foreground">{cfg.label}</span>
        <span className="text-xs font-medium text-muted-foreground bg-white/70 rounded-full px-2 py-0.5 border border-border">
          {auftraege.length}
        </span>
      </div>
      {auftraege.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-xs text-muted-foreground">Keine Aufträge</p>
        </div>
      ) : (
        auftraege.map(a => (
          <AuftragCard
            key={a.record_id}
            auftrag={a}
            mitarbeiterMap={mitarbeiterMap}
            materialMap={materialMap}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))
      )}
    </div>
  );
}

function AuftragCard({
  auftrag,
  mitarbeiterMap,
  materialMap,
  onEdit,
  onDelete,
}: {
  auftrag: EnrichedAuftraege;
  mitarbeiterMap: ReturnType<typeof useDashboardData>['mitarbeiterMap'];
  materialMap: ReturnType<typeof useDashboardData>['materialMap'];
  onEdit: (a: EnrichedAuftraege) => void;
  onDelete: (a: EnrichedAuftraege) => void;
}) {
  const value = calcAuftragValue(auftrag, mitarbeiterMap, materialMap);
  const statusKey = (auftrag.fields.status?.key ?? 'offen') as StatusKey;
  const cfg = STATUS_CONFIG[statusKey];

  return (
    <div className="bg-white rounded-xl border border-border p-3 shadow-sm hover:shadow-md transition-shadow flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground truncate">
            {auftrag.fields.auftragsnummer ?? '—'}
          </p>
          {auftrag.kundeName && (
            <div className="flex items-center gap-1 mt-0.5">
              <IconUser size={11} className="text-muted-foreground shrink-0" />
              <p className="text-xs text-muted-foreground truncate">{auftrag.kundeName}</p>
            </div>
          )}
        </div>
        <Badge className={`text-xs shrink-0 ${cfg.badgeClass} border-0`}>
          {cfg.label}
        </Badge>
      </div>

      {auftrag.fields.beschreibung && (
        <p className="text-xs text-muted-foreground line-clamp-2">{auftrag.fields.beschreibung}</p>
      )}

      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        {auftrag.fields.auftragsdatum && (
          <span>{formatDate(auftrag.fields.auftragsdatum)}</span>
        )}
        {auftrag.mitarbeiter_auftragName && (
          <span className="truncate max-w-[120px]">👷 {auftrag.mitarbeiter_auftragName}</span>
        )}
        {value > 0 && (
          <span className="font-medium text-foreground">{formatCurrency(value)}</span>
        )}
      </div>

      <div className="flex gap-1.5 pt-1 border-t border-border/50">
        <Button
          size="sm"
          variant="outline"
          className="flex-1 h-7 text-xs"
          onClick={() => onEdit(auftrag)}
        >
          <IconPencil size={12} className="mr-1 shrink-0" />
          Bearbeiten
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => onDelete(auftrag)}
        >
          <IconTrash size={12} />
        </Button>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <Skeleton className="h-10 rounded-lg" />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}
      </div>
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);

    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });

    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });

      if (!resp.ok || !resp.body) {
        setRepairing(false);
        setRepairFailed(true);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) {
            setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          }
          if (content.startsWith('[DONE]')) {
            setRepairDone(true);
            setRepairing(false);
          }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) {
            setRepairFailed(true);
          }
        }
      }
    } catch {
      setRepairing(false);
      setRepairFailed(true);
    }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte laden Sie die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktieren Sie den Support.</p>}
    </div>
  );
}
