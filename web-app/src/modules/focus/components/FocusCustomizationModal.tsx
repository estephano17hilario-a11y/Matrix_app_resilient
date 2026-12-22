import React from 'react';
import { Layers, Palette, Snowflake, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CupertinoSheet, Row, Section, Segmented, Stack, Toggle } from '../../../components/cupertino';
import { promptDeluxe } from '@/modules/monetization/deluxe';
import { ParticleConfig } from './ParticleOverlay';
import { BREAK_COLOR } from './RoutineEditor';

interface FocusCustomizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ParticleConfig;
  onChangeConfig: (newConfig: ParticleConfig) => void;
  accent?: string;
  isPro?: boolean;
}

/** '' = the colour of the project. */
const PRESET_COLORS = ['', '#06b6d4', '#93c5fd', '#3b82f6', '#10b981', '#34d399', '#ec4899', '#f43f5e', '#f97316', '#eab308', '#a855f7', '#8b5cf6', '#ef4444', '#ffffff'];

export const FocusCustomizationModal: React.FC<FocusCustomizationModalProps> = React.memo(({ isOpen, onClose, config, onChangeConfig, accent = '#3b82f6', isPro = false }) => {
  const { t } = useTranslation();
  const set = (patch: Partial<ParticleConfig>, free = false) => {
    if (!free && !isPro) { promptDeluxe('focusEffects'); return; }
    onChangeConfig({ ...config, ...patch });
  };
  const showRoutine = config.showRoutinePomodorosOnProjects ?? true;

  const motes = (label: string, dir: 'focusDirection' | 'breakDirection', color: 'focusColor' | 'breakColor', base: string) => (
    <Section label={label}>
      <div className="fx-look">
        <Segmented<ParticleConfig['focusDirection']>
          value={config[dir] || 'FALLING'} onChange={(v) => set({ [dir]: v })}
          options={[{ value: 'FALLING', label: t('focus.s.falling', 'Caen') }, { value: 'RISING', label: t('focus.s.rising', 'Suben') }]}
        />
        <div className="fx-colors">
          {PRESET_COLORS.map(c => (
            <button key={c || 'own'} type="button" aria-label={c || t('focus.s.projectColor', 'Color del proyecto')} aria-pressed={(config[color] || '') === c} style={{ background: c || base }} onClick={() => set({ [color]: c })} />
          ))}
          <label aria-label={t('focus.s.otherColor', 'Otro color')} data-on={config[color] && !PRESET_COLORS.includes(config[color]) ? '' : undefined}>
            <Palette size={16} />
            <input type="color" value={config[color] || base} onChange={(e) => set({ [color]: e.target.value })} />
          </label>
        </div>
      </div>
    </Section>
  );

  return (
    <CupertinoSheet isOpen={isOpen} onClose={onClose} accent={accent} title={t('focus.s.look', 'Personalizar la pantalla')}>
      <Stack className="cu-tight">
        <Section label={t('focus.s.ring', 'Anillo')}>
          <div className="fx-look">
            <Segmented<ParticleConfig['ringMode']>
              value={config.ringMode} onChange={(v) => set({ ringMode: v }, v === 'DRAIN')}
              options={[{ value: 'DRAIN', label: t('focus.s.drain', 'Se vacía') }, { value: 'FILL', label: t('focus.s.fill', 'Se llena') }]}
            />
          </div>
          <Row icon={<Sparkles size={16} />} iconColor={accent} label={t('focus.s.aura', 'Aura que respira')} trailing={<Toggle checked={config.auraEnabled} label={t('focus.s.aura', 'Aura que respira')} onChange={(v) => set({ auraEnabled: v })} />} />
        </Section>
        <Section>
          <Row icon={<Snowflake size={16} />} iconColor="#0a84ff" label={t('focus.s.motes', 'Partículas')} trailing={<Toggle checked={config.enabled} label={t('focus.s.motes', 'Partículas')} onChange={(v) => set({ enabled: v }, true)} />} />
          {config.enabled && (
            <div className="fx-look">
              <Segmented<ParticleConfig['trigger']>
                value={config.trigger} onChange={(v) => set({ trigger: v }, v === 'BREAK_ONLY')}
                options={[
                  { value: 'BREAK_ONLY', label: t('focus.s.break', 'Descanso') },
                  { value: 'FOCUS_ONLY', label: t('focus.s.focus', 'Enfoque') },
                  { value: 'BOTH', label: t('focus.s.both', 'Siempre') },
                ]}
              />
            </div>
          )}
        </Section>
        {config.enabled && config.trigger !== 'BREAK_ONLY' && motes(t('focus.s.motesFocus', 'Partículas en el enfoque'), 'focusDirection', 'focusColor', accent)}
        {config.enabled && config.trigger !== 'FOCUS_ONLY' && motes(t('focus.s.motesBreak', 'Partículas en el descanso'), 'breakDirection', 'breakColor', BREAK_COLOR)}
        <Section footer={t('focus.s.cardsHint', 'Muestra los bloques completados en las tarjetas de proyecto.')}>
          <Row icon={<Layers size={16} />} iconColor="#5e5ce6" label={t('focus.s.cards', 'Progreso en las tarjetas')} trailing={<Toggle checked={showRoutine} label={t('focus.s.cards', 'Progreso en las tarjetas')} onChange={(v) => set({ showRoutinePomodorosOnProjects: v }, true)} />} />
        </Section>
      </Stack>
    </CupertinoSheet>
  );
});
