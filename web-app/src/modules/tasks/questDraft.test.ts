import { describe, expect, it } from 'vitest';
import { draftToQuest, emptyRepeat, newDraft, repeatReady, splitPastedTasks } from './questDraft';

describe('questDraft', () => {
    it('starts without a trait, so the user has to choose one', () => {
        expect(newDraft().attribute).toBe('');
        expect(newDraft().key).not.toBe(newDraft().key);
    });

    it('turns a pasted list into one task per line', () => {
        expect(splitPastedTasks('- Comprar pan\r\n2) Llamar a mamá\n\n[ ] Pagar luz\n• Correr\n3 vasos de agua')).toEqual([
            'Comprar pan', 'Llamar a mamá', 'Pagar luz', 'Correr', '3 vasos de agua',
        ]);
    });

    it('a monthly repetition needs a day, or the last day of the month', () => {
        const monthly = { ...emptyRepeat(), type: 'MONTHLY' as const };
        expect(repeatReady(monthly)).toBe(false);
        expect(repeatReady({ ...monthly, days: [3] })).toBe(true);
        expect(repeatReady({ ...monthly, monthlyType: 'LAST_DAY' })).toBe(true);
        expect(repeatReady({ ...monthly, days: [3], months: [] })).toBe(false);
        expect(repeatReady(emptyRepeat())).toBe(true);
    });

    it('links a strategy as smartProjectId and a project as projectId', () => {
        const smartProjects = [{ id: 's1' }];
        const a = draftToQuest(newDraft({ title: ' A ', attribute: 'MENTAL', projectId: 's1' }), { smartProjects });
        expect([a.title, a.projectId, a.smartProjectId, a.isSmartQuest]).toEqual(['A', '', 's1', true]);
        const b = draftToQuest(newDraft({ title: 'B', attribute: 'MENTAL', projectId: 'p1' }), { smartProjects });
        expect([b.projectId, b.smartProjectId, b.isSmartQuest]).toEqual(['p1', undefined, false]);
    });

    it('drops the time when there is none and never asks the journal for a one-off task', () => {
        const q = draftToQuest(newDraft({ title: 'A', attribute: 'X', repeat: { ...emptyRepeat(), showInJournaling: true } }));
        expect(q.deadlineTime).toBeUndefined();
        expect(q.showInJournaling).toBe(false);
        expect(q.recurrence).toEqual({ type: 'NONE' });
    });
});
