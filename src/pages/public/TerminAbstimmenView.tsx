/**
 * TerminAbstimmenView — the public poll page: dates as columns, everybody's answers as rows,
 * the visitor's own row last. On a phone the dates stack as cards.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { IconLoader2, IconCheck } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { tx } from '@/i18n';
import { useTerminAbstimmenPage } from '@/lib/journey/pages/TerminAbstimmen';
import type { JourneyRecord } from '@/lib/journey';
import { Bound } from '@/components/blocks/Bound';
import { SuccessCard } from '@/components/blocks/SuccessStep';
import { PublicShell } from '@/components/PublicShell';

const WIDE = '(min-width: 640px)';

function useWide(): boolean {
  const get = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return wide;
}

export default function TerminAbstimmenView() {
  const page = useTerminAbstimmenPage();
  const wide = useWide();
  const v = page.vote;

  if (page.state === 'loading') return <PublicShell loading />;
  if (page.state === 'unavailable') {
    return (
      <PublicShell>
        <div className="flex flex-col items-start gap-3" role="alert">
          <p className="text-sm">{tx('Die Umfrage konnte gerade nicht geladen werden.')}</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Erneut versuchen')}</Button>
        </div>
      </PublicShell>
    );
  }
  if (page.state === 'missing-link') {
    return (
      <PublicShell>
        <p className="text-sm" role="alert" data-public-link-invalid="">{tx('Dieser Link ist unvollständig. Bitte öffne den Link, den du bekommen hast.')}</p>
      </PublicShell>
    );
  }

  const yesKey = v.yesKey;
  const isClosed = page.state === 'closed';
  const full = (o: JourneyRecord): string => { const t = v.titleOf(o); return [t.title, t.subtitle].filter(Boolean).join(', '); };
  const count = (optionId: string, key: string | null | undefined): number => (key ? v.counts[optionId]?.[key] ?? 0 : 0);
  const maybeKey = v.maybeKey;
  const isBest = (o: JourneyRecord) => v.finalId === o.id || (!v.finalId && v.top?.id === o.id);
  const mark = (o: JourneyRecord): ReactNode => (v.finalId === o.id
    ? <span className="mt-1 inline-block rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{tx('Finaler Termin')}</span>
    : v.top?.id === o.id
      ? <span className="mt-1 inline-block rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground" data-vote-top="">{tx('Meiste Ja')}</span>
      : null);

  const tallyOf = (o: JourneyRecord): ReactNode => (
    <span data-vote-tally="">
      <span className="font-semibold">{count(o.id, yesKey)}</span> {tx('Ja')}
      {maybeKey ? <> · <span className="font-semibold">{count(o.id, maybeKey)}</span> {tx('Vielleicht')}</> : null}
    </span>
  );

  const pick = (o: JourneyRecord, stacked: boolean) => (
    <div
      role="radiogroup"
      aria-label={`${v.titleOf(o).title}: ${tx('deine Antwort')}`}
      data-vote-option={o.id}
      className={`grid gap-1 ${stacked ? 'grid-cols-1' : 'grid-cols-3'} ${v.tried && !v.choices[o.id] ? 'rounded-xl ring-2 ring-destructive/40 ring-offset-2 ring-offset-background' : ''}`}
    >
      <span className="sr-only">{tx('Terminvorschlag')}</span>
      {v.choiceOptions.map(c => {
        const on = v.choices[o.id] === c.key;
        return (
          <button
            key={c.key}
            type="button"
            role="radio"
            data-key={c.key}
            aria-checked={on}
            onClick={() => v.choose(o.id, c.key)}
            className={`min-h-11 min-w-11 rounded-xl border px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card text-foreground hover:border-foreground/40'
            }`}
          >
            {c.label}
          </button>
        );
      })}
    </div>
  );

  let firstMissingSet = false;
  const missingRef = (o: JourneyRecord) => (!v.choices[o.id] && !firstMissingSet ? (firstMissingSet = true, v.firstMissing) : undefined);

  const names = (
    <div className="grid gap-3 sm:grid-cols-2" data-vote-names="">
      {v.fields.map(k => <Bound key={k} form={v.form} name={k} />)}
    </div>
  );

  const answerCell = (key: string | undefined) => {
    const text = v.labelOfChoice(key);
    const tone = key === yesKey ? 'bg-emerald-100 text-emerald-800' : key && key === maybeKey ? 'bg-amber-100 text-amber-800' : 'text-muted-foreground';
    return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{text || '—'}</span>;
  };

  /** the table: dates on top, people below, tallies at the foot; the visitor's row last */
  const matrix = (input: boolean) => (
    <div className="overflow-x-auto rounded-xl border border-border" data-vote-matrix="">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/40">
            <th scope="col" className="sticky left-0 z-10 min-w-32 bg-muted px-3 py-2 text-left text-xs font-semibold text-muted-foreground">{tx('Teilnehmende')}</th>
            {v.options.map(o => {
              const t = v.titleOf(o);
              return (
                <th key={o.id} scope="col" className={`min-w-32 px-3 py-2 text-left align-top text-xs font-semibold ${isBest(o) ? 'bg-accent text-accent-foreground' : ''}`}>
                  <div>{t.title}</div>
                  {t.subtitle ? <div className="font-normal text-muted-foreground">{t.subtitle}</div> : null}
                  {mark(o)}
                </th>
              );
            })}
          </tr>
          <tr className="border-b border-border bg-muted/20 text-xs text-muted-foreground">
            <th scope="row" className="sticky left-0 z-10 bg-muted px-3 py-2 text-left font-semibold">{tx('Stimmen')}</th>
            {v.options.map(o => <td key={o.id} className={`px-3 py-2 ${isBest(o) ? 'bg-accent/60 text-foreground' : ''}`}>{tallyOf(o)}</td>)}
          </tr>
        </thead>
        <tbody>
          {v.submissions.map(s => (
            <tr key={s.key} className="border-b border-border last:border-b-0">
              <th scope="row" className="sticky left-0 z-10 max-w-[40vw] truncate bg-card px-3 py-2 text-left font-medium">{s.label || '—'}</th>
              {v.options.map(o => <td key={o.id} className={`px-3 py-2 ${isBest(o) ? 'bg-accent/30' : ''}`}>{answerCell(v.answerOf(s, o.id))}</td>)}
            </tr>
          ))}
          {v.submissions.length === 0 && !input ? (
            <tr><td colSpan={v.options.length + 1} className="px-3 py-4 text-muted-foreground">{tx('Noch hat niemand abgestimmt.')}</td></tr>
          ) : null}
          {input ? (
            <tr className="border-t-2 border-border bg-muted/20" data-vote-input-row="">
              <th scope="row" className="sticky left-0 z-10 bg-muted px-3 py-2 text-left font-semibold">{tx('Deine Antwort')}</th>
              {v.options.map(o => <td key={o.id} className="min-w-44 px-2 py-2 align-top"><div ref={missingRef(o)}>{pick(o, false)}</div></td>)}
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );

  /** phone: one card per date with its tally and, while open, the three answers */
  const cards = (input: boolean) => (
    <ol className="flex flex-col gap-3" data-vote-list="">
      {v.options.map(o => {
        const t = v.titleOf(o);
        return (
          <li key={o.id}>
            <div ref={input ? missingRef(o) : undefined} className={`rounded-2xl border bg-card p-4 ${isBest(o) ? 'border-primary' : 'border-border'}`} data-vote-card={o.id}>
              <div className="font-semibold leading-tight">{t.title}</div>
              {t.subtitle ? <div className="text-sm text-muted-foreground">{t.subtitle}</div> : null}
              {mark(o)}
              <p className="mt-1 text-sm text-muted-foreground">{tallyOf(o)}</p>
              {input ? <div className="mt-3">{pick(o, false)}</div> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );

  const everybody = v.submissions.length === 0 ? null : (
    <details data-vote-others="">
      <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{tx('Antworten der anderen')} ({v.submissions.length})</summary>
      <div className="mt-2">{matrix(false)}</div>
    </details>
  );

  let body: ReactNode;
  if (page.state === 'empty') {
    body = <p className="text-sm text-muted-foreground" data-vote-empty="">{tx('Für diese Umfrage gibt es noch keine Termine.')}</p>;
  } else if (isClosed) {
    const final = v.final;
    body = (
      <div className="flex flex-col gap-4" data-vote-state="closed">
        <div className="rounded-2xl bg-accent p-5 text-center">
          <p className="text-sm font-semibold text-accent-foreground">{final ? tx('Der Termin steht') : tx('Diese Umfrage ist geschlossen.')}</p>
          {final ? <p className="mt-1 text-2xl font-semibold leading-tight">{v.titleOf(final).title}</p> : null}
          {final && v.titleOf(final).subtitle ? <p className="text-base text-muted-foreground">{v.titleOf(final).subtitle}</p> : null}
        </div>
        <p className="text-sm text-muted-foreground">{tx('Abstimmen ist nicht mehr möglich.')}</p>
        {wide ? matrix(false) : <>{cards(false)}{everybody}</>}
      </div>
    );
  } else if (page.state === 'sent') {
    body = (
      <div className="flex flex-col gap-4" data-vote-state="done">
        <SuccessCard success={v.justSent} role="status"
          heading={v.justSent ? tx('Danke, deine Antwort ist gespeichert.') : tx('Du hast schon abgestimmt.')}
          actions={(
            <Button type="button" variant="outline" className="min-h-11" onClick={v.another} data-journey-again="">
              {tx('Weitere Person eintragen')}
            </Button>
          )}>
          {v.mine.slice(v.justSent ? -1 : 0).map((m, i) => (
            <div key={`${m.at}-${i}`} data-vote-mine="">
              <p className="text-sm text-muted-foreground">{m.name}</p>
              <ul className="mt-1 flex flex-col gap-1 text-sm">
                {v.options.filter(o => m.choices[o.id]).map(o => (
                  <li key={o.id} className="flex justify-between gap-3"><span>{full(o)}</span><span className="font-medium">{v.labelOfChoice(m.choices[o.id])}</span></li>
                ))}
              </ul>
            </div>
          ))}
        </SuccessCard>
        {wide ? matrix(false) : <>{cards(false)}{everybody}</>}
      </div>
    );
  } else {
    const counter = v.chosen < v.options.length
      ? tx('{n} von {m} gewählt').replace('{n}', String(v.chosen)).replace('{m}', String(v.options.length))
      : tx('Alles gewählt');
    body = (
      <form onSubmit={e => { void v.send(e); }} noValidate className="flex flex-col gap-4" data-vote-state="form" data-vote-layout={wide ? 'matrix' : 'list'}>
        <p className="text-base font-medium">{tx('Welche Termine passen dir?')}</p>
        {wide ? (
          <>
            {matrix(true)}
            {names}
          </>
        ) : (
          <>
            {names}
            {cards(true)}
            {everybody}
          </>
        )}
        {v.tried && v.missing.length > 0 ? (
          <p role="alert" className="text-sm text-destructive" data-vote-missing="">{tx('Bitte noch wählen')}: {v.missing.map(full).join(' · ')}</p>
        ) : null}
        {v.askDouble ? (
          <div role="alertdialog" aria-label={tx('Schon abgestimmt')} className="rounded-xl border border-border bg-muted p-3 text-sm" data-vote-double="">
            <p>{tx('{name} hat schon abgestimmt. Trotzdem eine weitere Zeile anlegen?').replace('{name}', v.nameNow())}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={v.confirmDouble}>{tx('Ja, weitere Zeile')}</Button>
              <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={v.cancelDouble}>{tx('Abbrechen')}</Button>
            </div>
          </div>
        ) : null}
        {v.submit.offline ? (
          <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm" data-vote-offline="">
            {tx('Keine Verbindung — deine Eingaben sind gesichert. Sobald das Netz wieder da ist, senden wir sie automatisch.')}
          </p>
        ) : v.submit.limited ? (
          <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm">{tx('Gerade viele Teilnehmende — wir senden gleich noch einmal.')}</p>
        ) : v.submit.error ? (
          <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{v.submit.error.message}</p>
        ) : null}
        <div
          className="sticky bottom-0 z-20 -mx-6 flex flex-col gap-2 border-t border-border bg-card px-6 pt-3 sm:static sm:mx-0 sm:flex-row sm:items-center sm:gap-3 sm:border-0 sm:bg-transparent sm:px-0 sm:pt-0"
          style={{ paddingBottom: wide ? undefined : 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
          data-vote-bar=""
        >
          <Button type="submit" disabled={v.submit.submitting} className="min-h-11 w-full sm:w-auto" data-journey-confirm="">
            {v.submit.submitting
              ? <IconLoader2 size={16} stroke={1.5} className="mr-2 animate-spin" aria-hidden="true" />
              : <IconCheck size={16} stroke={1.5} className="mr-2" aria-hidden="true" />}
            {v.submit.submitting ? tx('Wird gesendet …') : tx('Antwort speichern')}
          </Button>
          <span className="text-center text-sm text-muted-foreground sm:text-left" aria-live="polite">{counter}</span>
        </div>
      </form>
    );
  }

  return (
    <PublicShell
      title={page.heading}
      description={page.lead || tx('Trag deinen Namen ein und wähle bei jedem Termin Ja, Vielleicht oder Nein.')}
      facts={page.facts}
      wide={wide && page.state !== 'empty'}
    >
      {body}
    </PublicShell>
  );
}
