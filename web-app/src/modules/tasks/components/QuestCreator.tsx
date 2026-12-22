import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Ban, CalendarDays, CalendarPlus, CheckSquare, Clock, FileText, Flag, ListChecks, Plus, Repeat, Sparkles, Star, Sun, Sunrise, Target, Timer, X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Attribute, Project, Quest } from '../../../types';
import type { SmartProject } from '../../../types/SmartGoal';
import type { Difficulty } from '../../../utils/rewardCalculator';
import { parseLocalDate, toLocalISOString } from '../../../utils/dateUtils';
import { DateSelectionModal } from '../../dashboard/components/DateSelectionModal';
import { DurationPicker } from '../../dashboard/components/DurationPicker';
import { TimePicker } from '../../../components/ui/TimePicker';
import {
    ChoiceCards, Field, OptionalPill, RewardPreview, Row, Stepper, TraitGrid, WizardSheet, Chip, resolveTraitIcon, traitLabelOf, type WizardStep,
} from '../../../components/cupertino';
import {
    draftToQuest, loadBatch, newDraft, repeatReady, rewardOf, saveBatch, splitPastedTasks, type QuestDraft, type RepeatKind,
} from '../questDraft';
import { ProjectPicker, RepeatEditor, repeatText, useIconRegistry } from './questFields';

/** start: one or many · one: a single task · write: the names of the batch · detail: each task of the batch */
type Flow = 'start' | 'one' | 'write' | 'detail';
type Panel = null | 'project' | 'repeat' | 'duration';
type DayMode = 'today' | 'tomorrow' | 'custom';
type RepeatChoice = Extract<RepeatKind, 'NONE' | 'INTERVAL' | 'MONTHLY'>;

const BASE_ACCENT = '#0a84ff';
const formatMinutes = (m: number) => (m >= 60 ? `${+(m / 60).toFixed(1)} h` : `${m} min`);

export interface QuestCreatorProps {
    isOpen: boolean;
    onClose: () => void;
    attributes?: Attribute[];
    projects?: Project[];
    smartProjects?: SmartProject[];
    onConfirm: (data: Partial<Quest>) => Promise<void> | void;
    onConfirmBatch?: (list: Partial<Quest>[]) => Promise<void> | void;
    lockedAttributeId?: string;
    lockedDate?: string;
    lockedSmartProjectId?: string;
    isSmartTask?: boolean;
}

