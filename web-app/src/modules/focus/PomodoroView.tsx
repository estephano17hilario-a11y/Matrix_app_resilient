import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { PresenceContext, usePresence } from 'framer-motion';
import { Project, Attribute, Quest } from '../../types';
import { ActiveSessionView } from './components/ActiveSessionView';
import { RoutineEditor } from './components/RoutineEditor';
import { CupertinoSheet, OptionList, Section } from '../../components/cupertino';
import { ChevronDown, Repeat, Target, Zap } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import './components/focus.css';

interface PomodoroViewProps {
 projects: Project[];
 attributes: Attribute[];
 quests: Quest[];
 onExit: () => void;
 onCompleteSession: (projectId: string | null, duration: number, type: 'POMO' | 'STOPWATCH', subTraitId?: string, isCompletedNaturally?: boolean) => void;
 onUpdateProject: (p: Project) => void;
 onDeleteSession?: (projectId: string, sessionId: string) => void;
 onAddManualSession?: (projectId: string, durationMinutes: number, type: 'POMO' | 'STOPWATCH', sessionId?: string, sessionDate?: string, subTraitId?: string) => void;
 onEditSession?: (projectId: string, sessionId: string, newDurationMinutes: number, newDateStr: string, newSubTraitId?: string) => void;
 initialProjectId?: string | null;
}

const QUICK_FOCUS_PROJECT_ID = 'quick-focus-v1';

