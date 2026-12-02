import { useRef, useState } from 'react';
import {
  AirVent,
  ChevronDown,
  ChevronUp,
  Info,
  Lightbulb,
  Minus,
  Plus,
  Power,
  Radio,
  Thermometer,
} from 'lucide-react';
import type {
  ClassroomState,
  ControlTab,
  MqttConfig,
  MqttLogEntry,
  TelemetryPoint,
} from '../types/classroom';
import {
  ClimatePanel,
  InfoPanel,
  LightingPanel,
  MqttSimPanel,
  SensorsPanel,
  type ClassroomActions,
} from './ControlPanels';

interface MobileBottomSheetProps {
  state: ClassroomState;
  actions: ClassroomActions;
  activeTab: ControlTab;
  onTabChange: (tab: ControlTab) => void;
  history: TelemetryPoint[];
  mqttConfig: MqttConfig;
  mqttLogs: MqttLogEntry[];
  alarmMuted: boolean;
}

type SheetSnap = 'peek' | 'quick' | 'full';

export function MobileBottomSheet({
  state,
  actions,
  activeTab,
  onTabChange,
  history,
  mqttConfig,
  mqttLogs,
  alarmMuted,
}: MobileBottomSheetProps) {
  const [snap, setSnap] = useState<SheetSnap>('quick');
  const touchStartY = useRef<number | null>(null);

  const cycleSnap = () => {
    setSnap((prev) => (prev === 'peek' ? 'quick' : prev === 'quick' ? 'full' : 'peek'));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    touchStartY.current = null;
    if (dy < -35) {
      setSnap((prev) => (prev === 'peek' ? 'quick' : 'full'));
    } else if (dy > 35) {
      setSnap((prev) => (prev === 'full' ? 'quick' : 'peek'));
    }
  };

  const heightClass =
    snap === 'peek'
      ? 'max-h-[76px]'
      : snap === 'quick'
        ? 'max-h-[42vh]'
        : 'max-h-[78vh]';

  const activeLamps = state.lamps.filter(Boolean).length;

  return (
    <div
      className={`md:hidden fixed bottom-0 left-0 right-0 z-30 bg-slate-900/95 border-t border-white/15 rounded-t-3xl transition-all duration-200 flex flex-col ${heightClass}`}
    >
      {/* Drag Handle & Header */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClick={cycleSnap}
        className="px-4 pt-2.5 pb-2 cursor-pointer select-none shrink-0"
      >
        <div className="w-10 h-1.5 bg-slate-600 rounded-full mx-auto mb-2" />
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-200 flex items-center gap-2">
            <span>Kontrol Cepat HP</span>
            <span className="text-slate-400 font-mono-tabular font-normal">
              AC {state.acUnits[0].power} · {activeLamps}/9 Lampu
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTabChange('info');
                setSnap('full');
              }}
              className="min-h-[32px] px-2.5 rounded-lg bg-slate-800 text-xs font-medium text-sky-300 flex items-center gap-1"
            >
              <Info className="w-3.5 h-3.5" />
              <span>Info</span>
            </button>
            <span className="text-xs text-sky-400 flex items-center gap-1">
              {snap === 'full' ? (
                <>
                  <ChevronDown className="w-4 h-4" />
                  <span>Tutup</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-4 h-4" />
                  <span>{snap === 'peek' ? 'Buka' : 'Penuh'}</span>
                </>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      {snap !== 'peek' && (
        <div className="flex-1 overflow-y-auto hud-scroll px-4 pb-4 space-y-3">
          {/* Quick Thumb Cards (Always accessible in Quick & Full modes) */}
          <div className="grid grid-cols-2 gap-2">
            {/* Quick AC 1 & 2 */}
            {state.acUnits.map((ac) => (
              <div
                key={ac.id}
                className="p-2.5 rounded-2xl bg-slate-800/90 border border-white/10 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    AC {ac.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => actions.toggleAcPower(ac.id)}
                    className={`min-h-[36px] min-w-[44px] px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 ${
                      ac.power === 'ON'
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    <span>{ac.power}</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => actions.stepAcTemp(ac.id, -1)}
                    aria-label={`Kurangi suhu AC ${ac.id}`}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 text-slate-100 flex items-center justify-center"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="font-mono-tabular text-base font-bold text-slate-100">
                    {ac.temp}°
                  </span>
                  <button
                    type="button"
                    onClick={() => actions.stepAcTemp(ac.id, 1)}
                    aria-label={`Tambah suhu AC ${ac.id}`}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-900 text-slate-100 flex items-center justify-center"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Quick Lighting Scene Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => actions.applyLampScene('ALL_ON')}
              className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold ${
                state.lampScene === 'ALL_ON'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200'
              }`}
            >
              Semua Nyala
            </button>
            <button
              type="button"
              onClick={() => actions.applyLampScene('PRESENTATION')}
              className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold ${
                state.lampScene === 'PRESENTATION'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200'
              }`}
            >
              Presentasi
            </button>
            <button
              type="button"
              onClick={() => actions.applyLampScene('ALL_OFF')}
              className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold ${
                state.lampScene === 'ALL_OFF'
                  ? 'bg-slate-200 text-slate-950'
                  : 'bg-slate-800 text-slate-200'
              }`}
            >
              Semua Mati
            </button>
          </div>

          {/* Full Tabs when expanded */}
          {snap === 'full' && (
            <div className="pt-2 border-t border-white/10 space-y-3">
              <div className="grid grid-cols-5 gap-1 p-1 bg-slate-800 rounded-xl">
                {(
                  [
                    { id: 'climate', label: 'Iklim', icon: AirVent },
                    { id: 'lighting', label: 'Lampu', icon: Lightbulb },
                    { id: 'sensors', label: 'Sensor', icon: Thermometer },
                    { id: 'mqtt', label: 'MQTT', icon: Radio },
                    { id: 'info', label: 'Info', icon: Info },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onTabChange(t.id)}
                      className={`min-h-[44px] rounded-lg text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 ${
                        activeTab === t.id
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeTab === 'climate' && <ClimatePanel state={state} actions={actions} />}
              {activeTab === 'lighting' && <LightingPanel state={state} actions={actions} />}
              {activeTab === 'sensors' && (
                <SensorsPanel
                  state={state}
                  actions={actions}
                  history={history}
                  alarmMuted={alarmMuted}
                />
              )}
              {activeTab === 'mqtt' && (
                <MqttSimPanel
                  state={state}
                  actions={actions}
                  mqttConfig={mqttConfig}
                  mqttLogs={mqttLogs}
                />
              )}
              {activeTab === 'info' && <InfoPanel />}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
