import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Star, Circle, Square, Triangle, Target, Repeat, Hexagon, CalendarDays, Clock, FileText, X, Timer } from 'lucide-react';
import { Quest } from '../../../types';
import { Difficulty, calculateTaskRewards } from '../../../utils/rewardCalculator';
import { useTranslation } from 'react-i18next';
import { DurationPicker } from './DurationPicker';
import { toLocalISOString, parseLocalDate } from '../../../utils/dateUtils';
import { DateSelectionModal } from './DateSelectionModal';
import { TimePicker } from '../../../components/ui/TimePicker';
import {
    CupertinoSheet, Stack, Section, Hero, Segmented, TraitGrid,
    OptionList, RewardPreview, SheetSkeleton, Tiles, Tile, resolveTraitIcon, traitLabelOf,
} from '../../../components/cupertino';
import { QuestCreator, type QuestCreatorProps } from '../../tasks/components/QuestCreator';
import { ProjectPicker, RepeatEditor, repeatText, useIconRegistry } from '../../tasks/components/questFields';
import { ALL_MONTHS, emptyRepeat, repeatReady, type RepeatDraft } from '../../tasks/questDraft';

type Panel = null | 'duration' | 'trait' | 'project' | 'repeat';
type DateMode = 'today' | 'tomorrow' | 'custom';

const formatMinutes = (m: number) => (m >= 60 ? `${+(m / 60).toFixed(1)} h` : `${m} min`);

const repeatFrom = (q?: Partial<Quest> | null): RepeatDraft => ({
    ...emptyRepeat(),
    ...(q?.recurrence ? {
        type: q.recurrence.type || 'NONE',
        interval: q.recurrence.interval || 1,
        days: q.recurrence.days || [],
        months: q.recurrence.months || ALL_MONTHS,
        monthlyType: q.recurrence.monthlyType || 'SPECIFIC_DATES',
    } : {}),
    showInJournaling: q?.showInJournaling || false,
    journalIconColor: q?.journalIconColor || '#3b82f6',
});

type QuestModalProps = QuestCreatorProps & { initialValues?: Partial<Quest> | null };

/** New tasks go through the guided creator; an existing one opens with everything on one page. */
export const QuestModal = React.memo(({ initialValues, ...props }: QuestModalProps) => {
    // The task being edited is cleared as the sheet closes: remember which of the two is leaving.
    const editing = useRef(false);
    if (props.isOpen) editing.current = !!initialValues?.id;
    return editing.current
        ? <QuestEditor {...props} initialValues={initialValues} />
        : <QuestCreator {...props} />;
}, (prev, next) => !prev.isOpen && !next.isOpen);