export const PomodoroView: React.FC<PomodoroViewProps> = ({
 projects,
 attributes,
 quests,
 onExit,
 onCompleteSession,
 onUpdateProject,
 onDeleteSession,
 onAddManualSession,
 onEditSession,
 initialProjectId
}) => {
 const { t } = useTranslation();
 const [selectedProjectId, setSelectedProjectId] = useState<string | null>(() => initialProjectId || null);
 const [isRoutineModalOpen, setIsRoutineModalOpen] = useState(false);
  const [isTaskSelectorOpen, setIsTaskSelectorOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(() => localStorage.getItem('matrix_active_focus_task_id'));

  const handleSelectTask = (taskId: string | null) => {
    if (taskId) {
      localStorage.setItem('matrix_active_focus_task_id', taskId);
      setActiveTaskId(taskId);
    } else {
      localStorage.removeItem('matrix_active_focus_task_id');
      setActiveTaskId(null);
    }
  };

 // EFFECT: Sync with prop if it changes later (optional but safe)
 React.useEffect(() => {
 if (initialProjectId && initialProjectId !== selectedProjectId) {
 setSelectedProjectId(initialProjectId);
 }
 }, [initialProjectId]);

 // EFFECT: Lock body scroll when PomodoroView is mounted
 React.useEffect(() => {
 // FORCE SCROLL TO TOP - Fix for mobile browsers retaining scroll position
 window.scrollTo(0, 0);
 
 const originalStyle = window.getComputedStyle(document.body).overflow;
 const originalTouchAction = window.getComputedStyle(document.body).touchAction;
 
 document.body.style.overflow = 'hidden';
 document.body.style.touchAction = 'none';
 document.documentElement.style.overflow = 'hidden';
 document.documentElement.style.touchAction = 'none';

 return () => {
 document.body.style.overflow = originalStyle;
 document.body.style.touchAction = originalTouchAction;
 document.documentElement.style.overflow = originalStyle;
 document.documentElement.style.touchAction = originalTouchAction;
 };
 }, []);

 const [isProjectSelectorOpen, setIsProjectSelectorOpen] = useState(false);

 const selectedProject = useMemo(() => {
 if (!selectedProjectId) return null;
 return projects.find(p => p.id === selectedProjectId) || null;
 }, [selectedProjectId, projects]);

 // Create a virtual "Quick Focus" project if no project is selected
 const activeProject: Project = useMemo(() => {
 const quickFocusProject: Project = {
 id: QUICK_FOCUS_PROJECT_ID,
 title: 'Quick Focus',
 description: 'Sesión de enfoque rápido',
 attribute: 'intelligence',
 pomoDuration: 25,
 breakDuration: 5,
 impact: 1,
 totalTime: 0,
 goalTarget: 100,
 goalFrequency: 'WEEKLY',
 createdAt: Date.now(),
 sessions: []
 };

 if (!projects.length) {
 return quickFocusProject;
 }

 if (selectedProject) {
 return selectedProject;
 }

 return quickFocusProject;
 }, [selectedProject, projects.length]);

 const activeAttribute = attributes.find(a => a.id === activeProject.attribute);

  const handleSessionComplete = (duration: number, type: 'POMO' | 'STOPWATCH', subTraitId?: string, isCompletedNaturally?: boolean) => {
  const targetId = selectedProject ? selectedProject.id : null;
  onCompleteSession(targetId, duration, type, subTraitId, isCompletedNaturally);
  };

 // On the way out the session fades over the app, which is already back underneath.
 const [isPresent, remove] = usePresence();
 const removeNow = useRef(remove);
 removeNow.current = remove;
 useEffect(() => {
  if (isPresent) return;
  const id = window.setTimeout(() => removeNow.current?.(), 260);
  return () => window.clearTimeout(id);
 }, [isPresent]);

 const accent = activeProject.color || activeAttribute?.color || '#3b82f6';
 const isQuick = activeProject.id === QUICK_FOCUS_PROJECT_ID;
 const nameOf = (p: Project) => (p.id === QUICK_FOCUS_PROJECT_ID ? t('focus.quickFocus', 'Quick Focus') : p.title);
 const activeTask = activeTaskId ? quests.find(q => q.id === activeTaskId) : null;
 const projectTasks = isQuick ? [] : quests.filter(q => q.projectId === activeProject.id && !q.completed && q.pomodoroTarget);

 // The project is fixed when the session was opened from one.
 const customHeader = (
  <>
   {initialProjectId ? (
    <span className="fx-name"><i /><span>{nameOf(activeProject)}</span></span>
   ) : (
    <button type="button" className="fx-name" onClick={() => setIsProjectSelectorOpen(true)}><i /><span>{nameOf(activeProject)}</span><ChevronDown size={17} style={{ flex: 'none', opacity: 0.6 }} /></button>
   )}
   {!isQuick && (
    <div className="fx-chips">
     <button type="button" className="fx-chip" onClick={() => setIsRoutineModalOpen(true)}><Repeat size={15} /><span>{t('focus.s.routine', 'Rutina')}</span></button>
     {projectTasks.length > 0 && (
      <button type="button" className="fx-chip" data-on={activeTask ? '' : undefined} onClick={() => setIsTaskSelectorOpen(true)}>
       <Target size={15} /><span>{activeTask ? `${activeTask.pomodoroCompleted || 0}/${activeTask.pomodoroTarget} · ${activeTask.title}` : t('focus.s.pickTask', 'Elegir tarea')}</span>
      </button>
     )}
    </div>
   )}
  </>
 );

 if (typeof document === 'undefined') return null;

 // Only the timer above decides when the session is gone: its sheets must not hold it back.
 return createPortal(
 <PresenceContext.Provider value={null}>
 <div className="fx-root" data-closing={isPresent ? undefined : ''} style={{ ['--fx' as any]: accent }}>
  <ActiveSessionView
  project={activeProject}
  attribute={activeAttribute}
  quests={quests}
  onExit={onExit}
  onCompleteSession={handleSessionComplete}
  onUpdateProject={onUpdateProject}
  onDeleteSession={onDeleteSession}
  onAddManualSession={onAddManualSession}
  onEditSession={onEditSession}
  customHeaderTitle={customHeader}
  onEditRoutine={() => setIsRoutineModalOpen(true)}
  activeTaskId={activeTaskId}
  />

  <CupertinoSheet isOpen={isProjectSelectorOpen} onClose={() => setIsProjectSelectorOpen(false)} accent={accent} title={t('cu.project', 'Proyecto')}>
   <Section>
    <OptionList<string>
     value={selectedProject?.id || ''}
     onPick={(id) => { setSelectedProjectId(id || null); setIsProjectSelectorOpen(false); }}
     options={[
      { id: '', title: t('focus.quickFocus', 'Quick Focus'), color: '#0a84ff', icon: <Zap size={16} /> },
      ...projects.filter(p => !p.archived).map(p => ({ id: p.id, title: p.title, color: p.color || attributes.find(a => a.id === p.attribute)?.color || '#5e5ce6', icon: <Target size={16} /> })),
     ]}
    />
   </Section>
  </CupertinoSheet>

  <CupertinoSheet isOpen={isTaskSelectorOpen} onClose={() => setIsTaskSelectorOpen(false)} accent={accent} title={t('focus.s.pickTask', 'Elegir tarea')} subtitle={t('focus.s.pickTaskSub', 'Cada bloque completado suma en ella')}>
   <Section>
    <OptionList<string>
     value={activeTask?.id || ''}
     onPick={(id) => { handleSelectTask(id || null); setIsTaskSelectorOpen(false); }}
     options={[
      { id: '', title: t('focus.s.noTask', 'Sin tarea') },
      ...projectTasks.map(q => ({ id: q.id, title: q.title, sub: `${q.pomodoroCompleted || 0}/${q.pomodoroTarget} pomodoros` })),
     ]}
    />
   </Section>
  </CupertinoSheet>

  <RoutineEditor isOpen={isRoutineModalOpen} project={activeProject} attributes={attributes} onClose={() => setIsRoutineModalOpen(false)} onUpdateProject={onUpdateProject} />
 </div>
 </PresenceContext.Provider>,
 document.body
 );
};
