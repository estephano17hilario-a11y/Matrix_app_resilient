import React, { useEffect, useState } from 'react';
import { Brain, Coffee, Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Attribute, Project } from '../../../types';
import { Chip, CupertinoSheet, DayPicker, Row, Section, Segmented, Stack, Stepper } from '../../../components/cupertino';

export const BREAK_COLOR = '#2dd4bf';

export interface RoutineStep {
  id: string;
  type: 'FOCUS' | 'BREAK';
  duration: number;
  subAttribute?: string;
}

type RoutineMode = 'DEFAULT' | 'TEMP' | 'WEEKDAY';

const DAYS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'].map((label, index) => ({ label, index }));
const newId = () => Math.random().toString(36).slice(2);
const read = (key: string): RoutineStep[] | null => {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(v) ? v : null;
  } catch { return null; }
};

/** The blocks of focus and rest of a project: always, only today, or per weekday. */
export const RoutineEditor: React.FC<{
  isOpen: boolean;
  project: Project;
  attributes: Attribute[];
  onClose: () => void;
  onUpdateProject: (p: Project) => void;
}> = ({ isOpen, project, attributes, onClose, onUpdateProject }) => {
  const { t } = useTranslation();
  const today = new Date();
  const tempKey = `matrix_temp_routine_${project.id}_${today.toISOString().split('T')[0]}`;
  const modeKey = `matrix_project_routine_mode_${project.id}`;
  const weekdayKey = (d: number) => `matrix_project_routine_${project.id}_weekday_${d}`;

  const [mode, setMode] = useState<RoutineMode>('DEFAULT');
  const [weekday, setWeekday] = useState(today.getDay());
  const [steps, setSteps] = useState<RoutineStep[]>([]);
  const [days, setDays] = useState<number[]>([]);
  const [openStep, setOpenStep] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode((localStorage.getItem(modeKey) as RoutineMode) || 'DEFAULT');
    setOpenStep(null);
  }, [isOpen, modeKey]);

  useEffect(() => {
    if (!isOpen) return;
    const base = (project.focusRoutine || []) as RoutineStep[];
    setSteps(mode === 'TEMP' ? read(tempKey) ?? base : mode === 'WEEKDAY' ? read(weekdayKey(weekday)) ?? base : base);
    setDays(project.focusRoutineDays || []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, weekday, project]);

  const attr = attributes.find(a => a.id === project.attribute);
  const subTraits = attr?.subTraits || [];
  const accent = project.color || attr?.color || '#3b82f6';

  const lastOf = (type: RoutineStep['type']) => [...steps].reverse().find(s => s.type === type)?.duration ?? (type === 'FOCUS' ? project.pomoDuration || 25 : project.breakDuration || 5);
  const insert = (at: number, type: RoutineStep['type']) => setSteps(list => [...list.slice(0, at), { id: newId(), type, duration: lastOf(type) }, ...list.slice(at)]);
  const patch = (id: string, p: Partial<RoutineStep>) => setSteps(list => list.map(s => (s.id === id ? { ...s, ...p } : s)));

  const save = () => {
    localStorage.setItem(modeKey, mode);
    if (mode === 'TEMP') localStorage.setItem(tempKey, JSON.stringify(steps));
    else if (mode === 'WEEKDAY') localStorage.setItem(weekdayKey(weekday), JSON.stringify(steps));
    const saved: Project = mode === 'DEFAULT' ? { ...project, focusRoutine: steps, focusRoutineDays: days } : project;
    if (mode === 'DEFAULT') onUpdateProject(saved);
    // The open session reads its steps again.
    window.dispatchEvent(new CustomEvent(`matrix_focus_routine_updated_${project.id}`, { detail: { project: saved } }));
    onClose();
  };

  const minutes = steps.reduce((n, s) => n + s.duration, 0);
  const nameOf = (type: RoutineStep['type']) => (type === 'FOCUS' ? t('focus.s.focus', 'Enfoque') : t('focus.s.break', 'Descanso'));

  return (
    <CupertinoSheet
      isOpen={isOpen} onClose={onClose} accent={accent}
      title={t('focus.s.routine', 'Rutina')}
      subtitle={steps.length ? t('focus.s.routineSum', { defaultValue: '{{n}} pasos · {{m}} min', n: steps.length, m: minutes }) : undefined}
      primaryLabel={t('cu.save', 'Guardar')} onPrimary={save}
    >
      <Stack className="cu-tight">
        <Segmented<RoutineMode>
          tall value={mode} onChange={setMode}
          options={[
            { value: 'DEFAULT', label: t('focus.s.always', 'Siempre') },
            { value: 'TEMP', label: t('focus.s.onlyToday', 'Solo hoy') },
            { value: 'WEEKDAY', label: t('focus.s.byDay', 'Por día') },
          ]}
        />
        {mode === 'WEEKDAY' && <DayPicker days={DAYS} selected={[weekday]} onToggle={setWeekday} />}

        <div className="fx-steps">
          {steps.map((s, i) => {
            const focus = s.type === 'FOCUS';
            const sub = focus ? subTraits.find(st => st.id === s.subAttribute)?.name : undefined;
            const canOpen = focus && subTraits.length > 0;
            return (
              <React.Fragment key={s.id || i}>
                <div className="cu-group">
                  <Row
                    icon={focus ? <Brain size={17} /> : <Coffee size={17} />}
                    iconColor={focus ? accent : BREAK_COLOR}
                    trailing={(
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Stepper value={s.duration} min={1} max={180} step={focus ? 5 : 1} onChange={(duration) => patch(s.id, { duration })} label={nameOf(s.type)} />
                        <button type="button" className="cu-batch-x" style={{ width: 36, marginRight: -10 }} onClick={() => setSteps(list => list.filter(x => x.id !== s.id))} aria-label={t('common.delete', 'Eliminar')}><X size={16} strokeWidth={2.6} /></button>
                      </span>
                    )}
                  >
                    <button type="button" className="cu-row-main" style={{ border: 0, background: 'transparent', color: 'inherit', textAlign: 'left', minHeight: 44, justifyContent: 'center' }} disabled={!canOpen} onClick={() => setOpenStep(openStep === s.id ? null : s.id)}>
                      <span className="cu-row-label">{s.duration} min</span>
                      <span className="cu-row-sub">{sub ? `${nameOf(s.type)} · ${sub}` : nameOf(s.type)}</span>
                    </button>
                  </Row>
                  {canOpen && openStep === s.id && (
                    <div className="cu-chips" style={{ padding: '0 14px 14px' }}>
                      <Chip soft on={!s.subAttribute} onClick={() => patch(s.id, { subAttribute: undefined })}>{t('common.none', 'Ninguno')}</Chip>
                      {subTraits.map(st => <Chip key={st.id} soft on={s.subAttribute === st.id} onClick={() => patch(s.id, { subAttribute: st.id })}>{st.name}</Chip>)}
                    </div>
                  )}
                </div>
                {i < steps.length - 1 && steps[i + 1].type === s.type && (
                  <button type="button" className="fx-insert" onClick={() => insert(i + 1, focus ? 'BREAK' : 'FOCUS')}>
                    <Plus size={14} strokeWidth={2.6} /> {nameOf(focus ? 'BREAK' : 'FOCUS')}
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </div>
        {!steps.length && <p className="cu-section-footer" style={{ textAlign: 'center' }}>{t('focus.s.noSteps', 'Alterna bloques de enfoque y descanso.')}</p>}
        <div className="cu-pair">
          {(['FOCUS', 'BREAK'] as const).map(type => (
            <button key={type} type="button" className="fx-insert" style={{ minHeight: 46, justifyContent: 'center', alignSelf: 'auto', fontSize: 14.5 }} onClick={() => insert(steps.length, type)}>
              <Plus size={16} strokeWidth={2.6} /> {nameOf(type)}
            </button>
          ))}
        </div>

        {mode === 'DEFAULT' && (
          <Section label={t('focus.s.activeDays', 'Días activos')} footer={days.length ? undefined : t('focus.s.everyDay', 'Sin días elegidos, se usa todos los días.')}>
            <div style={{ padding: 10 }}>
              <DayPicker days={DAYS} selected={days} onToggle={(d) => setDays(list => (list.includes(d) ? list.filter(x => x !== d) : [...list, d].sort((a, b) => a - b)))} />
            </div>
          </Section>
        )}
      </Stack>
    </CupertinoSheet>
  );
};