export const QuestCreator: React.FC<QuestCreatorProps> = ({
    isOpen, onClose, attributes = [], projects = [], smartProjects = [], onConfirm, onConfirmBatch,
    lockedAttributeId, lockedDate, lockedSmartProjectId, isSmartTask,
}) => {
    const { t } = useTranslation();
    const icons = useIconRegistry(isOpen);
    const canBatch = !!onConfirmBatch && !isSmartTask;

    const [flow, setFlow] = useState<Flow>('start');
    const [step, setStep] = useState(0);
    const [panel, setPanel] = useState<Panel>(null);
    const [dateOpen, setDateOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [single, setSingle] = useState<QuestDraft>(() => newDraft());
    // Batch
    const [items, setItems] = useState<QuestDraft[]>([]);
    const [at, setAt] = useState(0);
    const [entry, setEntry] = useState({ title: '', description: '' });
    const [entryNote, setEntryNote] = useState(false);
    const [editingKey, setEditingKey] = useState<string | null>(null);
    const entryRef = useRef<HTMLInputElement>(null);
    const listEnd = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isOpen) return;
        setSaving(false); setPanel(null); setDateOpen(false); setStep(0);
        setSingle(newDraft({ attribute: lockedAttributeId || '', ...(lockedDate ? { deadline: lockedDate } : {}) }));
        const saved = canBatch ? loadBatch() : null;
        setItems(saved?.items ?? []);
        setAt(saved?.at ?? 0);
        setEntry({ title: '', description: '' }); setEntryNote(false); setEditingKey(null);
        setFlow(canBatch ? 'start' : 'one');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    useEffect(() => { if (isOpen && canBatch) saveBatch({ items, at }); }, [isOpen, canBatch, items, at]);

    // ── The task being filled in ──
    const batch = flow === 'write' || flow === 'detail';
    const draft = flow === 'detail' ? (items[at] ?? single) : single;
    const update = useCallback((patch: Partial<QuestDraft>) => {
        if (flow === 'detail') setItems(list => list.map((d, i) => (i === at ? { ...d, ...patch } : d)));
        else setSingle(d => ({ ...d, ...patch }));
    }, [flow, at]);

    const trait = attributes.find(a => a.id === draft.attribute);
    const accent = flow === 'start' || flow === 'write' ? BASE_ACCENT : (trait?.color || BASE_ACCENT);
    const TraitIcon = useMemo(() => resolveTraitIcon(trait, icons, CheckSquare), [trait, icons]);

    // ── Batch: writing ──
    const commitEntry = (): QuestDraft[] => {
        const title = entry.title.trim();
        if (!title) return items;
        const next = editingKey
            ? items.map(d => (d.key === editingKey ? { ...d, title, description: entry.description.trim() } : d))
            : [...items, newDraft({ title, description: entry.description.trim() })];
        setItems(next);
        setEntry({ title: '', description: '' });
        setEntryNote(false);
        setEditingKey(null);
        return next;
    };
    const addEntry = () => {
        commitEntry();
        entryRef.current?.focus();
        requestAnimationFrame(() => listEnd.current?.scrollIntoView({ block: 'nearest' }));
    };
    const onPaste = (e: React.ClipboardEvent) => {
        const lines = splitPastedTasks(e.clipboardData.getData('text'));
        if (lines.length < 2) return;
        e.preventDefault();
        setItems(list => [...list, ...lines.map(title => newDraft({ title }))]);
    };
    const removeItem = (key: string) => {
        setItems(list => list.filter(d => d.key !== key));
        setAt(0);
        if (editingKey === key) { setEditingKey(null); setEntry({ title: '', description: '' }); }
    };
    const editItem = (d: QuestDraft) => {
        setEditingKey(d.key);
        setEntry({ title: d.title, description: d.description });
        setEntryNote(!!d.description);
        entryRef.current?.focus();
    };

    // ── Saving ──
    const ctx = { smartProjects, lockedSmartProjectId, isSmartTask };
    const save = async (work: () => Promise<void> | void) => {
        if (saving) return;
        setSaving(true);
        try { await work(); } catch (error) { console.error('Failed to save tasks', error); } finally { setSaving(false); }
    };
    const saveOne = () => save(() => onConfirm(draftToQuest(single, ctx)));
    const saveMany = (list: QuestDraft[]) => save(async () => {
        await onConfirmBatch?.(list.map(d => draftToQuest(d, ctx)));
        saveBatch(null);
        setItems([]);
    });
    /** The rest of the batch takes everything but the name and note from the task on screen. */
    const applyToRest = () => {
        const { key: _k, title: _t, description: _d, ...shared } = items[at];
        saveMany(items.map((d, i) => (i > at ? { ...d, ...shared } : d)));
    };

    // ── Blocks ──
    const todayISO = toLocalISOString(new Date());
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowISO = toLocalISOString(tomorrow);
    const dayMode: DayMode = draft.deadline === todayISO ? 'today' : draft.deadline === tomorrowISO ? 'tomorrow' : 'custom';
    const shortDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
    const need = { missingLabel: t('cu.need.pick', 'Falta elegir'), optionalLabel: t('cu.need.optional', 'Opcional') };
    const repeat = draft.repeat;
    const repeatOk = repeatReady(repeat);
    const linked = projects.find(p => p.id === draft.projectId)?.title || smartProjects.find(p => p.id === draft.projectId)?.mainGoal;

    const startStep: WizardStep = {
        key: 'choose',
        title: t('cu.wiz.task.t0', '¿Qué vas a crear?'),
        hint: t('cu.wiz.task.h0', 'Una sola tarea, o varias de golpe.'),
        icon: <Plus size={16} />,
        valid: false,
        noCta: true,
        content: (
            <div className="cu-start">
                <button type="button" className="cu-start-card" data-tour="quest-one" onClick={() => { setStep(0); setFlow('one'); }}>
                    <span className="cu-start-art" style={{ ['--art' as any]: '#0a84ff' }}><i><CheckSquare size={21} /></i></span>
                    <span className="cu-start-text">
                        <b>{t('cu.wiz.task.one', 'Crear tarea')}</b>
                        <span>{t('cu.wiz.task.oneSub', 'Una, con todos sus detalles.')}</span>
                    </span>
                </button>
                <button type="button" className="cu-start-card" onClick={() => { setStep(0); setFlow('write'); }}>
                    <span className="cu-start-art cu-many" style={{ ['--art' as any]: '#8b5cf6' }}><i /><i /><i><ListChecks size={21} /></i></span>
                    <span className="cu-start-text">
                        <b>{items.length ? t('cu.wiz.task.resume', 'Continuar tu lote') : t('cu.wiz.task.many', 'Crear lote de tareas')}</b>
                        <span>{items.length
                            ? t('cu.wiz.task.resumeSub', { defaultValue: 'Tienes {{n}} sin terminar.', n: items.length })
                            : t('cu.wiz.task.manySub', 'Escribe los nombres ahora y los detalles después.')}</span>
                    </span>
                </button>
            </div>
        ),
    };

    const whatStep: WizardStep = {
        key: 'what',
        title: t('cu.wiz.task.t1', '¿Qué quieres hacer?'),
        hint: t('cu.wiz.task.h1', 'Dale un nombre claro a tu tarea. Puedes añadir una nota si quieres.'),
        icon: <Star size={16} />,
        valid: !!draft.title.trim(),
        missing: t('cu.wiz.nameFirst', 'Escribe un nombre para continuar'),
        content: (
            <>
                <Field label={t('cu.wiz.name', 'Nombre')} required missing={!draft.title.trim()} missingLabel={t('cu.need.write', 'Falta escribir')}>
                    <div className="cu-bigfield">
                        <input
                            className="cu-input" value={draft.title} onChange={(e) => update({ title: e.target.value })}
                            placeholder={t('modals.quest.namePlaceholder')} aria-label={t('cu.wiz.name', 'Nombre')} autoFocus
                        />
                    </div>
                </Field>
                <Field label={t('cu.wiz.noteOnly', 'Nota')} optional {...need}>
                    <div className="cu-desc">
                        <FileText size={17} />
                        <input className="cu-input" value={draft.description} onChange={(e) => update({ description: e.target.value })} placeholder={t('modals.quest.briefingPlaceholder')} aria-label={t('cu.wiz.note', 'Nota (opcional)')} />
                    </div>
                </Field>
            </>
        ),
    };

    const pickTrait = (id: string) => update(id === draft.attribute ? {} : { attribute: id, subAttribute: '' });
    const effortStep: WizardStep = {
        key: 'effort',
        title: t('cu.wiz.task.t2b', 'Dificultad y rasgo'),
        hint: t('cu.wiz.task.h2b', 'Cuánto cuesta y qué parte de ti hace crecer.'),
        icon: <Flag size={16} />,
        valid: !!draft.attribute,
        missing: t('cu.wiz.traitFirst', 'Elige un rasgo para continuar'),
        content: (
            <>
                <Field label={t('cu.difficulty', 'Dificultad')} required missing={!draft.difficulty} {...need}>
                    <ChoiceCards<Difficulty>
                        value={draft.difficulty}
                        onChange={(difficulty) => update({ difficulty })}
                        options={[
                            { value: 'C', label: t('modals.quest.difficulties.Basic'), sub: 'C', color: '#3aa8d8' },
                            { value: 'B', label: t('modals.quest.difficulties.Medium'), sub: 'B', color: '#30b152' },
                            { value: 'A', label: t('modals.quest.difficulties.Hard'), sub: 'A', color: '#f08c00' },
                            { value: 'S', label: t('modals.quest.difficulties.Epic'), sub: 'S', color: '#af52de' },
                        ]}
                    />
                </Field>
                <Field label={t('cu.trait', 'Rasgo')} required missing={!draft.attribute} {...need} data-tour="quest-trait">
                    <TraitGrid
                        compact
                        attributes={lockedAttributeId ? attributes.filter(a => a.id === lockedAttributeId) : attributes}
                        value={draft.attribute} registry={icons} fallbackIcon={Sparkles} t={t} onPick={pickTrait}
                    />
                </Field>
                {trait?.subTraits && trait.subTraits.length > 0 && (
                    <Field label={t('habits.subTrait', 'Sub-rasgo')} optional {...need}>
                        <div className="cu-chips">
                            {trait.subTraits.map(st => (
                                <Chip key={st.id} soft on={draft.subAttribute === st.id} onClick={() => update({ subAttribute: draft.subAttribute === st.id ? '' : st.id })}>{st.name}</Chip>
                            ))}
                        </div>
                    </Field>
                )}
                {!lockedSmartProjectId && (projects.length > 0 || smartProjects.length > 0) && (
                    <Field label={t('cu.project', 'Proyecto')} optional {...need}>
                        <div className="cu-group">
                            <Row
                                icon={<Target size={16} />} iconColor={linked ? accent : 'rgba(255,255,255,0.14)'}
                                label={linked || t('cu.wiz.task.link', 'Enlazar a un proyecto')} chevron onClick={() => setPanel('project')}
                            />
                        </div>
                    </Field>
                )}
            </>
        ),
    };

    const whenStep: WizardStep = {
        key: 'when',
        title: t('cu.wiz.task.t3b', '¿Cuándo la harás?'),
        hint: t('cu.wiz.task.h3b', 'Elige el día. La hora y la duración son opcionales.'),
        icon: <CalendarDays size={16} />,
        valid: !!draft.deadline && repeatOk,
        missing: t('cu.wiz.task.repeatFirst', 'Elige qué días del mes se repite'),
        content: (
            <>
                <Field label={t('cu.day', 'Día')} required missing={!draft.deadline} {...need} data-tour="quest-day">
                    {lockedDate ? (
                        <div className="cu-desc"><CalendarDays size={17} /><b style={{ fontWeight: 600 }}>{shortDate(parseLocalDate(lockedDate))}</b></div>
                    ) : (
                        <ChoiceCards<DayMode>
                            value={dayMode}
                            onChange={(m) => { if (m === 'custom') setDateOpen(true); else update({ deadline: m === 'today' ? todayISO : tomorrowISO }); }}
                            options={[
                                { value: 'today', label: t('dashboard.today', 'Hoy'), sub: shortDate(new Date()), icon: <Sun size={17} /> },
                                { value: 'tomorrow', label: t('cu.tomorrow', 'Mañana'), sub: shortDate(tomorrow), icon: <Sunrise size={17} /> },
                                { value: 'custom', label: t('cu.otherDay', 'Otro día'), sub: dayMode === 'custom' ? shortDate(parseLocalDate(draft.deadline)) : t('cu.pickDate', 'Elegir fecha'), icon: <CalendarPlus size={17} /> },
                            ]}
                        />
                    )}
                </Field>
                <Field label={t('cu.repeat', 'Repetición')} required missing={!repeatOk} {...need} missingLabel={t('cu.need.days', 'Faltan los días')}>
                    <ChoiceCards<RepeatChoice>
                        value={repeat.type === 'WEEKLY' ? null : repeat.type}
                        onChange={(type) => {
                            if (type !== repeat.type) update({ repeat: { ...repeat, type, days: [] } });
                            if (type === 'MONTHLY') setPanel('repeat');
                        }}
                        options={[
                            { value: 'NONE', label: t('cu.repeatNo', 'Una vez'), icon: <Ban size={16} /> },
                            { value: 'INTERVAL', label: t('cu.repeatDays', 'Cada X días'), icon: <Repeat size={16} /> },
                            { value: 'MONTHLY', label: t('cu.repeatMonth', 'Cada mes'), icon: <CalendarDays size={16} /> },
                        ]}
                    />
                    {repeat.type !== 'NONE' && (
                        <div className="cu-group" style={{ marginTop: 8 }}>
                            {repeat.type === 'INTERVAL' ? (
                                <Row
                                    label={repeatText(repeat, t)}
                                    trailing={<Stepper value={repeat.interval} min={1} max={365} onChange={(interval) => update({ repeat: { ...repeat, interval } })} label={t('cu.repeat', 'Repetición')} />}
                                />
                            ) : (
                                <Row
                                    label={repeat.monthlyType === 'LAST_DAY' ? t('habits.lastDayOfMonth', 'Último día del mes')
                                        : repeat.days.length ? `${t('tasks.recurrence.days', 'Días')} ${repeat.days.join(', ')}` : t('cu.pickMonthDays', 'Elegir los días')}
                                    chevron onClick={() => setPanel('repeat')}
                                />
                            )}
                        </div>
                    )}
                </Field>
                <div className="cu-opts">
                    <TimePicker
                        value={draft.deadlineTime}
                        onChange={(deadlineTime) => update({ deadlineTime })}
                        label={t('modals.quest.dueTime', 'Hora')}
                        trigger={(open, text) => (
                            <OptionalPill icon={<Clock size={15} />} label={t('cu.addTime', 'Añadir hora')} value={text} onClick={open} onClear={() => update({ deadlineTime: '' })} clearLabel={t('common.clear', 'Quitar')} />
                        )}
                    />
                    <OptionalPill
                        icon={<Timer size={15} />} label={t('cu.addDuration', 'Añadir duración')} value={draft.estimatedTime > 0 ? formatMinutes(draft.estimatedTime) : undefined}
                        onClick={() => setPanel('duration')} onClear={() => update({ estimatedTime: 0 })} clearLabel={t('common.clear', 'Quitar')}
                    />
                </div>
            </>
        ),
    };

    const hasEntry = !!entry.title.trim();
    const total = items.length + (hasEntry && !editingKey ? 1 : 0);
    const writeStep: WizardStep = {
        key: 'write',
        title: t('cu.wiz.task.t1m', 'Apunta todas tus tareas'),
        hint: t('cu.wiz.task.h1m', 'Solo los nombres. Después rellenamos los detalles.'),
        icon: <ListChecks size={16} />,
        valid: total > 0,
        missing: t('cu.wiz.task.manyFirst', 'Escribe al menos una tarea'),
        ctaLabel: total > 0 ? t('cu.wiz.task.manyNext', { defaultValue: 'Continuar con {{n}}', n: total }) : undefined,
        content: (
            <>
                {items.length > 0 && (
                    <div className="cu-batch-list">
                        {items.map((d, i) => (
                            <div key={d.key} className={`cu-batch-item${d.key === editingKey ? ' cu-on' : ''}`}>
                                <button type="button" className="cu-batch-main" onClick={() => editItem(d)}>
                                    <b>{i + 1}</b>
                                    <span><strong>{d.title}</strong>{d.description ? <small>{d.description}</small> : null}</span>
                                </button>
                                <button type="button" className="cu-batch-x" onClick={() => removeItem(d.key)} aria-label={`${t('common.delete', 'Eliminar')}: ${d.title}`}><X size={16} strokeWidth={2.6} /></button>
                            </div>
                        ))}
                        <div ref={listEnd} />
                    </div>
                )}
                <div className="cu-field-wrap" data-need={total === 0 ? '1' : undefined}>
                    <div className="cu-need-box">
                        <div className="cu-bigfield">
                            <input
                                ref={entryRef} className="cu-input" value={entry.title} autoFocus enterKeyHint="next"
                                onChange={(e) => { const title = e.target.value; setEntry(v => ({ ...v, title })); }}
                                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); addEntry(); } }}
                                onPaste={onPaste}
                                placeholder={items.length ? t('cu.wiz.task.another', 'Otra tarea…') : t('modals.quest.namePlaceholder')}
                                aria-label={t('cu.wiz.name', 'Nombre')}
                            />
                            <button type="button" className="cu-addbtn" disabled={!hasEntry} onClick={addEntry} aria-label={t('cu.wiz.task.add', 'Añadir tarea')}><Plus size={21} strokeWidth={2.6} /></button>
                        </div>
                    </div>
                </div>
                {entryNote ? (
                    <div className="cu-desc">
                        <FileText size={17} />
                        <input
                            className="cu-input" value={entry.description} autoFocus={!entry.description}
                            onChange={(e) => { const description = e.target.value; setEntry(v => ({ ...v, description })); }}
                            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); addEntry(); } }}
                            placeholder={t('modals.quest.briefingPlaceholder')} aria-label={t('cu.wiz.note', 'Nota (opcional)')}
                        />
                    </div>
                ) : (
                    <div className="cu-opts">
                        <OptionalPill icon={<FileText size={15} />} label={t('cu.addNote', 'Añadir descripción')} onClick={() => setEntryNote(true)} onClear={() => setEntryNote(false)} />
                    </div>
                )}
            </>
        ),
    };

    // ── Which blocks, and where we are ──
    const lastTask = at >= items.length - 1;
    const rest = items.length - 1 - at;
    const detailSteps: WizardStep[] = [effortStep, {
        ...whenStep,
        ctaLabel: lastTask
            ? (items.length === 1 ? t('cu.wiz.createTask', 'Crear tarea') : t('cu.wiz.task.createMany', { defaultValue: 'Crear {{n}} tareas', n: items.length }))
            : t('cu.wiz.task.nextTask', 'Siguiente tarea'),
        secondary: rest > 0 ? {
            label: t('cu.wiz.task.sameForRest', { defaultValue: 'Usar lo mismo en las demás ({{n}})', n: rest }),
            onClick: applyToRest,
        } : undefined,
    }];
    const steps: WizardStep[] = flow === 'start' ? [startStep] : flow === 'write' ? [writeStep] : flow === 'detail' ? detailSteps : [whatStep, effortStep, whenStep];

    const finish = () => {
        if (flow === 'one') { saveOne(); return; }
        if (flow === 'write') {
            const list = commitEntry();
            if (!list.length) return;
            setAt(i => Math.min(i, list.length - 1)); setStep(0); setFlow('detail');
            return;
        }
        if (!lastTask) { setAt(at + 1); setStep(0); } else saveMany(items);
    };
    const back = flow === 'start' ? undefined
        : flow === 'one' ? (step > 0 ? () => setStep(step - 1) : canBatch ? () => setFlow('start') : undefined)
            : flow === 'write' ? () => { commitEntry(); setFlow('start'); }
                : () => {
                    if (step > 0) setStep(step - 1);
                    else if (at > 0) { setAt(at - 1); setStep(1); }
                    else setFlow('write');
                };

    const reward = rewardOf(draft);
    const subpanel = panel ? {
        title: panel === 'project' ? t('cu.project', 'Proyecto') : panel === 'repeat' ? t('cu.repeat', 'Repetición') : t('cu.duration', 'Duración'),
        onBack: () => setPanel(null),
        children: panel === 'project' ? (
            <ProjectPicker
                value={draft.projectId} projects={projects} smartProjects={smartProjects} attributes={attributes} pomodoroTarget={draft.pomodoroTarget}
                onPick={(projectId, attribute) => {
                    // A project suggests its trait; it never replaces the one already chosen.
                    const known = attribute && !draft.attribute && attributes.some(a => a.id === attribute);
                    update({ projectId, ...(projectId ? {} : { pomodoroTarget: 0 }), ...(known ? { attribute, subAttribute: '' } : {}) });
                    if (!projectId) setPanel(null);
                }}
                onPomodoros={(pomodoroTarget) => update({ pomodoroTarget })}
            />
        ) : panel === 'repeat' ? (
            <RepeatEditor value={repeat} onChange={(r) => update({ repeat: r })} />
        ) : <DurationPicker value={draft.estimatedTime} onChange={(estimatedTime) => update({ estimatedTime })} />,
    } : null;

    return (
        <WizardSheet
            tourKind="task"
            isOpen={isOpen}
            onClose={onClose}
            accent={accent}
            steps={steps}
            index={step}
            position={flow === 'start' ? 0 : flow === 'one' ? 1 + step : flow === 'write' ? 1 : 2 + at * 2 + step}
            bars={flow === 'start' ? { count: 1, index: -1 }
                : flow === 'one' ? undefined
                    : { count: 1 + Math.min(12, Math.max(1, total)), index: flow === 'write' ? 0 : 1 + Math.floor((at * Math.min(12, items.length)) / Math.max(1, items.length)) }}
            onIndex={setStep}
            onBack={back}
            onFinish={finish}
            finishLabel={flow === 'one' ? t('cu.wiz.createTask', 'Crear tarea') : t('cu.wiz.next', 'Siguiente')}
            finishing={saving}
            glyph={flow === 'start' ? <Plus size={36} strokeWidth={2.4} /> : flow === 'write' ? <ListChecks size={34} /> : <TraitIcon size={34} />}
            name={batch && flow !== 'detail' ? undefined : draft.title}
            lastExtra={flow === 'one' || flow === 'detail' ? (
                <RewardPreview
                    xp={reward.xp} traitXp={reward.traitXp} coins={reward.coins} traitColor={accent} TraitIcon={TraitIcon}
                    traitLabel={trait ? traitLabelOf(trait, t) : ''} bonus={reward.bonusApplied} xpLabel={t('common.xp', 'XP')} goldLabel={t('common.gold', 'Oro')}
                />
            ) : undefined}
            subpanel={subpanel}
            overlays={(
                <DateSelectionModal
                    isOpen={dateOpen}
                    onClose={() => setDateOpen(false)}
                    onSelect={(date) => update({ deadline: toLocalISOString(date) })}
                    mode="DAY"
                    currentDate={parseLocalDate(draft.deadline)}
                />
            )}
            nextLabel={t('cu.wiz.next', 'Siguiente')}
            backLabel={t('cu.wiz.back', 'Atrás')}
            doneLabel={t('cu.done', 'Listo')}
            stepOf={(i, n) => (flow === 'start' ? ''
                : flow === 'write' ? t('cu.wiz.task.batchTag', 'Lote de tareas')
                    : flow === 'detail' ? t('cu.wiz.task.taskOf', { defaultValue: 'Tarea {{i}} de {{n}}', i: at + 1, n: items.length })
                        : t('cu.wiz.stepOf', { defaultValue: 'Paso {{i}} de {{n}}', i: i + 1, n }))}
        />
    );
};
