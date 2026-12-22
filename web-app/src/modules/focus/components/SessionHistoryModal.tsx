import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, PencilLine, Plus, SlidersHorizontal, Target, Trash2, Waves } from 'lucide-react';
import { addDays, addMonths, addWeeks, differenceInDays, endOfDay, endOfMonth, endOfWeek, format, isToday, startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import type { Attribute, Project } from '../../../types';
import { CupertinoSheet, Row, Section, Segmented, Stack } from '../../../components/cupertino';
import { SessionForm } from './SessionForm';

type Timeframe = 'DAY' | 'WEEK' | 'MONTH';
type Session = NonNullable<Project['sessions']>[number];

/** Older sessions can be read but not changed. */
const EDITABLE_DAYS = 7;
const PAGE = 30;

const kindOf = (s: Session) => {
  const any = s as any;
  if (any.type === 'MANUAL' || any.mode === 'MANUAL' || any.isManual) return 'MANUAL';
  if (any.type === 'STOPWATCH' || any.mode === 'STOPWATCH' || any.mode === 'FLOW') return 'FLOW';
  return 'POMO';
};

const lengthOf = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};

interface SessionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenCustomization?: () => void;
  project: Project;
  attribute?: Attribute;
  onUpdateProject: (p: Project) => void;
  onDeleteSession?: (projectId: string, sessionId: string) => void;
  onAddSession?: (durationMinutes: number, type: 'POMO' | 'STOPWATCH' | 'MANUAL', sessionId?: string, sessionDate?: string, subTraitId?: string) => void;
  onEditSession?: (projectId: string, sessionId: string, newDurationMinutes: number, newDateStr: string, newSubTraitId?: string) => void;
  isActive?: boolean;
  onShowWarning?: () => void;
}

