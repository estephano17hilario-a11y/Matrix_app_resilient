import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { Pause, Play, Square, RotateCcw, Volume2, VolumeX, ChevronDown, ChevronUp, History, Coins, Zap, CloudRain, Trees, Waves, Undo2, Hourglass, Sparkles, Star, Brain, Coffee, Pencil } from 'lucide-react';
import { ParticleOverlay, ParticleConfig, DEFAULT_PARTICLE_CONFIG } from './ParticleOverlay';
import { FocusCustomizationModal } from './FocusCustomizationModal';
import { Project, Attribute, Quest } from '../../../types';
import { useFocusSession } from '../hooks/useFocusSession';
import { SessionHistoryModal } from './SessionHistoryModal';
import { ConfirmationModal } from '../../../components/ui/ConfirmationModal';
import { Chip, CupertinoSheet, OptionList, Row, Section, Stack, InputRow } from '../../../components/cupertino';
import { runModalBack } from '../../../hooks/useModalBack';
import { ClockDigits, FocusDial, formatClock, type DialState } from './FocusDial';
import { BREAK_COLOR, type RoutineStep } from './RoutineEditor';
import './focus.css';
import { useTranslation } from 'react-i18next';
import { triggerFlyingIcon } from '../../dashboard/components/FlyingIcon';
import { useLux } from '../../../context/LuxContext';
// import { LocalNotifications } from '@capacitor/local-notifications';

interface ActiveSessionViewProps {
 project: Project;
 attribute?: Attribute;
 quests: Quest[];
 onExit: () => void;
 onCompleteSession: (duration: number, type: 'POMO' | 'STOPWATCH', subTraitId?: string, isCompletedNaturally?: boolean) => void;
 onUpdateProject: (p: Project) => void;
 onDeleteSession?: (projectId: string, sessionId: string) => void;
 onAddManualSession?: (projectId: string, durationMinutes: number, type: 'POMO' | 'STOPWATCH', sessionId?: string, sessionDate?: string, subTraitId?: string) => void;
 onEditSession?: (projectId: string, sessionId: string, newDurationMinutes: number, newDateStr: string, newSubTraitId?: string) => void;
 autoStart?: boolean;
 onAutoStartConsumed?: () => void;
 customHeaderTitle?: React.ReactNode;
 onEditRoutine?: () => void;
 activeTaskId?: string | null;
}

import { useAudioAlarm } from '../hooks/useAudioAlarm';

import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import toast from 'react-hot-toast';

