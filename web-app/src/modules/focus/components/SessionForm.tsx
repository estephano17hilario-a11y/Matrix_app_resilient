import React, { useEffect, useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { addMinutes, format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import type { Attribute, Project } from '../../../types';
import { Chip, CupertinoSheet, InputRow, Section, Stack } from '../../../components/cupertino';
import { TimeWheel } from './TimeWheel';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const WHEEL = 156;

/** Logs a past session by hand, or corrects one. */
export const SessionForm: React.FC<{
  open: boolean;
  session?: NonNullable<Project['sessions']>[number];
  project: Project;
  attribute?: Attribute;
  onClose: () => void;
  onSave: (durationMinutes: number, date: Date, subTraitId?: string) => void;
}> = ({ open, session, project, attribute, onClose, onSave }) => {
  const { t } = useTranslation();
  const [minutes, setMinutes] = useState(0);
  const [start, setStart] = useState(() => new Date());
  const [subTrait, setSubTrait] = useState<string | undefined>();
  const subTraits = useMemo(() => attribute?.subTraits ?? [], [attribute]);

  useEffect(() => {
    if (!open) return;
    setMinutes(session ? Math.floor(session.duration / 60) : 0);
    setStart(session ? new Date(session.date) : new Date());
    setSubTrait(session?.subTraitId);
  }, [open, session]);

  const pickStart = (v: string) => {
    const [h, m] = v.split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return;
    setStart(d => { const n = new Date(d); n.setHours(h, m); return n; });
  };

  return (
    <CupertinoSheet
      isOpen={open} onClose={onClose} accent={project.color || attribute?.color || '#3b82f6'} zIndex={100000}
      title={session ? t('focus.s.editSession', 'Editar sesión') : t('focus.s.newSession', 'Nueva sesión')}
      subtitle={project.title}
      primaryLabel={t('cu.save', 'Guardar')} primaryDisabled={minutes <= 0}
      onPrimary={() => { if (minutes > 0) onSave(minutes, start, subTrait); }}
    >
      <Stack className="cu-tight">
        <Section label={t('focus.manual.duration')}>
          <div className="fx-wheels">
            <TimeWheel value={Math.min(23, Math.floor(minutes / 60))} onChange={(h) => setMinutes(m => h * 60 + (m % 60))} items={HOURS} height={WHEEL} itemHeight={48} />
            <span>h</span>
            <TimeWheel value={minutes % 60} onChange={(v) => setMinutes(m => Math.floor(m / 60) * 60 + v)} items={MINUTES} height={WHEEL} itemHeight={48} />
            <span>min</span>
          </div>
        </Section>
        <Section footer={minutes > 0 ? `${t('focus.s.endsAt', 'Termina a las')} ${format(addMinutes(start, minutes), 'H:mm')}` : undefined}>
          <InputRow icon={<Clock size={16} />} iconColor="#0a84ff" label={t('focus.s.startTime', 'Hora de inicio')} type="time" right value={format(start, 'HH:mm')} onChange={pickStart} />
        </Section>
        {subTraits.length > 0 && (
          <div className="cu-chips">
            <Chip soft on={!subTrait} onClick={() => setSubTrait(undefined)}>{t('focus.manual.toMainTrait')}</Chip>
            {subTraits.map(st => <Chip key={st.id} soft on={subTrait === st.id} onClick={() => setSubTrait(st.id)}>{st.name}</Chip>)}
          </div>
        )}
      </Stack>
    </CupertinoSheet>
  );
};
