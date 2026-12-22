import type { Quest } from '../../types';
import type { SmartProject } from '../../types/SmartGoal';
import { calculateTaskRewards, type Difficulty } from '../../utils/rewardCalculator';
import { toLocalISOString } from '../../utils/dateUtils';

/** What the creator fills in for one task. `attribute` starts empty: the trait is always the user's choice. */
export interface QuestDraft {
    key: string;
    title: string;
    description: string;
    attribute: string;
    subAttribute: string;
    /** A project or a strategy (smart project) id. */
    projectId: string;
    difficulty: Difficulty;
    /** "YYYY-MM-DD" */
    deadline: string;
    /** "HH:mm" or '' (the whole day) */
    deadlineTime: string;
    estimatedTime: number;
    pomodoroTarget: number;
    repeat: RepeatDraft;
}

export type RepeatKind = 'NONE' | 'INTERVAL' | 'WEEKLY' | 'MONTHLY';
export interface RepeatDraft {
    type: RepeatKind;
    interval: number;
    days: number[];
    months: number[];
    monthlyType: 'SPECIFIC_DATES' | 'LAST_DAY';
    showInJournaling: boolean;
    journalIconColor: string;
}

export const ALL_MONTHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export const emptyRepeat = (): RepeatDraft => ({
    type: 'NONE', interval: 1, days: [], months: ALL_MONTHS, monthlyType: 'SPECIFIC_DATES', showInJournaling: false, journalIconColor: '#3b82f6',
});

let seq = 0;
export const newDraft = (base: Partial<QuestDraft> = {}): QuestDraft => ({
    key: `d${Date.now().toString(36)}-${seq++}`,
    title: '', description: '', attribute: '', subAttribute: '', projectId: '', difficulty: 'C',
    deadline: toLocalISOString(new Date()), deadlineTime: '', estimatedTime: 0, pomodoroTarget: 0,
    repeat: emptyRepeat(),
    ...base,
});

/** A monthly repetition that names no day (or no month) would never come up. */
export const repeatReady = (r: RepeatDraft): boolean =>
    r.type !== 'MONTHLY' || (r.months.length > 0 && (r.monthlyType === 'LAST_DAY' || r.days.length > 0));

export const LEVEL: Record<Difficulty, number> = { C: 1, B: 2, A: 3, S: 4 };
export const rewardOf = (d: Pick<QuestDraft, 'estimatedTime' | 'difficulty'>) =>
    calculateTaskRewards(d.estimatedTime, LEVEL[d.difficulty], 0, 'TASK');

export const draftToQuest = (
    d: QuestDraft,
    ctx: { smartProjects?: Pick<SmartProject, 'id'>[]; lockedSmartProjectId?: string; isSmartTask?: boolean } = {},
): Partial<Quest> => {
    const smartId = ctx.lockedSmartProjectId || (ctx.smartProjects || []).find(p => p?.id === d.projectId)?.id;
    const isStrategy = (ctx.smartProjects || []).some(p => p?.id === d.projectId);
    const reward = rewardOf(d);
    const { showInJournaling, journalIconColor, ...repeat } = d.repeat;
    return {
        title: d.title.trim(),
        description: d.description.trim(),
        attribute: d.attribute,
        subAttribute: (d.subAttribute || null) as unknown as string | undefined,
        projectId: isStrategy ? '' : d.projectId,
        smartProjectId: smartId,
        difficulty: d.difficulty,
        deadline: d.deadline,
        deadlineTime: d.deadlineTime || undefined,
        estimatedTime: d.estimatedTime,
        pomodoroTarget: d.pomodoroTarget,
        pomodoroCompleted: 0,
        subtasks: [],
        xpReward: reward.xp,
        gold: reward.coins,
        isSmartQuest: !!ctx.isSmartTask || !!smartId,
        showInJournaling: repeat.type !== 'NONE' && showInJournaling,
        journalIconColor,
        recurrence: repeat.type !== 'NONE' ? repeat : { type: 'NONE' },
    };
};

/** One task per line; bullets, dashes, numbers and checkboxes from a pasted list are dropped. */
export const splitPastedTasks = (text: string): string[] =>
    text.split(/\r?\n/)
        .map(l => l.replace(/^\s*(?:[-*•–—]|\d{1,3}[.)])\s+/, '').replace(/^\s*\[[ xX]?\]\s*/, '').trim())
        .filter(Boolean);

// ── An unfinished batch survives closing the creator (or the app) ──
const BATCH_KEY = 'lux_task_batch_v1';
export interface SavedBatch { items: QuestDraft[]; at: number }

export const loadBatch = (): SavedBatch | null => {
    try {
        const raw = JSON.parse(localStorage.getItem(BATCH_KEY) || 'null');
        if (!raw || !Array.isArray(raw.items)) return null;
        const today = toLocalISOString(new Date());
        const items: QuestDraft[] = raw.items
            .filter((d: Partial<QuestDraft>) => d && typeof d.title === 'string' && d.title.trim())
            .map((d: Partial<QuestDraft>) => {
                const full = { ...newDraft(), ...d, repeat: { ...emptyRepeat(), ...(d.repeat || {}) } } as QuestDraft;
                return full.deadline < today ? { ...full, deadline: today } : full;
            });
        return items.length ? { items, at: Math.min(Math.max(0, Number(raw.at) || 0), items.length - 1) } : null;
    } catch {
        return null;
    }
};

export const saveBatch = (batch: SavedBatch | null) => {
    try {
        if (batch?.items.length) localStorage.setItem(BATCH_KEY, JSON.stringify(batch));
        else localStorage.removeItem(BATCH_KEY);
    } catch { /* storage full or blocked: the batch just lives in memory */ }
};
