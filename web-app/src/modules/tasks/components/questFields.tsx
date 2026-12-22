import React, { useEffect, useState } from 'react';
import { BookOpen, Hourglass, Palette, Repeat, Target } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Attribute, Project } from '../../../types';
import type { SmartProject } from '../../../types/SmartGoal';
import { ALL_MONTHS, type RepeatDraft, type RepeatKind } from '../questDraft';
import {
    Chip, DateNumberGrid, Pad, Row, Section, Segmented, Stack, Stepper, Swatches, Toggle, traitLabelOf,
} from '../../../components/cupertino';

export type IconRegistry = Record<string, React.ElementType>;

// The full icon set is big: it loads once, the first time a creator needs the trait icons.
let registry: IconRegistry | null = null;
export const useIconRegistry = (wanted: boolean): IconRegistry | null => {
    const [icons, setIcons] = useState<IconRegistry | null>(registry);
    useEffect(() => {
        if (!wanted || icons) return;
        let alive = true;
        // After the creator's entrance, so parsing it never lands on the animation.
        const id = window.setTimeout(() => {
            import('@/utils/lucideRegistry').then(mod => {
                registry = mod as unknown as IconRegistry;
                if (alive) setIcons(registry);
            }).catch(() => { /* offline chunk: the traits keep their fallback icon */ });
        }, registry ? 0 : 420);
        return () => { alive = false; window.clearTimeout(id); };
    }, [wanted, icons]);
    return icons;
};

