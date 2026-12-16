import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IconPlus, IconCheck, IconChevronDown, IconChevronUp, IconStar, IconMapPin, IconCalendarEvent, IconUsers } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor, decided, countOf } from '@/config/plan';
import type { EnrichedUmfragen, EnrichedTerminvorschlaege, EnrichedAntworten } from '@/types/enriched';
import { extractRecordId } from '@/services/livingAppsService';
import { lookupKey } from '@/lib/formatters';
import { submissionsOf, topOne } from '@/lib/journey';
import { useClock, gruss, namen } from '@/lib/polish';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { Button } from '@/components/ui/button';
import { DashboardGrid } from '@/components/DashboardGrid';
import { WorkList } from '@/components/WorkList';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { RecordDoorLink } from '@/components/widgets/RecordDoorLink';

type Filter = 'all' | 'open' | 'closed' | 'empty';

function fmt(s: string | undefined | null, pattern: string): string {
  if (!s) return '';
  try { return format(parseISO(s), pattern, { locale: dateFnsLocale() }); } catch { return s; }
}

function answerCls(k: string): string {
  if (k === 'ja') return 'bg-emerald-100 text-emerald-700';
  if (k === 'vielleicht') return 'bg-amber-100 text-amber-700';
  if (k === 'nein') return 'bg-red-100 text-red-700';
  return 'bg-muted text-muted-foreground';
}

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const crud = useEntityCrud(data);
  const umfragen = crud.enriched.umfragen as EnrichedUmfragen[];
  const termine = crud.enriched.terminvorschlaege as EnrichedTerminvorschlaege[];
  const antworten = crud.enriched.antworten as EnrichedAntworten[];
  const clock = useClock();
  const [filter, setFilter] = useState<Filter>('all');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const cards = useMemo(() => umfragen.map(u => {
    const terms = termine
      .filter(t => extractRecordId(t.fields.umfrage) === u.record_id)
      .sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? ''));
    const answers = antworten.filter(a => extractRecordId(a.fields.umfrage) === u.record_id);
    const subs = submissionsOf(answers, { key: 'absende_kennung', names: ['teilnehmer_firstname', 'teilnehmer_lastname'] });
    const count = (termId: string, key: string) =>
      answers.filter(a => extractRecordId(a.fields.termin) === termId && lookupKey(a.fields.antwort) === key).length;
    const top = topOne(terms, [t => count(t.record_id, 'ja'), t => count(t.record_id, 'vielleicht')], t => t.fields.beginn);
    const closed = decided('umfragen', 'finaler_termin', u.fields) || lookupKey(u.fields.status) === 'geschlossen';
    const finalId = extractRecordId(u.fields.finaler_termin);
    const finalTerm = terms.find(t => t.record_id === finalId) ?? null;
    return { u, terms, answers, subs, count, top, closed, finalTerm };
  }), [umfragen, termine, antworten]);

  const openCards = cards.filter(c => !c.closed);
  const closedCards = cards.filter(c => c.closed);
  const emptyCards = openCards.filter(c => c.subs.length === 0);

  const showOpen = filter === 'all' || filter === 'open' || filter === 'empty';
  const showClosed = filter === 'all' || filter === 'closed';
  const visibleOpen = filter === 'empty' ? emptyCards : openCards;

  const toggle = (id: string) => setExpanded(prev => {
    const n = new Set(prev);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const toggleFilter = (f: Filter) => setFilter(cur => (cur === f ? 'all' : f));

  const totalSubs = openCards.reduce((s, c) => s + c.subs.length, 0);
  const waiting = openCards.filter(c => c.subs.length > 0);
  const context = openCards.length === 0
    ? tx`Keine offene Umfrage — leg eine neue an und teile den Link.`
    : waiting.length > 0
      ? tx`Antworten warten bei ${namen(waiting.map(c => c.u.fields.titel ?? ''))} — Zeit, einen Termin festzulegen.`
      : tx`${namen(openCards.map(c => c.u.fields.titel ?? ''))} wartet noch auf die ersten Antworten.`;

  const renderCard = (c: (typeof cards)[number]) => {
    const { u, terms, subs, count, top, closed, finalTerm } = c;
    const open = expanded.has(u.record_id);
    const close = !closed ? flowActionFor('umfragen', 'status', u.record_id, 'geschlossen') : null;
    return (
      <div key={u.record_id} className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <button type="button" className="min-w-0 text-left" onClick={() => crud.umfragen.openDetail(u)}>
              <h3 className="truncate text-base font-semibold">{u.fields.titel}</h3>
              {u.fields.ort ? (
                <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                  <IconMapPin size={14} className="shrink-0" />{u.fields.ort}
                </span>
              ) : null}
            </button>
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <IconUsers size={16} className="shrink-0" />
              {countOf('antworten', subs.length, appLabel('antworten'))}
            </span>
          </div>

          {closed && finalTerm ? (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-100 px-3 py-2 text-sm font-medium text-emerald-700">
              <IconCalendarEvent size={16} className="shrink-0" />
              <span className="min-w-0 truncate">
                {tx`Final`}: {fmt(finalTerm.fields.beginn, 'EEE d. MMM yyyy, HH:mm')}
                {finalTerm.fields.ende ? ` – ${fmt(finalTerm.fields.ende, 'HH:mm')}` : ''}
              </span>
            </div>
          ) : null}

          {terms.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tx('Noch keine Terminvorschläge.')}</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {terms.map(t => {
                const isTop = !closed && top?.record_id === t.record_id;
                const isFinal = finalTerm?.record_id === t.record_id;
                return (
                  <li key={t.record_id} className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm ${isTop || isFinal ? 'bg-emerald-50' : ''}`}>
                    <button type="button" className="flex min-w-0 items-center gap-2 text-left" onClick={() => crud.terminvorschlaege.openDetail(t)}>
                      {isTop || isFinal ? <IconStar size={16} className="shrink-0 text-emerald-600" /> : null}
                      <span className="truncate font-medium">
                        {fmt(t.fields.beginn, 'EEE d. MMM, HH:mm')}{t.fields.ende ? ` – ${fmt(t.fields.ende, 'HH:mm')}` : ''}
                      </span>
                    </button>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs">
                      <span className={`rounded-full px-2 py-0.5 font-medium ${answerCls('ja')}`}>{tx`${count(t.record_id, 'ja')} Ja`}</span>
                      <span className={`rounded-full px-2 py-0.5 font-medium ${answerCls('vielleicht')}`}>{tx`${count(t.record_id, 'vielleicht')} Vielleicht`}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {!closed && top ? (
            <p className="text-xs text-muted-foreground">
              {tx`Meiste Zusagen`}: <b className="text-foreground">{fmt(top.fields.beginn, 'EEE d. MMM, HH:mm')}</b>
            </p>
          ) : null}

          {subs.length > 0 ? (
            <div>
              <Button variant="ghost" size="sm" className="-ml-2" onClick={() => toggle(u.record_id)}>
                {open ? <IconChevronUp size={16} /> : <IconChevronDown size={16} />}
                {open ? tx('Antworten ausblenden') : tx('Alle Antworten ansehen')}
              </Button>
              {open ? (
                <div className="mt-2 overflow-x-auto rounded-lg border border-border">
                  <table className="w-full min-w-max text-xs">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="px-3 py-2 text-left font-medium">{tx('Name')}</th>
                        {terms.map(t => (
                          <th key={t.record_id} className="px-3 py-2 text-center font-medium">{fmt(t.fields.beginn, 'd.M. HH:mm')}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {subs.map(s => (
                        <tr key={s.key}>
                          <td className="px-3 py-2 font-medium">{s.label}</td>
                          {terms.map(t => {
                            const rec = s.records.find(r => extractRecordId(r.fields.termin) === t.record_id);
                            const k = lookupKey(rec?.fields.antwort);
                            return (
                              <td key={t.record_id} className="px-3 py-2 text-center">
                                {rec ? (
                                  <button type="button" onClick={() => crud.antworten.openDetail(rec)} className={`rounded-full px-2 py-0.5 font-medium ${answerCls(k ?? '')}`}>
                                    {rec.fields.antwort?.label}
                                  </button>
                                ) : <span className="text-muted-foreground">–</span>}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ) : null}

          <RecordDoorLink page="termin-abstimmen" recordId={u.record_id} qr />

          {!closed ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {close ? (
                <Button size="sm" onClick={close}>
                  <IconCheck size={16} />{tx('Termin festlegen & schließen')}
                </Button>
              ) : null}
              {crud.umfragen.canWrite ? (
                <Button size="sm" variant="outline" onClick={() => crud.umfragen.openEdit(u)}>{tx('Bearbeiten')}</Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  const allSubs = cards.flatMap(c => c.subs.map(s => ({ s, c })))
    .sort((a, b) => (b.s.createdAt ?? '').localeCompare(a.s.createdAt ?? ''));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{gruss(clock)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{context}</p>
        </div>
        <Button asChild>
          <a href="#/intents/umfrage-anlegen"><IconPlus size={16} />{tx('Neue Umfrage')}</a>
        </Button>
      </div>

      <DashboardGrid
        variant="split"
        kpis={
          <StatStrip>
            <StatStripItem title={tx('Offen')} value={openCards.length} tone="primary"
              onClick={() => toggleFilter('open')} active={filter === 'open'} />
            <StatStripItem title={tx('Ohne Antworten')} value={emptyCards.length}
              tone={emptyCards.length > 0 ? 'warning' : 'default'}
              onClick={() => toggleFilter('empty')} active={filter === 'empty'} />
            <StatStripItem title={tx('Geschlossen')} value={closedCards.length}
              onClick={() => toggleFilter('closed')} active={filter === 'closed'} />
          </StatStrip>
        }
        aside={
          <WorkList
            title={tx('Neueste Antworten')}
            items={allSubs.map(({ s, c }) => ({
              id: `${c.u.record_id}|${s.key}`,
              title: s.label,
              secondLine: <span className="text-muted-foreground">{c.u.fields.titel}{s.createdAt ? ` · ${fmt(s.createdAt, 'd. MMM, HH:mm')}` : ''}</span>,
            }))}
            onItemClick={id => {
              const c = cards.find(x => x.u.record_id === id.split('|')[0]);
              if (c) crud.umfragen.openDetail(c.u);
            }}
            max={6}
            empty={{ text: totalSubs === 0 ? tx('Noch keine Antworten — teile den Link einer Umfrage.') : tx('Keine Antworten.') }}
          />
        }
        primary={
          <div className="space-y-6">
            {showOpen ? (
              <section className="space-y-3">
                <h2 className="text-lg font-semibold">{tx('Offene Umfragen')}</h2>
                {visibleOpen.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                    {tx('Keine offene Umfrage in dieser Ansicht.')}
                  </div>
                ) : visibleOpen.map(renderCard)}
              </section>
            ) : null}
            {showClosed && closedCards.length > 0 ? (
              <section className="space-y-3">
                <h2 className="text-lg font-semibold">{tx('Geschlossene Umfragen')}</h2>
                {closedCards.map(renderCard)}
              </section>
            ) : null}
          </div>
        }
      />
      {crud.surfaces}
    </div>
  );
}