export const SessionHistoryModal: React.FC<SessionHistoryModalProps> = React.memo(({ isOpen, onClose, onOpenCustomization, project, attribute, onUpdateProject, onDeleteSession, onAddSession, onEditSession, isActive, onShowWarning }) => {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState<{ open: boolean; session?: Session }>({ open: false });
  const [timeframe, setTimeframe] = useState<Timeframe>('MONTH');
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const accent = project.color || attribute?.color || '#3b82f6';
  const locale = i18n.language.startsWith('es') ? es : undefined;

  const period = useMemo(() => {
    const now = new Date();
    if (timeframe === 'DAY') {
      const d = addDays(now, offset);
      return { start: startOfDay(d), end: endOfDay(d), label: isToday(d) ? t('focus.s.today', 'Hoy') : format(d, 'd MMMM yyyy', { locale }) };
    }
    if (timeframe === 'WEEK') {
      const d = addWeeks(now, offset);
      const start = startOfWeek(d, { weekStartsOn: 1 });
      const end = endOfWeek(d, { weekStartsOn: 1 });
      return { start, end, label: `${format(start, 'd MMM', { locale })} – ${format(end, 'd MMM', { locale })}` };
    }
    const d = addMonths(now, offset);
    return { start: startOfMonth(d), end: endOfMonth(d), label: format(d, 'LLLL yyyy', { locale }) };
  }, [timeframe, offset, locale, t]);

  const sessions = useMemo(() => {
    if (!isOpen) return [];
    return (project.sessions || [])
      .filter(s => { const d = new Date(s.date); return d >= period.start && d <= period.end; })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [isOpen, project.sessions, period]);
  const total = sessions.reduce((n, s) => n + s.duration, 0);

  const move = (to: number) => { setOffset(to); setLimit(PAGE); };
  /** Nothing in the history can change while the timer runs. */
  const whenStopped = (run: () => void) => {
    if (isActive) { onClose(); onShowWarning?.(); } else run();
  };
  const isEditable = (s: Session) => Math.abs(differenceInDays(new Date(), new Date(s.date))) <= EDITABLE_DAYS;

  const save = (durationMinutes: number, date: Date, subTraitId?: string) => {
    const editing = form.session;
    setForm(f => ({ ...f, open: false }));
    if (!editing) {
      const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString();
      onAddSession?.(durationMinutes, 'MANUAL', id, date.toISOString(), subTraitId);
    } else if (onEditSession) {
      onEditSession(project.id, editing.id, durationMinutes, date.toISOString(), subTraitId);
    } else {
      const list = (project.sessions || []).map(s => (s.id === editing.id
        ? { ...s, duration: Math.round(durationMinutes * 60), date: date.toISOString(), subTraitId, type: 'MANUAL' as const, isManual: true }
        : s));
      onUpdateProject({ ...project, sessions: list as any[], totalTime: list.reduce((n, s) => n + s.duration, 0) });
    }
  };

  const kinds = {
    MANUAL: { label: t('focus.s.manual', 'Registro manual'), color: '#e09112', icon: <PencilLine size={16} /> },
    FLOW: { label: t('focus.s.flow', 'Flujo'), color: '#0a84ff', icon: <Waves size={16} /> },
    POMO: { label: t('focus.s.focus', 'Enfoque'), color: accent, icon: <Target size={16} /> },
  };

  return (
    <>
      <CupertinoSheet
        isOpen={isOpen} onClose={onClose} accent={accent}
        title={t('focus.history.title', 'Historial de Enfoque')}
        subtitle={t('focus.s.totalOf', { defaultValue: '{{time}} en total', time: lengthOf(project.totalTime || 0) })}
      >
        <Stack className="cu-tight">
          <Segmented<Timeframe>
            tall value={timeframe} onChange={(v) => { setTimeframe(v); move(0); }}
            options={[
              { value: 'DAY', label: t('focus.s.day', 'Día') },
              { value: 'WEEK', label: t('focus.s.week', 'Semana') },
              { value: 'MONTH', label: t('focus.s.month', 'Mes') },
            ]}
          />
          <div className="fx-period">
            <button type="button" onClick={() => move(offset - 1)} aria-label={t('focus.s.previous', 'Anterior')}><ChevronLeft size={20} /></button>
            <span><b>{period.label}</b>{lengthOf(total)}</span>
            <button type="button" disabled={offset >= 0} onClick={() => move(offset + 1)} aria-label={t('focus.s.next', 'Siguiente')}><ChevronRight size={20} /></button>
          </div>

          <Section>
            {sessions.length === 0 && <p className="fx-empty">{t('focus.s.emptyPeriod', 'Sin sesiones en estas fechas')}</p>}
            {sessions.slice(0, limit).map(s => {
              const kind = kinds[kindOf(s)];
              const d = new Date(s.date);
              const editable = isEditable(s);
              return (
                <Row
                  key={s.id}
                  icon={kind.icon} iconColor={kind.color}
                  trailing={editable && onDeleteSession
                    ? <button type="button" className="cu-batch-x" style={{ width: 40, height: 44, marginRight: -12 }} onClick={() => whenStopped(() => setDeletingId(s.id))} aria-label={t('common.delete', 'Eliminar')}><Trash2 size={17} /></button>
                    : <Lock size={14} style={{ opacity: 0.4 }} />}
                  value={lengthOf(s.duration)}
                >
                  <button
                    type="button" className="cu-row-main"
                    style={{ border: 0, background: 'transparent', color: 'inherit', textAlign: 'left', minHeight: 44, justifyContent: 'center' }}
                    onClick={() => whenStopped(() => {
                      if (editable) setForm({ open: true, session: s });
                      else toast(t('focus.s.readOnly', 'Solo se pueden editar los últimos 7 días'));
                    })}
                  >
                    <span className="cu-row-label">{kind.label}</span>
                    <span className="cu-row-sub">{isToday(d) ? t('focus.s.today', 'Hoy') : format(d, 'd MMM', { locale })}, {format(d, 'H:mm')}</span>
                  </button>
                </Row>
              );
            })}
            {sessions.length > limit && <Row label={t('focus.s.more', 'Ver más')} onClick={() => setLimit(n => n + PAGE)} />}
          </Section>

          <Section>
            <Row icon={<Plus size={17} />} iconColor={accent} label={t('focus.history.logPast', 'Registrar Sesión Pasada')} chevron onClick={() => whenStopped(() => setForm({ open: true }))} />
            {onOpenCustomization && <Row icon={<SlidersHorizontal size={16} />} iconColor="#0a84ff" label={t('focus.s.look', 'Personalizar la pantalla')} chevron onClick={() => { onClose(); onOpenCustomization(); }} />}
          </Section>
        </Stack>
      </CupertinoSheet>

      <SessionForm open={isOpen && form.open} session={form.session} project={project} attribute={attribute} onClose={() => setForm(f => ({ ...f, open: false }))} onSave={save} />

      <CupertinoSheet
        isOpen={isOpen && !!deletingId} onClose={() => setDeletingId(null)} accent="#ff453a" zIndex={100001}
        title={t('focus.s.deleteTitle', '¿Eliminar este registro?')}
        primaryLabel={t('common.delete', 'Eliminar')}
        onPrimary={() => {
          const id = deletingId;
          setDeletingId(null);
          if (id && onDeleteSession) { onDeleteSession(project.id, id); toast.success(t('focus.s.deleted', 'Registro eliminado')); }
        }}
      >
        <p className="cu-section-footer" style={{ fontSize: 15, lineHeight: 1.5, paddingBottom: 8 }}>{t('focus.s.deleteBody', 'Se resta un bloque completado de tu rutina de hoy y se actualizan tus estadísticas.')}</p>
      </CupertinoSheet>
    </>
  );
});