const JOURNAL_COLORS = ['#3b82f6', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#eab308'];

export const repeatText = (r: RepeatDraft, t: (...a: any[]) => any): string =>
    r.type === 'NONE' ? t('tasks.recurrence.none', 'Nunca')
        : r.type === 'INTERVAL' ? t('cu.everyNDays', { defaultValue: 'Cada {{count}} día(s)', count: r.interval })
            : t('tasks.recurrence.monthly', 'Mensual');

/** Every detail of the repetition (panel inside the creator and the editor). */
export const RepeatEditor: React.FC<{ value: RepeatDraft; onChange: (r: RepeatDraft) => void }> = ({ value: r, onChange }) => {
    const { t } = useTranslation();
    const set = (patch: Partial<RepeatDraft>) => onChange({ ...r, ...patch });
    const toggled = (list: number[], n: number) => (list.includes(n) ? list.filter(x => x !== n) : [...list, n].sort((a, b) => a - b));
    return (
        <Stack className="cu-tight">
            <Section>
                <Pad small>
                    <Segmented<RepeatKind>
                        value={r.type}
                        onChange={(type) => set({ type, days: [] })}
                        options={[
                            { value: 'NONE', label: t('tasks.recurrence.none', 'Nunca') },
                            { value: 'INTERVAL', label: t('tasks.recurrence.interval', 'Intervalo') },
                            { value: 'MONTHLY', label: t('tasks.recurrence.monthly', 'Mensual') },
                        ]}
                    />
                </Pad>
                {r.type === 'INTERVAL' && (
                    <Row
                        icon={<Repeat size={17} />}
                        iconColor="#30d158"
                        label={t('tasks.recurrence.everyDays', 'Repetir cada X días')}
                        value={r.interval}
                        trailing={<Stepper value={r.interval} min={1} max={365} onChange={(interval) => set({ interval })} label="Interval" />}
                    />
                )}
                {r.type === 'MONTHLY' && (
                    <>
                        <Pad>
                            <div className="cu-section-label" style={{ padding: '0 0 8px' }}>{t('tasks.recurrence.days', 'Días')}</div>
                            <DateNumberGrid selected={r.days} onToggle={(d) => set({ days: toggled(r.days, d) })} />
                        </Pad>
                        <Row
                            label={t('habits.lastDayOfMonth', 'Último día del mes')}
                            trailing={<Toggle checked={r.monthlyType === 'LAST_DAY'} onChange={(v) => set({ monthlyType: v ? 'LAST_DAY' : 'SPECIFIC_DATES' })} label={t('habits.lastDayOfMonth', 'Último día del mes')} />}
                        />
                        <Pad>
                            <div className="cu-section-label" style={{ padding: '0 0 8px' }}>
                                {t('tasks.recurrence.months', 'Meses')} · {r.months.length === 12 ? t('common.all', 'Todos') : r.months.length}
                            </div>
                            <div className="cu-month-grid">
                                {ALL_MONTHS.map((index) => (
                                    <Chip key={index} soft on={r.months.includes(index)} onClick={() => set({ months: toggled(r.months, index) })}>
                                        {new Date(2024, index, 1).toLocaleDateString(undefined, { month: 'short' }).replace('.', '')}
                                    </Chip>
                                ))}
                            </div>
                        </Pad>
                    </>
                )}
            </Section>
            {r.type !== 'NONE' && (
                <Section>
                    <Row
                        icon={<BookOpen size={17} />}
                        iconColor="#30d158"
                        label={t('quests.showInJournaling', 'Mostrar en el Journaling')}
                        sub={t('quests.addToJournalCalendar', 'Agrega esta tarea al calendario de Journal')}
                        trailing={<Toggle checked={r.showInJournaling} onChange={(showInJournaling) => set({ showInJournaling })} label={t('quests.showInJournaling', 'Mostrar en el Journaling')} />}
                    />
                    {r.showInJournaling && (
                        <Pad>
                            <div className="cu-section-label" style={{ padding: '0 0 10px', display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Palette size={13} /> {t('quests.iconColor', 'Color del icono')}
                            </div>
                            <Swatches colors={JOURNAL_COLORS} value={r.journalIconColor} onChange={(journalIconColor) => set({ journalIconColor })} />
                        </Pad>
                    )}
                </Section>
            )}
        </Stack>
    );
};

/** Links the task to a project or a strategy, with its pomodoro goal. */
export const ProjectPicker: React.FC<{
    value: string;
    projects: Project[];
    smartProjects: SmartProject[];
    attributes: Attribute[];
    pomodoroTarget: number;
    onPick: (projectId: string, attribute?: string) => void;
    onPomodoros: (n: number) => void;
}> = ({ value, projects, smartProjects, attributes, pomodoroTarget, onPick, onPomodoros }) => {
    const { t } = useTranslation();
    return (
        <Stack className="cu-tight">
            <Section>
                <Row className="cu-option" label={t('modals.quest.noProject')} selected={!value} onClick={() => onPick('')} />
                {smartProjects.filter(Boolean).map(p => (
                    <Row
                        key={p.id}
                        className="cu-option"
                        icon={<Target size={16} />}
                        iconColor={p.traitColor || attributes.find(a => a?.id === p.traitId)?.color || '#5e5ce6'}
                        label={p.mainGoal}
                        sub={t('quests.strategy', 'Estrategia')}
                        selected={value === p.id}
                        onClick={() => onPick(p.id, p.traitId)}
                    />
                ))}
                {projects.filter(p => p && (!p.archived || p.id === value)).map(p => {
                    const attr = attributes.find(a => a?.id === p.attribute);
                    return (
                        <Row
                            key={p.id}
                            className="cu-option"
                            icon={<Target size={16} />}
                            iconColor={attr?.color || '#5e5ce6'}
                            label={p.title}
                            sub={attr ? traitLabelOf(attr, t) : t('quests.protocols', 'Protocolo')}
                            selected={value === p.id}
                            onClick={() => onPick(p.id, p.attribute)}
                        />
                    );
                })}
            </Section>
            {value && (
                <Section footer={t('cu.pomodorosHint', 'Guía de pomodoros para completar la tarea')}>
                    <Row
                        icon={<Hourglass size={17} />}
                        iconColor="#ff9f0a"
                        label={t('cu.pomodoros', 'Pomodoros objetivo')}
                        value={pomodoroTarget || t('cu.noLimit', 'Sin límite')}
                        trailing={<Stepper value={pomodoroTarget} min={0} max={10} onChange={onPomodoros} label="Pomodoros" />}
                    />
                </Section>
            )}
        </Stack>
    );
};