export const ActiveSessionView: React.FC<ActiveSessionViewProps> = ({
 project,
 attribute,
 quests,
 onExit,
 onCompleteSession,
 onUpdateProject,
 onDeleteSession,
 onAddManualSession,
 onEditSession,
 autoStart,
 onAutoStartConsumed,
 customHeaderTitle,
 onEditRoutine,
 activeTaskId: propActiveTaskId
}) => {
 const { t, i18n } = useTranslation();
 const [showHistory, setShowHistory] = useState(false);
 const [isRouteOpen, setIsRouteOpen] = useState(false);
 const [celebrate, setCelebrate] = useState(0);
 const [pickedSubTrait, setPickedSubTrait] = useState('');
 const [isEditingTime, setIsEditingTime] = useState(false);
 const [editTimeValue, setEditTimeValue] = useState('25');
 const [showFocusProtectionModal, setShowFocusProtectionModal] = useState(false);
 const [pendingSessionData, setPendingSessionData] = useState<{ duration: number; mode: 'POMO' | 'STOPWATCH'; isCompletedNaturally?: boolean } | null>(null);

  const [showAmbientPanel, setShowAmbientPanel] = useState(false);
  const [currentAmbientTrack, setCurrentAmbientTrack] = useState<string>('none');
  const [ambientVolume, setAmbientVolume] = useState<number>(0.5);

  const activeTaskId = propActiveTaskId ?? localStorage.getItem('matrix_active_focus_task_id');
  const activeTask = useMemo(() => activeTaskId ? quests.find((q: Quest) => q.id === activeTaskId) : null, [activeTaskId, quests]);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const ambientGainNodeRef = useRef<GainNode | null>(null);
  const activeSoundNodesRef = useRef<any[]>([]);
  const cricketsIntervalRef = useRef<any>(null);
 
 const hasAutoStarted = useRef(false);
 const sessionRecordedRef = useRef(false);
 const inputRef = useRef<HTMLInputElement>(null);

 const { playAlarm } = useAudioAlarm();

 const subTraits = attribute?.subTraits ?? [];
 const hasSubTraits = subTraits.length > 0;

  // ─── AMBIENT AUDIO SYNTHESIZER AND TASK STORAGE CLEANUP ───
  const handleVolumeChange = (val: number) => {
    setAmbientVolume(val);
    if (ambientGainNodeRef.current && audioCtxRef.current) {
      ambientGainNodeRef.current.gain.setValueAtTime(val, audioCtxRef.current.currentTime);
    }
  };

  const stopActiveAmbientSounds = useCallback(() => {
    if (cricketsIntervalRef.current) {
      clearInterval(cricketsIntervalRef.current);
      cricketsIntervalRef.current = null;
    }
    activeSoundNodesRef.current.forEach((node: any) => {
      try {
        if (node.stop) {
          node.stop();
        }
        node.disconnect();
      } catch (e) {}
    });
    activeSoundNodesRef.current = [];
  }, []);

  const handleSelectAmbientTrack = useCallback((trackId: string) => {
    setCurrentAmbientTrack(trackId);
    stopActiveAmbientSounds();
    
    if (trackId === 'none') return;
    
    try {
      if (!audioCtxRef.current) {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        audioCtxRef.current = new AudioContextClass();
      }
      
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      
      if (!ambientGainNodeRef.current) {
        ambientGainNodeRef.current = ctx.createGain();
        ambientGainNodeRef.current.connect(ctx.destination);
      }
      ambientGainNodeRef.current.gain.setValueAtTime(ambientVolume, ctx.currentTime);
      
      const outputNode = ambientGainNodeRef.current;

      if (trackId === 'rain') {
        const bufferSize = 2 * ctx.sampleRate;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
          b6 = white * 0.115926;
          output[i] = pink * 0.12; 
        }
        
        const noiseSource = ctx.createBufferSource();
        noiseSource.buffer = noiseBuffer;
        noiseSource.loop = true;
        
        const lpFilter = ctx.createBiquadFilter();
        lpFilter.type = 'lowpass';
        lpFilter.frequency.setValueAtTime(900, ctx.currentTime);
        
        noiseSource.connect(lpFilter);
        lpFilter.connect(outputNode);
        noiseSource.start(0);
        
        activeSoundNodesRef.current = [noiseSource, lpFilter];
      } 
      else if (trackId === 'crickets') {
        const bufferSize = 2 * ctx.sampleRate;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          output[i] = (Math.random() * 2 - 1) * 0.01;
        }
        const noiseNode = ctx.createBufferSource();
        noiseNode.buffer = noiseBuffer;
        noiseNode.loop = true;
        noiseNode.connect(outputNode);
        noiseNode.start(0);
        
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(3700, ctx.currentTime);
        
        const chirpGain = ctx.createGain();
        chirpGain.gain.setValueAtTime(0, ctx.currentTime);
        
        const pulseCount = 3;
        const pulseDuration = 0.025;
        const pulseSpacing = 0.045;
        
        const schedule = () => {
          let start = ctx.currentTime;
          for (let t = 0; t < 10; t += 1.5) {
            const chirpStart = start + t;
            for (let p = 0; p < pulseCount; p++) {
              const pStart = chirpStart + (p * pulseSpacing);
              chirpGain.gain.setValueAtTime(0, pStart);
              chirpGain.gain.linearRampToValueAtTime(0.15, pStart + 0.003);
              chirpGain.gain.exponentialRampToValueAtTime(0.0001, pStart + pulseDuration);
            }
          }
        };
        
        schedule();
        cricketsIntervalRef.current = setInterval(schedule, 8500);
        
        const bandpass = ctx.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.frequency.setValueAtTime(3700, ctx.currentTime);
        bandpass.Q.setValueAtTime(4, ctx.currentTime);
        
        osc.connect(chirpGain);
        chirpGain.connect(bandpass);
        bandpass.connect(outputNode);
        osc.start(0);
        
        activeSoundNodesRef.current = [noiseNode, osc, chirpGain, bandpass];
      } 
      else if (trackId === 'drone') {
        const freqs = [65.4, 98.0, 130.8, 196.0];
        const nodesList: any[] = [];
        
        freqs.forEach((freq, index) => {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq + (Math.random() * 0.3 - 0.15), ctx.currentTime);
          
          const gainNode = ctx.createGain();
          gainNode.gain.setValueAtTime(0.05, ctx.currentTime);
          
          const lfo = ctx.createOscillator();
          lfo.type = 'sine';
          lfo.frequency.setValueAtTime(0.035 + (index * 0.008), ctx.currentTime);
          
          const lfoGain = ctx.createGain();
          lfoGain.gain.setValueAtTime(0.03, ctx.currentTime);
          
          lfo.connect(lfoGain);
          lfoGain.connect(gainNode.gain);
          
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(220, ctx.currentTime);
          
          osc.connect(lp);
          lp.connect(gainNode);
          gainNode.connect(outputNode);
          
          osc.start(0);
          lfo.start(0);
          
          nodesList.push(osc, lfo, lfoGain, gainNode, lp);
        });
        
        activeSoundNodesRef.current = nodesList;
      }
    } catch (e) {
      console.error("Failed to generate synthesized sound", e);
    }
  }, [ambientVolume, stopActiveAmbientSounds]);

  // Clean up audio and active task on unmount
  useEffect(() => {
    return () => {
      stopActiveAmbientSounds();
      if (audioCtxRef.current) {
        try {
          audioCtxRef.current.close();
        } catch (e) {}
      }
      localStorage.removeItem('matrix_active_focus_task_id');
    };
  }, [stopActiveAmbientSounds]);

  const handleExitAttempt = () => {
  if (isActive) {
  setShowFocusProtectionModal(true);
  } else {
  onExit();
  }
  };

  const runFocusFlyingIcons = useCallback(() => {
    const startRect = {
      left: window.innerWidth / 2 - 24,
      top: window.innerHeight / 2 - 24,
      width: 48,
      height: 48,
      x: window.innerWidth / 2 - 24,
      y: window.innerHeight / 2 - 24,
      bottom: window.innerHeight / 2 + 24,
      right: window.innerWidth / 2 + 24,
      toJSON: () => {}
    } as DOMRect;

    triggerFlyingIcon(startRect, "gold-counter-pill", <Coins size={24} className="text-amber-400 drop-shadow-[0_0_15px_rgba(245,158,11,1)]" />, 0);
    triggerFlyingIcon(startRect, "xp-bar-container", <Zap size={24} className="text-emerald-400 drop-shadow-[0_0_15px_rgba(16,185,129,1)]" />, 0.15);
    if (attribute && attribute.icon) {
      const TraitIcon = attribute.icon;
      const tColor = project.color || attribute.color || '#3b82f6';
      triggerFlyingIcon(startRect, "xp-bar-container", <TraitIcon size={24} style={{ color: tColor }} className="drop-shadow-[0_0_15px_rgba(255,255,255,0.8)]" />, 0.3);
    }
  }, [attribute, project.color]);

  const [pendingFourHourSession, setPendingFourHourSession] = useState<{
    duration: number;
    mode: 'POMO' | 'STOPWATCH';
    isManualStopOrSubTrait?: boolean | string;
    subTraitId?: string;
  } | null>(null);
  const [editedFourHourMinutes, setEditedFourHourMinutes] = useState<number>(240);

  const [particleConfig, setParticleConfig] = useState<ParticleConfig>(() => {
    try {
      const saved = localStorage.getItem('matrix_particle_config');
      return saved ? JSON.parse(saved) : DEFAULT_PARTICLE_CONFIG;
    } catch {
      return DEFAULT_PARTICLE_CONFIG;
    }
  });
  const [isCustomizationOpen, setIsCustomizationOpen] = useState(false);
  const { user, updateLuxLocally } = useLux();
  const [showEarlyPomodoroStopModal, setShowEarlyPomodoroStopModal] = useState(false);

  const handleUpdateParticleConfig = (newConfig: ParticleConfig) => {
    setParticleConfig(newConfig);
    localStorage.setItem('matrix_particle_config', JSON.stringify(newConfig));
  };

  const finalizeSessionEnd = useCallback((duration: number, mode: 'POMO' | 'STOPWATCH', isManualStopOrSubTrait?: boolean | string, subTraitId?: string) => {
    const safeDuration = Number.isFinite(duration) ? Math.max(0, Math.floor(duration)) : 0;
    if (safeDuration < 5) return;
    
    let isManualStop = false;
    let finalSubTraitId = subTraitId;
    if (typeof isManualStopOrSubTrait === 'boolean') {
      isManualStop = isManualStopOrSubTrait;
    } else if (typeof isManualStopOrSubTrait === 'string') {
      finalSubTraitId = isManualStopOrSubTrait;
    }

    const isCompletedNaturally = !isManualStop;

    if (!finalSubTraitId && sessionRecordedRef.current) return;
    if (!finalSubTraitId) sessionRecordedRef.current = true;
    
    // Only play alarm and show external notification if it finished naturally
    if (!isManualStop) {
      setCelebrate(n => n + 1);
      playAlarm();
      if (typeof window !== 'undefined' && 'Notification' in window && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          const notifTitle = i18n.language === 'es' ? '¡Enfoque Completado!' : 'Focus Complete!';
          const notifBody = i18n.language === 'es' 
            ? `Terminaste tu sesión para ${project.title}. ¡Reclama tu victoria!`
            : `You finished your session for ${project.title}. Claim victory!`;
          new Notification(notifTitle, {
            body: notifBody,
            icon: '/favicon.ico',
            tag: 'focus-complete'
          });
        } catch (e) {
          console.error("Failed to show web notification", e);
        }
      }
    }
   
    if (finalSubTraitId) {
      runFocusFlyingIcons();
      onCompleteSession(safeDuration, mode, finalSubTraitId, isCompletedNaturally);
    } else if (hasSubTraits) {
      setPendingSessionData({ duration: safeDuration, mode, isCompletedNaturally });
    } else {
      runFocusFlyingIcons();
      onCompleteSession(safeDuration, mode, undefined, isCompletedNaturally);
    }
  }, [onCompleteSession, playAlarm, project.title, hasSubTraits, runFocusFlyingIcons, i18n.language]);

  const handleSessionEnd = useCallback((duration: number, mode: 'POMO' | 'STOPWATCH', isManualStopOrSubTrait?: boolean | string, subTraitId?: string) => {
    const safeDuration = Number.isFinite(duration) ? Math.max(0, Math.floor(duration)) : 0;
    if (safeDuration < 5) return;

    if (safeDuration >= 14400) { // 4 hours or more
      setEditedFourHourMinutes(Math.floor(safeDuration / 60));
      setPendingFourHourSession({ duration: safeDuration, mode, isManualStopOrSubTrait, subTraitId });
      return;
    }

    finalizeSessionEnd(duration, mode, isManualStopOrSubTrait, subTraitId);
  }, [finalizeSessionEnd]);

 // Helper to get emoji for attribute
 const getTraitEmoji = (id: string) => {
 switch(id) {
 case 'DISCIPLINA': return '🎯';
 case 'FISICO': return '🏋️';
 case 'MENTAL': return '🧠';
 case 'SOCIAL': return '👥';
 case 'ESPIRITU': return '👻';
 case 'FINANZAS': return '💰';
 case 'CREATIVIDAD': return '🎨';
 case 'ORDEN': return '⚓';
 case 'LIDERAZGO': return '👑';
 case 'RESILIENCIA': return '🛡️';
 case 'VITALIDAD': return '⚡';
 case 'ESTILO': return '🪶';
 default: return '⚡';
 }
 };

 const themeColor = project.color || attribute?.color || '#3b82f6';

  const handleStopRef = useRef<() => void>(() => {});

  const {
    mode,
    setMode,
    timeLeft,
    setTimeLeft,
    totalDuration,
    setTotalDuration,
    isActive,
    isPaused,
    toggleTimer,
    stopSession,
    routineSteps,
    currentStepIdx,
    changeStep
  } = useFocusSession(project, handleSessionEnd, getTraitEmoji(project.attribute), {
    // The notification's Stop button behaves exactly like the in-app Stop button (saves the time).
    onNativeStop: () => handleStopRef.current(),
  });

  const [isCustomDurationOverride, setIsCustomDurationOverride] = useState(false);

  useEffect(() => {
    setIsCustomDurationOverride(false);
  }, [project.id, currentStepIdx]);

  const handleReturnToRoutine = useCallback(() => {
    setIsCustomDurationOverride(false);
    const currentStep = routineSteps && routineSteps[currentStepIdx] ? routineSteps[currentStepIdx] : (routineSteps && routineSteps[0] ? routineSteps[0] : null);
    if (currentStep) {
      const stepSeconds = currentStep.duration * 60;
      setTimeLeft(stepSeconds);
      setTotalDuration(stepSeconds);
      sessionRecordedRef.current = false;
    }
  }, [routineSteps, currentStepIdx, setTimeLeft, setTotalDuration]);

 useEffect(() => {
 if (isEditingTime && inputRef.current) {
 inputRef.current.focus();
 inputRef.current.select();
 }
 }, [isEditingTime]);

 const handleAddManualSessionWrapper = useCallback((projectId: string, durationMinutes: number, type: 'POMO' | 'STOPWATCH', sessionId?: string, sessionDate?: string, subTraitId?: string) => {
 console.log("💎 [ActiveSessionView] Adding manual session...", { projectId, durationMinutes, type, subTraitId });
 if (onAddManualSession) {
 onAddManualSession(projectId, durationMinutes, type, sessionId, sessionDate, subTraitId);
 } else {
 console.error("❌ [ActiveSessionView] onAddManualSession prop is MISSING!");
 }
 }, [onAddManualSession, isActive, onExit]);

  const handleTimeSubmit = () => {
    const minutes = parseInt(editTimeValue);
    if (!isNaN(minutes) && minutes > 0) {
      const newSeconds = minutes * 60;
      setTimeLeft(newSeconds);
      setTotalDuration(newSeconds);
      sessionRecordedRef.current = false;
      const expectedRoutineSeconds = routineSteps && routineSteps[currentStepIdx] ? routineSteps[currentStepIdx].duration * 60 : null;
      if (expectedRoutineSeconds !== null && newSeconds !== expectedRoutineSeconds) {
        setIsCustomDurationOverride(true);
      } else {
        setIsCustomDurationOverride(false);
      }
    }
    setIsEditingTime(false);
  };

 const handleTimeKeyDown = (e: React.KeyboardEvent) => {
 if (e.key === 'Enter') {
 handleTimeSubmit();
 } else if (e.key === 'Escape') {
 setIsEditingTime(false);
 setEditTimeValue(Math.floor(timeLeft / 60).toString());
 }
 };

 useEffect(() => {
 if (autoStart && !hasAutoStarted.current && !isActive) {
 hasAutoStarted.current = true;
toggleTimer();
 onAutoStartConsumed?.();
 }
 }, [autoStart, isActive, toggleTimer, onAutoStartConsumed]);

  const touchStartYRef = useRef<number | null>(null);
  const initialDurationRef = useRef<number>(25);

  const handleTouchStartTimer = (e: React.TouchEvent | React.MouseEvent) => {
    if (isActive || mode !== 'POMO') return;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    touchStartYRef.current = clientY;
    initialDurationRef.current = Math.floor(timeLeft / 60);
  };

  const handleTouchMoveTimer = (e: React.TouchEvent | React.MouseEvent) => {
    if (isActive || mode !== 'POMO' || touchStartYRef.current === null) return;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    const deltaY = touchStartYRef.current - clientY;
    const diffMinutes = Math.round(deltaY / 12);
    const newMinutes = Math.max(1, Math.min(240, initialDurationRef.current + diffMinutes));
    const newSeconds = newMinutes * 60;
    setTimeLeft(newSeconds);
    setTotalDuration(newSeconds);
    
    const expectedRoutineSeconds = routineSteps && routineSteps[currentStepIdx] ? routineSteps[currentStepIdx].duration * 60 : null;
    if (expectedRoutineSeconds !== null && newSeconds !== expectedRoutineSeconds) {
      setIsCustomDurationOverride(true);
    }
  };

  const handleTouchEndTimer = () => {
    touchStartYRef.current = null;
  };

 useEffect(() => {
 if (!isActive && !isPaused) {
 if (mode === 'POMO') {
 const initial = project.pomoDuration * 60;
 if (timeLeft === initial) sessionRecordedRef.current = false;
 } else {
 if (timeLeft === 0) sessionRecordedRef.current = false;
 }
 }
 }, [isActive, isPaused, mode, timeLeft, project.pomoDuration]);

  const getElapsedSeconds = useCallback((currentMode: 'POMO' | 'STOPWATCH') => {
    if (currentMode === 'STOPWATCH') {
      return Math.max(0, timeLeft);
    }
    const elapsed = totalDuration - timeLeft;
    return Math.max(0, Math.min(totalDuration, elapsed));
  }, [timeLeft, totalDuration]);

  const handleConfirmExit = () => {
    setShowFocusProtectionModal(false);
    if (isActive) {
      const elapsed = getElapsedSeconds(mode);
      if (elapsed >= 5) {
        runFocusFlyingIcons();
        onCompleteSession(elapsed, mode, undefined, false);
      }
      stopSession();
    }
    onExit();
  };

  // Hardware back button listener for native platforms
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const registerBackListener = async () => {
      const backListener = await App.addListener('backButton', () => {
        if (runModalBack()) return; // a sheet of the session was open: it closes, the session stays
        if (isActive) {
          setShowFocusProtectionModal(true);
        } else {
          onExit();
        }
      });
      return backListener;
    };

    const backListenerPromise = registerBackListener();

    return () => {
      backListenerPromise.then(listener => listener.remove()).catch(console.error);
    };
  }, [isActive, onExit]);

  const isLastPomodoroOfRoutine = useMemo(() => {
    if (!routineSteps || routineSteps.length === 0) return true;
    const remainingFocusSteps = routineSteps.filter((s, idx) => idx > currentStepIdx && s.type === 'FOCUS');
    return remainingFocusSteps.length === 0;
  }, [routineSteps, currentStepIdx]);

  const handleStop = () => {
    if (!isActive) {
      stopSession();
      return;
    }

    const currentMode = mode;
    const elapsed = getElapsedSeconds(currentMode);

    if (currentMode === 'POMO' && elapsed < totalDuration && elapsed >= 5) {
      if (!isPaused) {
        toggleTimer();
      }
      setShowEarlyPomodoroStopModal(true);
      return;
    }

    if (elapsed >= 5) {
      handleSessionEnd(elapsed, currentMode, true);
    }

    stopSession();
  };
  handleStopRef.current = handleStop;

  const handleCancelAsFlow = () => {
    setShowEarlyPomodoroStopModal(false);
    const elapsed = getElapsedSeconds(mode);
    if (elapsed >= 5) {
      onCompleteSession(elapsed, 'STOPWATCH', undefined, false);
      toast.success('Sesión guardada como Enfoque Libre');
    }
    stopSession();
  };

  const handleRedistributeTime = () => {
    const currentGold = user?.stats?.gold || 0;
    if (currentGold < 50) {
      toast.error('Requiere 50 monedas');
      return;
    }

    updateLuxLocally({
      stats: { ...user?.stats, gold: Math.max(0, currentGold - 50) } as any
    });

    const elapsed = getElapsedSeconds(mode);
    const remainingSecs = Math.max(0, totalDuration - elapsed);

    if (routineSteps && routineSteps.length > 0) {
      const remainingFocusStepIndices = routineSteps
        .map((s, idx) => ({ step: s, idx }))
        .filter(({ step, idx }) => idx > currentStepIdx && step.type === 'FOCUS');

      if (remainingFocusStepIndices.length > 0) {
        const extraSecsPerStep = Math.floor(remainingSecs / remainingFocusStepIndices.length);
        const updatedSteps = [...routineSteps];
        remainingFocusStepIndices.forEach(({ idx }) => {
          updatedSteps[idx] = {
            ...updatedSteps[idx],
            duration: updatedSteps[idx].duration + Math.max(1, Math.round(extraSecsPerStep / 60))
          };
        });
        onUpdateProject({ ...project, focusRoutine: updatedSteps });
      }
    }

    setShowEarlyPomodoroStopModal(false);
    if (elapsed >= 5) {
      onCompleteSession(elapsed, 'STOPWATCH', undefined, false);
    }
    stopSession();
    toast.success('50 monedas pagadas. Tiempo restante distribuido en la rutina.');
  };

  const handleCompleteLastPomodoro = () => {
    const elapsed = getElapsedSeconds(mode);
    const remainingSecs = Math.max(0, totalDuration - elapsed);
    const remainingMins = Math.max(1, Math.ceil(remainingSecs / 60));
    const cost = remainingMins * 3;

    const currentGold = user?.stats?.gold || 0;
    if (currentGold < cost) {
      toast.error(`Requiere ${cost} monedas (tienes ${currentGold})`);
      return;
    }

    updateLuxLocally({
      stats: { ...user?.stats, gold: Math.max(0, currentGold - cost) } as any
    });

    setShowEarlyPomodoroStopModal(false);
    onCompleteSession(elapsed, 'POMO', undefined, true);
    stopSession();
    toast.success(`${cost} monedas pagadas. ¡Pomodoro de rutina completado!`);
  };

 const steps = (routineSteps || []) as RoutineStep[];
 const hasRoutine = steps.length > 0 && mode === 'POMO';
 const onRoutine = hasRoutine && !isCustomDurationOverride;
 const step = onRoutine ? steps[currentStepIdx] : undefined;
 const isBreak = step?.type === 'BREAK';
 const accent = isBreak ? BREAK_COLOR : themeColor;
 const dialState: DialState = !isActive ? 'idle' : isPaused ? 'paused' : 'running';
 const running = dialState === 'running';
 const clockOf = (ms: number) => new Date(ms).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' });
 // Fixed when the block (re)starts, so the minute never flickers while it runs.
 const edgeTime = useMemo(
   () => clockOf(Date.now() + (mode === 'POMO' ? timeLeft : -timeLeft) * 1000),
   // eslint-disable-next-line react-hooks/exhaustive-deps
   [running, mode, totalDuration, currentStepIdx],
 );
 const stepName = (s: RoutineStep) => (s.type === 'FOCUS' ? t('focus.s.focus', 'Enfoque') : t('focus.s.break', 'Descanso'));

 const setBlock = (minutes: number) => {
   setTimeLeft(minutes * 60);
   setTotalDuration(minutes * 60);
   sessionRecordedRef.current = false;
   setIsCustomDurationOverride(steps.length > 0 && steps[currentStepIdx]?.duration !== minutes);
 };
 const pickMode = (next: 'POMO' | 'STOPWATCH') => {
   if (next === mode) return;
   setMode(next);
   setIsEditingTime(false);
   if (next === 'POMO') setBlock(steps[currentStepIdx]?.duration || project.pomoDuration || 25);
   else { setTimeLeft(0); setTotalDuration(0); }
 };
 /** A finished block leaves the clock at zero: put a whole one back. */
 const refill = () => {
   sessionRecordedRef.current = false;
   if (onRoutine) changeStep(0); else setTimeLeft(totalDuration);
 };
 const isDone = !isActive && mode === 'POMO' && timeLeft <= 0 && totalDuration > 0;
 useEffect(() => {
   if (!isDone) return;
   const id = window.setTimeout(refill, 2600);
   return () => window.clearTimeout(id);
   // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isDone]);
 const play = () => { if (isDone) refill(); toggleTimer(); };
 const minutesDone = Math.floor(getElapsedSeconds(mode) / 60);
 const payToFinish = Math.max(1, Math.ceil((totalDuration - getElapsedSeconds(mode)) / 60)) * 3;
 const backToTimer = () => { setShowEarlyPomodoroStopModal(false); if (isPaused) toggleTimer(); };
 const assignSession = (subTraitId?: string) => {
   if (!pendingSessionData) return;
   runFocusFlyingIcons();
   onCompleteSession(pendingSessionData.duration, pendingSessionData.mode, subTraitId, pendingSessionData.isCompletedNaturally);
   setPendingSessionData(null);
   setPickedSubTrait('');
 };
 const saveLongSession = (seconds: number) => {
   const p = pendingFourHourSession;
   if (!p) return;
   setPendingFourHourSession(null);
   finalizeSessionEnd(seconds, p.mode, p.isManualStopOrSubTrait, p.subTraitId);
 };
 const TRACKS = [
   { id: 'none', name: t('focus.s.silence', 'Silencio'), icon: <VolumeX size={22} /> },
   { id: 'rain', name: t('focus.s.rain', 'Lluvia'), icon: <CloudRain size={22} /> },
   { id: 'crickets', name: t('focus.s.forest', 'Noche en el bosque'), icon: <Trees size={22} /> },
   { id: 'drone', name: t('focus.s.drone', 'Zumbido profundo'), icon: <Waves size={22} /> },
 ];

 return (
 <div className="fx-session" style={{ ['--fx' as any]: accent }}>
  <div className="fx-sky" />
  <ParticleOverlay config={particleConfig} isBreak={!!isBreak} isActive={running} color={accent} />

  <header className="fx-top">
   <button type="button" className="fx-icon" onClick={handleExitAttempt} aria-label={t('focus.s.close', 'Salir de la sesión')}><ChevronDown size={24} /></button>
   <div className="fx-title">
    {customHeaderTitle ?? <span className="fx-name"><i /><span>{project.title}</span></span>}
   </div>
   <button type="button" className="fx-icon" onClick={() => setShowHistory(true)} aria-label={t('focus.s.history', 'Historial')}>
    <History size={20} />
    {!!project.sessions?.length && <i />}
   </button>
  </header>

  <div className="fx-main">
   <div className="fx-slot">
    <div className="fx-swap" data-on={isActive ? undefined : ''}>
     <div className="fx-modes" role="tablist" data-mode={mode}>
      <button type="button" role="tab" aria-selected={mode === 'POMO'} onClick={() => pickMode('POMO')}>{t('focus.s.focus', 'Enfoque')}</button>
      <button type="button" role="tab" aria-selected={mode === 'STOPWATCH'} onClick={() => pickMode('STOPWATCH')}>{t('focus.s.flow', 'Flujo')}</button>
     </div>
    </div>
    <div className="fx-swap" data-on={isActive ? '' : undefined}>
     <span className="fx-note">
      {mode === 'POMO'
        ? (isPaused ? t('focus.s.pausedNote', 'Tu tiempo te espera') : <>{t('focus.s.endsAt', 'Termina a las')} <b>{edgeTime}</b></>)
        : <>{t('focus.s.startedAt', 'Empezaste a las')} <b>{edgeTime}</b></>}
     </span>
    </div>
   </div>

   <FocusDial
    state={dialState}
    elapsed={getElapsedSeconds(mode)}
    total={mode === 'POMO' ? totalDuration : 0}
    fill={particleConfig.ringMode === 'FILL'}
    aura={particleConfig.auraEnabled !== false}
    celebrate={celebrate}
   >
    {step && <span className="fx-step">{t('focus.s.stepOf', { defaultValue: '{{name}} {{i}} de {{n}}', name: stepName(step), i: currentStepIdx + 1, n: steps.length })}</span>}
    {isEditingTime ? (
     <span className="fx-time">
      <input
       ref={inputRef}
       className="fx-time-input"
       type="number"
       inputMode="numeric"
       value={editTimeValue}
       onChange={(e) => setEditTimeValue(e.target.value)}
       onBlur={handleTimeSubmit}
       onKeyDown={handleTimeKeyDown}
       aria-label={t('focus.s.minutes', 'Minutos')}
      />
     </span>
    ) : (
     <button
      type="button"
      className="fx-time"
      data-long={formatClock(timeLeft).length > 5 ? '' : undefined}
      data-drag={!isActive && mode === 'POMO' ? '' : undefined}
      aria-label={formatClock(timeLeft)}
      onTouchStart={handleTouchStartTimer}
      onTouchMove={handleTouchMoveTimer}
      onTouchEnd={handleTouchEndTimer}
      onMouseDown={handleTouchStartTimer}
      onMouseMove={handleTouchMoveTimer}
      onMouseUp={handleTouchEndTimer}
      onClick={() => {
       if (!isActive && mode === 'POMO') {
        setEditTimeValue(Math.floor(timeLeft / 60).toString());
        setIsEditingTime(true);
       }
      }}
     >
      <ClockDigits seconds={timeLeft} />
     </button>
    )}
    <span className="fx-status">
     {isActive && <i />}
     {isEditingTime ? t('focus.s.minutes', 'Minutos')
      : isPaused && isActive ? t('focus.s.paused', 'En pausa')
      : isActive ? (isBreak ? t('focus.s.resting', 'Respira') : t('focus.s.running', 'En foco'))
      : isDone ? t('focus.s.done', '¡Bloque completado!')
      : mode === 'POMO' ? t('focus.s.adjust', 'Desliza para ajustar') : t('focus.s.ready', 'Sin límite')}
    </span>
   </FocusDial>

   <div className="fx-slot">
    {hasRoutine ? (
     <div className="fx-swap" data-on="">
      {onRoutine ? (
       <button type="button" className="fx-route" onClick={() => setIsRouteOpen(true)}>
        <span className="fx-route-bars">
         {steps.map((s, i) => (
          <i key={s.id || i} style={{ flex: `${s.duration} 1 0`, ['--step' as any]: s.type === 'BREAK' ? BREAK_COLOR : themeColor }} data-done={i < currentStepIdx ? '' : undefined} data-now={i === currentStepIdx ? '' : undefined} />
         ))}
        </span>
        <span className="fx-route-text">
         {steps[currentStepIdx + 1]
          ? t('focus.s.nextUp', { defaultValue: 'Después: {{name}} de {{m}} min', name: stepName(steps[currentStepIdx + 1]).toLowerCase(), m: steps[currentStepIdx + 1].duration })
          : t('focus.s.lastStep', 'Último paso de la rutina')}
         <ChevronUp size={15} />
        </span>
       </button>
      ) : (
       <button type="button" className="fx-chip" onClick={handleReturnToRoutine} disabled={isActive} style={isActive ? { opacity: 0 } : undefined}><Undo2 size={15} /><span>{t('focus.s.backToRoutine', 'Volver a la rutina')}</span></button>
      )}
     </div>
    ) : (
     <>
      <div className="fx-swap" data-on={!isActive && mode === 'POMO' ? '' : undefined}>
       {[15, 25, 45, 60].map(m => (
        <button key={m} type="button" className="fx-chip" data-on={totalDuration === m * 60 ? '' : undefined} onClick={() => setBlock(m)}>{m} min</button>
       ))}
      </div>
      <div className="fx-swap" data-on={isActive && activeTask ? '' : undefined}>
       <span className="fx-note">{activeTask?.title}</span>
      </div>
     </>
    )}
   </div>
  </div>

  <div className="fx-controls">
   <button type="button" className="fx-side" onClick={handleStop}>
    <i>{isActive ? <Square size={20} fill="currentColor" /> : <RotateCcw size={21} />}</i>
    {isActive ? t('focus.s.finish', 'Terminar') : t('focus.s.reset', 'Reiniciar')}
   </button>
   <button type="button" className="fx-play" data-focus="play" onClick={play} aria-label={running ? t('focus.s.pause', 'Pausar') : t('focus.s.start', 'Empezar')}>
    <span data-off={running ? '' : undefined}><Play size={36} fill="currentColor" style={{ marginLeft: 5 }} /></span>
    <span data-off={running ? undefined : ''}><Pause size={36} fill="currentColor" strokeWidth={1} /></span>
   </button>
   <button type="button" className="fx-side" data-on={currentAmbientTrack !== 'none' ? '' : undefined} onClick={() => setShowAmbientPanel(true)}>
    <i>{currentAmbientTrack === 'none' ? <Volume2 size={22} /> : TRACKS.find(x => x.id === currentAmbientTrack)?.icon}</i>
    {t('focus.s.sound', 'Sonido')}
   </button>
  </div>

 {/* Session History Modal */}
 <SessionHistoryModal 
 isOpen={showHistory} 
 onClose={() => setShowHistory(false)} 
 onOpenCustomization={() => setIsCustomizationOpen(true)}
 project={project} 
 attribute={attribute}
 onUpdateProject={onUpdateProject} 
 onDeleteSession={onDeleteSession}
  onAddSession={(durationMinutes, type, sessionId, sessionDate, subTraitId) => {
  handleAddManualSessionWrapper(project.id, durationMinutes, type as any, sessionId, sessionDate, subTraitId);
  }}
 onEditSession={onEditSession}
 isActive={isActive}
 onShowWarning={() => setShowFocusProtectionModal(true)}
 />

  <ConfirmationModal
  isOpen={showFocusProtectionModal}
  onClose={() => setShowFocusProtectionModal(false)}
  onConfirm={isActive ? handleConfirmExit : () => { setShowFocusProtectionModal(false); onExit(); }}
  title={isActive ? t('focus.session.stopAndExit') : t('focus.session.activeWarningTitle')}
  message={isActive ? t('focus.session.exitWarning') : t('focus.session.activeWarningMessage')}
  confirmText={isActive ? t('focus.session.exitConfirmBtn') : t('focus.session.understood')}
  cancelText={isActive ? t('common.cancel') : null}
  variant="warning"
  />

  {/* LUX Focus Customization Modal */}
  <FocusCustomizationModal
    isOpen={isCustomizationOpen}
    onClose={() => setIsCustomizationOpen(false)}
    config={particleConfig}
    onChangeConfig={handleUpdateParticleConfig}
    accent={accent}
    isPro={true}
  />

  <CupertinoSheet isOpen={showAmbientPanel} onClose={() => setShowAmbientPanel(false)} accent={accent} title={t('focus.s.ambient', 'Sonido ambiente')}>
   <Stack className="cu-tight">
    <div className="fx-tracks">
     {TRACKS.map(track => (
      <button key={track.id} type="button" className="fx-track" data-on={currentAmbientTrack === track.id ? '' : undefined} aria-pressed={currentAmbientTrack === track.id} onClick={() => handleSelectAmbientTrack(track.id)}>
       {track.icon}<span>{track.name}</span>
      </button>
     ))}
    </div>
    <Section label={`${t('focus.s.volume', 'Volumen')} · ${Math.round(ambientVolume * 100)} %`}>
     <div style={{ padding: '8px 14px' }}>
      <input type="range" className="fx-range" min="0" max="1" step="0.05" value={ambientVolume} onChange={(e) => handleVolumeChange(parseFloat(e.target.value))} aria-label={t('focus.s.volume', 'Volumen')} />
     </div>
    </Section>
   </Stack>
  </CupertinoSheet>

  {/* The steps of today's routine: tap one to jump to it */}
  <CupertinoSheet isOpen={isRouteOpen && steps.length > 0} onClose={() => setIsRouteOpen(false)} accent={accent} title={t('focus.s.route', 'Ruta de hoy')}>
   <Stack className="cu-tight">
    <Section>
     {steps.map((s, i) => (
      <Row
       key={s.id || i}
       className="cu-option"
       icon={s.type === 'FOCUS' ? <Brain size={17} /> : <Coffee size={17} />}
       iconColor={i < currentStepIdx ? 'rgba(255,255,255,0.14)' : s.type === 'FOCUS' ? themeColor : BREAK_COLOR}
       label={`${stepName(s)} · ${s.duration} min`}
       sub={s.subAttribute ? subTraits.find(st => st.id === s.subAttribute)?.name : undefined}
       selected={i === currentStepIdx}
       onClick={() => { if (i !== currentStepIdx) changeStep(i); setIsRouteOpen(false); }}
      />
     ))}
    </Section>
    {onEditRoutine && (
     <Section><Row icon={<Pencil size={16} />} iconColor="rgba(255,255,255,0.16)" label={t('focus.s.editRoutine', 'Editar la rutina')} chevron onClick={() => { setIsRouteOpen(false); onEditRoutine(); }} /></Section>
    )}
   </Stack>
  </CupertinoSheet>

  {/* A session just ended: which part of the trait does it feed? */}
  <CupertinoSheet
   isOpen={!!pendingSessionData && hasSubTraits && !!attribute}
   onClose={() => assignSession(undefined)}
   accent={accent}
   title={t('focus.session.completed')}
   subtitle={t('focus.session.whereToAssign')}
   primaryLabel={t('focus.session.confirm')}
   onPrimary={() => assignSession(pickedSubTrait || undefined)}
  >
   <Section>
    <OptionList<string>
     value={pickedSubTrait}
     onPick={setPickedSubTrait}
     options={[
      { id: '', title: t('focus.session.onlyMainTrait'), color: themeColor, icon: <Star size={16} /> },
      ...subTraits.map(st => ({ id: st.id, title: st.name, sub: `Lvl ${st.level} · ${st.xp}/${st.maxXp}`, color: themeColor, icon: <Sparkles size={16} /> })),
     ]}
    />
   </Section>
  </CupertinoSheet>

  {/* Stopping before the block is over */}
  <CupertinoSheet
   isOpen={showEarlyPomodoroStopModal}
   onClose={backToTimer}
   accent={accent}
   title={t('focus.s.earlyTitle', '¿Terminar antes?')}
   subtitle={t('focus.s.earlySub', { defaultValue: 'Llevas {{done}} de {{total}} min', done: minutesDone, total: Math.floor(totalDuration / 60) })}
  >
   <Stack className="cu-tight">
    <Section>
     <Row icon={<Play size={16} />} iconColor={accent} label={t('focus.s.keepGoing', 'Seguir con el temporizador')} sub={t('focus.s.keepGoingSub', 'Reanuda y completa lo que falta')} chevron onClick={backToTimer} />
     <Row icon={<Waves size={16} />} iconColor="#0a84ff" label={t('focus.s.saveAsFlow', 'Guardar como tiempo libre')} sub={t('focus.s.saveAsFlowSub', { defaultValue: 'Guarda tus {{m}} min. No cuenta para la rutina', m: minutesDone })} chevron onClick={handleCancelAsFlow} />
     {!isLastPomodoroOfRoutine ? (
      <Row icon={<Coins size={16} />} iconColor="#e09112" label={t('focus.s.spread', 'Repartir lo que falta')} sub={t('focus.s.spreadSub', 'Se suma a los siguientes pasos de la rutina')} value={`50 ${t('common.gold', 'Oro')}`} onClick={handleRedistributeTime} />
     ) : (
      <Row icon={<Coins size={16} />} iconColor="#30b152" label={t('focus.s.payFinish', 'Darlo por completado')} sub={t('focus.s.payFinishSub', '3 de oro por minuto que falta')} value={`${payToFinish} ${t('common.gold', 'Oro')}`} onClick={handleCompleteLastPomodoro} />
     )}
    </Section>
   </Stack>
  </CupertinoSheet>

  {/* Four hours or more: make sure it was not left running by accident */}
  <CupertinoSheet
   isOpen={!!pendingFourHourSession}
   onClose={() => pendingFourHourSession && saveLongSession(pendingFourHourSession.duration)}
   accent={accent}
   title={t('focus.s.longTitle', '¿Duración correcta?')}
   subtitle={pendingFourHourSession ? `${Math.floor(pendingFourHourSession.duration / 3600)} h ${Math.floor((pendingFourHourSession.duration % 3600) / 60)} min` : undefined}
   primaryLabel={t('cu.save', 'Guardar')}
   onPrimary={() => pendingFourHourSession && saveLongSession(editedFourHourMinutes === Math.floor(pendingFourHourSession.duration / 60) ? pendingFourHourSession.duration : Math.max(1, editedFourHourMinutes) * 60)}
  >
   <Stack className="cu-tight">
    <Section footer={t('focus.s.longHint', 'Si el temporizador se quedó encendido, corrige los minutos.')}>
     <InputRow icon={<Hourglass size={16} />} iconColor="#e09112" label={t('focus.s.minutes', 'Minutos')} type="number" inputMode="numeric" right min={1} value={String(editedFourHourMinutes)} onChange={(v) => setEditedFourHourMinutes(Number(v))} />
    </Section>
    <div className="cu-chips">
     {[25, 60, 120, 180].map(m => <Chip key={m} soft on={editedFourHourMinutes === m} onClick={() => setEditedFourHourMinutes(m)}>{m < 60 ? `${m} min` : `${m / 60} h`}</Chip>)}
    </div>
   </Stack>
  </CupertinoSheet>
 </div>
 );
};