const QuestEditor = ({
    isOpen,
    onClose,
    attributes = [],
    projects = [],
    smartProjects = [],
    onConfirm,
    lockedAttributeId,
    lockedDate,
    lockedSmartProjectId,
    isSmartTask,
    initialValues,
}: QuestModalProps) => {
    const { t } = useTranslation();

    // Render only the sheet shell on the first frame; the form mounts one frame later so the entry
    // animation stays smooth on low-end Android devices.
    const [isContentReady, setIsContentReady] = useState(false);
    useEffect(() => {
        if (!isOpen) { setIsContentReady(false); return; }
        const rafId = requestAnimationFrame(() => setIsContentReady(true));
        return () => cancelAnimationFrame(rafId);
    }, [isOpen]);

    // Form state
    const [title, setTitle] = useState('');
    const [desc, setDesc] = useState('');
    const [attrId, setAttrId] = useState('');
    const [subAttrId, setSubAttrId] = useState('');
    const [projectId, setProjectId] = useState('');
    const [difficulty, setDifficulty] = useState<Difficulty>('C');
    const [deadline, setDeadline] = useState(toLocalISOString(new Date()));
    const [deadlineTime, setDeadlineTime] = useState<string>('');
    const [repeat, setRepeat] = useState<RepeatDraft>(emptyRepeat);
    const [estimatedTime, setEstimatedTime] = useState(0);
    const [pomodoroTarget, setPomodoroTarget] = useState<number>(0);
    const [pomodoroCompleted, setPomodoroCompleted] = useState<number>(0);
    const [isDateModalOpen, setIsDateModalOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [panel, setPanel] = useState<Panel>(null);
    const icons = useIconRegistry(isOpen);

    // Load the task whenever the sheet opens
    useEffect(() => {
        if (!isOpen || !initialValues) return;
        setIsSubmitting(false);
        setPanel(null);
        setTitle(initialValues.title || '');
        setDesc(initialValues.description || '');
        setAttrId(lockedAttributeId || initialValues.attribute || '');
        setSubAttrId(initialValues.subAttribute || '');
        setProjectId(initialValues.projectId || initialValues.smartProjectId || '');
        setDifficulty((initialValues.difficulty as Difficulty) || 'C');
        setDeadline(lockedDate || initialValues.deadline || toLocalISOString(new Date()));
        setDeadlineTime(initialValues.deadlineTime || '');
        setEstimatedTime(initialValues.estimatedTime || 0);
        setPomodoroTarget(initialValues.pomodoroTarget || 0);
        setPomodoroCompleted(initialValues.pomodoroCompleted || 0);
        setRepeat(repeatFrom(initialValues));
    }, [isOpen, lockedAttributeId, lockedDate, initialValues]);

    const selectedAttr = attributes?.find((a) => a.id === attrId);
    const activeColor = selectedAttr ? selectedAttr.color : '#0a84ff';
    const SelectedIcon = useMemo(
        () => resolveTraitIcon(selectedAttr, icons, Star),
        [selectedAttr, icons]
    );
    const activeLabel = selectedAttr ? traitLabelOf(selectedAttr, t) : t('cu.need.pick', 'Falta elegir');

    const selectedProject = projects.find(p => p.id === projectId);
    const selectedSmartProject = smartProjects.find(p => p.id === (lockedSmartProjectId || initialValues?.smartProjectId));
    const linkedProjectTitle = projectId
        ? (selectedProject?.title || smartProjects.find(p => p.id === projectId)?.mainGoal || '')
        : '';

    const prediction = useMemo(() => {
        const multipliers: Record<Difficulty, number> = { 'C': 1, 'B': 2, 'A': 3, 'S': 4 };
        return calculateTaskRewards(estimatedTime, multipliers[difficulty], 0, 'TASK');
    }, [estimatedTime, difficulty]);

    const difficulties = useMemo(() => [
        { value: 'C' as Difficulty, label: t('modals.quest.difficulties.Basic'), icon: <Circle size={11} style={{ color: '#64d2ff' }} /> },
        { value: 'B' as Difficulty, label: t('modals.quest.difficulties.Medium'), icon: <Square size={11} style={{ color: '#30d158' }} /> },
        { value: 'A' as Difficulty, label: t('modals.quest.difficulties.Hard'), icon: <Triangle size={11} style={{ color: '#ff9f0a' }} /> },
        { value: 'S' as Difficulty, label: t('modals.quest.difficulties.Epic'), icon: <Star size={11} style={{ color: '#bf5af2' }} /> },
    ], [t]);

    const repeatOk = repeatReady(repeat);
    const canSubmit = !!title.trim() && !!attrId && repeatOk && !isSubmitting;

    const handleConfirm = async () => {
        if (!canSubmit) return;
        setIsSubmitting(true);

        const finalSmartProjectId = lockedSmartProjectId ||
            smartProjects.find(p => p.id === projectId)?.id ||
            initialValues?.smartProjectId;
        const finalProjectId = smartProjects.find(p => p.id === projectId) ? '' : projectId;

        try {
            await onConfirm({
                id: initialValues?.id,
                title,
                description: desc,
                attribute: attrId,
                subAttribute: (subAttrId || null) as any,
                projectId: finalProjectId,
                smartProjectId: finalSmartProjectId,
                difficulty,
                deadline,
                deadlineTime: deadlineTime || undefined,
                estimatedTime,
                pomodoroTarget,
                pomodoroCompleted,
                subtasks: [],
                xpReward: prediction.xp,
                gold: prediction.coins,
                isSmartQuest: isSmartTask || !!finalSmartProjectId,
                showInJournaling: repeat.showInJournaling,
                journalIconColor: repeat.journalIconColor,
                recurrence: repeat.type !== 'NONE' ? {
                    type: repeat.type,
                    interval: repeat.interval,
                    days: repeat.days,
                    monthlyType: repeat.monthlyType,
                    months: repeat.months
                } : { type: 'NONE' }
            });
        } catch (error) {
            console.error('Failed to save quest', error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const sheetSubtitle = lockedSmartProjectId
        ? `${t('cu.mission', 'Misión')}: ${selectedSmartProject?.mainGoal || t('cu.active', 'Activa')}`
        : lockedDate
            ? t('cu.linkedTo', { defaultValue: 'Para el {{date}}', date: lockedDate })
            : (isSmartTask ? t('modals.quest.linkedStrategy') : undefined);

    // Quick date: Today / Tomorrow / custom
    const todayISO = toLocalISOString(new Date());
    const tomorrowISO = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + 1); return toLocalISOString(d); }, [todayISO]);
    const dateMode: DateMode = deadline === todayISO ? 'today' : deadline === tomorrowISO ? 'tomorrow' : 'custom';
    const dateObj = parseLocalDate(deadline);
    const customLabel = dateMode === 'custom'
        ? dateObj.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: dateObj.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined })
        : t('cu.pickDate', 'Elegir fecha');

    // ── Detail panels (open inside the sheet — no scrolling the main page) ──
    const panelTitle: Record<Exclude<Panel, null>, string> = {
        duration: t('cu.duration', 'Duración'),
        trait: t('cu.trait', 'Rasgo'),
        project: t('cu.project', 'Proyecto'),
        repeat: t('cu.repeat', 'Repetición'),
    };

    const panelBody = panel === 'duration' ? (
        <DurationPicker value={estimatedTime} onChange={setEstimatedTime} />
    ) : panel === 'trait' ? (
        <Stack className="cu-tight">
            <div className="cu-group">
                <TraitGrid
                    attributes={attributes}
                    value={attrId}
                    registry={icons}
                    fallbackIcon={Hexagon}
                    t={t}
                    onPick={(id) => {
                        if (id !== attrId) { setAttrId(id); setSubAttrId(''); }
                        const picked = attributes.find(a => a.id === id);
                        if (!picked?.subTraits?.length) setPanel(null);
                    }}
                />
            </div>
            {selectedAttr?.subTraits && selectedAttr.subTraits.length > 0 && (
                <Section label={t('habits.subTrait', 'Sub-rasgo')}>
                    <OptionList<string>
                        value={subAttrId}
                        onPick={(id) => { setSubAttrId(id); setPanel(null); }}
                        options={[
                            { id: '', title: t('common.none', 'Ninguno') },
                            ...selectedAttr.subTraits.map(st => ({ id: st.id, title: st.name, sub: `Lvl ${st.level}` })),
                        ]}
                    />
                </Section>
            )}
        </Stack>
    ) : panel === 'project' ? (
        <ProjectPicker
            value={projectId}
            projects={projects}
            smartProjects={smartProjects}
            attributes={attributes}
            pomodoroTarget={pomodoroTarget}
            onPick={(id, attribute) => {
                setProjectId(id);
                if (attribute && !lockedAttributeId) { setAttrId(attribute); setSubAttrId(''); }
                setPanel(null);
            }}
            onPomodoros={setPomodoroTarget}
        />
    ) : panel === 'repeat' ? (
        <RepeatEditor value={repeat} onChange={setRepeat} />
    ) : null;

    const dateRow = lockedDate ? (
        <div className="cu-desc" style={{ justifyContent: 'space-between' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><CalendarDays size={17} />{t('modals.quest.dueDate')}</span>
            <b style={{ fontWeight: 600 }}>{dateObj.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</b>
        </div>
    ) : (
        <Segmented<DateMode>
            tall
            value={dateMode}
            onChange={(m) => {
                if (m === 'today') setDeadline(todayISO);
                else if (m === 'tomorrow') setDeadline(tomorrowISO);
                else setIsDateModalOpen(true);
            }}
            options={[
                { value: 'today', label: t('dashboard.today', 'Hoy') },
                { value: 'tomorrow', label: t('cu.tomorrow', 'Mañana') },
                { value: 'custom', label: customLabel, icon: <CalendarDays size={13} /> },
            ]}
        />
    );
    const timeTile = (
        <Tile icon={<Clock size={14} />} color="#ff9f0a" label={t('modals.quest.dueTime', 'Hora')}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <TimePicker value={deadlineTime} onChange={setDeadlineTime} className="cu-time" label={t('modals.quest.dueTime', 'Hora')} />
                {deadlineTime && (
                    <button type="button" className="cu-mini" style={{ width: 22, height: 22 }} onClick={() => setDeadlineTime('')} aria-label={t('common.clear', 'Quitar')}>
                        <X size={12} strokeWidth={2.6} />
                    </button>
                )}
            </span>
        </Tile>
    );
    const repeatTile = (
        <Tile span={2} missing={!repeatOk} icon={<Repeat size={14} />} color="#30d158" label={t('cu.repeat', 'Repetición')} value={repeatText(repeat, t)} onClick={() => setPanel('repeat')} />
    );
    const traitTile = (
        <Tile
            missing={!attrId}
            icon={<SelectedIcon size={14} />}
            color={activeColor}
            label={t('cu.trait', 'Rasgo')}
            value={activeLabel}
            onClick={() => !lockedAttributeId && setPanel('trait')}
            disabled={!!lockedAttributeId}
        />
    );
    const projectTile = (
        <Tile
            icon={<Target size={14} />}
            color="#0a84ff"
            label={t('cu.project', 'Proyecto')}
            value={linkedProjectTitle || t('modals.quest.noProject')}
            onClick={() => setPanel('project')}
        />
    );
    const subpanel = panel ? { title: panelTitle[panel], onBack: () => setPanel(null), children: panelBody } : null;
    const dateOverlay = (
        <DateSelectionModal
            isOpen={isDateModalOpen}
            onClose={() => setIsDateModalOpen(false)}
            onSelect={(date) => setDeadline(toLocalISOString(date))}
            mode="DAY"
            currentDate={parseLocalDate(deadline)}
        />
    );
    const rewardPreview = (
        <RewardPreview
            xp={prediction.xp}
            traitXp={prediction.traitXp}
            coins={prediction.coins}
            traitColor={activeColor}
            TraitIcon={SelectedIcon}
            traitLabel={activeLabel}
            bonus={prediction.bonusApplied}
            xpLabel={t('common.xp', 'XP')}
            goldLabel={t('common.gold', 'Oro')}
        />
    );

    // ── Editing: every control on one page ───────────────────────────────────
    return (
        <CupertinoSheet
            isOpen={isOpen}
            onClose={onClose}
            accent={activeColor}
            title={t('modals.quest.titleEdit')}
            subtitle={sheetSubtitle}
            primaryLabel={t('cu.save', 'Guardar')}
            onPrimary={handleConfirm}
            primaryDisabled={!canSubmit}
            primaryLoading={isSubmitting}
            maxWidth={460}
            doneLabel={t('cu.done', 'Listo')}
            subpanel={subpanel}
            footer={isContentReady ? rewardPreview : undefined}
            overlays={dateOverlay}
        >
            {!isContentReady ? <SheetSkeleton /> : (
                <Stack className="cu-tight">
                    <Hero
                        tile={<SelectedIcon size={28} />}
                        tileColor={activeColor}
                        value={title}
                        onChange={setTitle}
                        placeholder={t('modals.quest.namePlaceholder')}
                    />
                    <div className="cu-desc">
                        <FileText size={17} />
                        <input
                            className="cu-input"
                            value={desc}
                            onChange={(e) => setDesc(e.target.value)}
                            placeholder={t('modals.quest.briefingPlaceholder')}
                            aria-label={t('modals.quest.briefingPlaceholder')}
                        />
                    </div>
                    {dateRow}
                    <Segmented<Difficulty> tall value={difficulty} onChange={setDifficulty} options={difficulties} />
                    <Tiles cols={3}>
                        {timeTile}
                        <Tile
                            icon={<Timer size={14} />}
                            color="#5e5ce6"
                            label={t('cu.duration', 'Duración')}
                            value={estimatedTime > 0 ? formatMinutes(estimatedTime) : t('cu.undefined', 'Sin definir')}
                            onClick={() => setPanel('duration')}
                        />
                        {traitTile}
                        {projectTile}
                        {repeatTile}
                    </Tiles>
                </Stack>
            )}
        </CupertinoSheet>
    );
};
