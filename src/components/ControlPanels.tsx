import { useState } from 'react';
import {
  AirVent,
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  Code2,
  Copy,
  DoorOpen,
  Flame,
  GraduationCap,
  Info,
  Lightbulb,
  Minus,
  Plus,
  Power,
  Projector,
  Radio,
  ShieldCheck,
  Sparkles,
  Sun,
  Thermometer,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  Wind,
} from 'lucide-react';
import { ESP32_FIRMWARE_CODE } from '../data/esp32Firmware';
import type {
  AcFanSpeed,
  AcMode,
  ClassroomState,
  LampScene,
  MqttConfig,
  MqttLogEntry,
  TelemetryPoint,
} from '../types/classroom';
import { TelemetryChart } from './TelemetryChart';

export interface ClassroomActions {
  toggleAcPower: (id: 1 | 2) => void;
  stepAcTemp: (id: 1 | 2, delta: number) => void;
  setAcMode: (id: 1 | 2, mode: AcMode) => void;
  setAcFan: (id: 1 | 2, fan: AcFanSpeed) => void;
  toggleAutoClimate: () => void;
  toggleHeatmap: () => void;
  toggleLamp: (index: number) => void;
  toggleLampRow: (rowIdx: 0 | 1 | 2) => void;
  applyLampScene: (scene: Exclude<LampScene, 'CUSTOM'>) => void;
  toggleAutoLighting: () => void;
  toggleProjector: () => void;
  toggleDoor: () => void;
  setBlinds: (percent: number) => void;
  setOutdoorTemp: (val: number) => void;
  setOutdoorLux: (val: number) => void;
  setOccupantsCount: (val: number) => void;
  triggerSmokeAlert: (sensorId?: 1 | 2 | 3 | 4) => void;
  clearSmokeAlerts: () => void;
  toggleAlarmMute: () => void;
  connectMqtt: (brokerUrl: string) => void;
  disconnectMqtt: () => void;
}

interface PanelProps {
  state: ClassroomState;
  actions: ClassroomActions;
  history: TelemetryPoint[];
  mqttConfig: MqttConfig;
  mqttLogs: MqttLogEntry[];
  alarmMuted: boolean;
}

export function ClimatePanel({ state, actions }: Pick<PanelProps, 'state' | 'actions'>) {
  const modes: AcMode[] = ['COOL', 'DRY', 'FAN'];
  const fans: AcFanSpeed[] = ['AUTO', 'LOW', 'MED', 'HIGH'];

  return (
    <div className="space-y-3">
      {/* Automation & Heatmap Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={actions.toggleAutoClimate}
            className={`min-h-[40px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              state.autoClimate
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Thermometer className="w-3.5 h-3.5" />
            <span>Auto-Climate (&gt;27°C / &lt;21°C): {state.autoClimate ? 'Aktif' : 'Nonaktif'}</span>
          </button>

          <button
            type="button"
            onClick={actions.toggleHeatmap}
            className={`min-h-[40px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              state.heatmapVisible
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Thermal Heatmap: {state.heatmapVisible ? 'Tampil' : 'Sembunyi'}</span>
          </button>
        </div>

        <div className="text-xs text-slate-400 font-mono-tabular">
          Suhu Aktual {state.temperature.toFixed(1)}°C · RH {Math.round(state.humidity)}%
        </div>
      </div>

      {/* 2 Daikin AC Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {state.acUnits.map((ac) => {
          const isOn = ac.power === 'ON';
          return (
            <div
              key={ac.id}
              className="p-3 rounded-xl bg-slate-800/80 border border-white/10 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AirVent
                    className={`w-4 h-4 shrink-0 ${
                      isOn ? 'text-sky-400' : 'text-slate-500'
                    }`}
                  />
                  <span className="text-sm font-semibold text-slate-100 truncate">
                    {ac.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => actions.toggleAcPower(ac.id)}
                  aria-label={`Toggle power ${ac.name}`}
                  className={`min-h-[44px] min-w-[78px] md:min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isOn
                      ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                      : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{ac.power}</span>
                </button>
              </div>

              {/* Temperature Stepper */}
              <div className="flex items-center justify-between gap-3 bg-slate-900/70 rounded-lg p-2">
                <button
                  type="button"
                  onClick={() => actions.stepAcTemp(ac.id, -1)}
                  disabled={!isOn || ac.temp <= 16}
                  aria-label="Turunkan suhu"
                  className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>

                <div className="text-center">
                  <div className="text-2xl font-bold font-mono-tabular text-slate-50 leading-none">
                    {ac.temp}°C
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Target {ac.mode} · Kipas {ac.fan}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => actions.stepAcTemp(ac.id, 1)}
                  disabled={!isOn || ac.temp >= 30}
                  aria-label="Naikkan suhu"
                  className="min-h-[44px] min-w-[44px] md:min-h-[36px] md:min-w-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Mode & Fan Speed Selectors */}
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1 bg-slate-900/60 p-1 rounded-lg">
                  {modes.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => actions.setAcMode(ac.id, m)}
                      className={`flex-1 min-h-[34px] md:min-h-[28px] rounded text-[11px] font-medium transition-colors cursor-pointer ${
                        ac.mode === m
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 bg-slate-900/60 p-1 rounded-lg">
                  {fans.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => actions.setAcFan(ac.id, f)}
                      className={`flex-1 min-h-[34px] md:min-h-[28px] rounded text-[10px] font-medium transition-colors cursor-pointer ${
                        ac.fan === f
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LightingPanel({ state, actions }: Pick<PanelProps, 'state' | 'actions'>) {
  const activeCount = state.lamps.filter(Boolean).length;
  const rowLabels = ['Baris Depan (1-3)', 'Baris Tengah (4-6)', 'Baris Belakang (7-9)'];

  return (
    <div className="space-y-3">
      {/* Scene Presets & Auto-Lighting */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => actions.applyLampScene('ALL_ON')}
            className={`min-h-[40px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              state.lampScene === 'ALL_ON'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Mode Belajar (Semua)
          </button>
          <button
            type="button"
            onClick={() => actions.applyLampScene('PRESENTATION')}
            className={`min-h-[40px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              state.lampScene === 'PRESENTATION'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Mode Presentasi
          </button>
          <button
            type="button"
            onClick={() => actions.applyLampScene('ALL_OFF')}
            className={`min-h-[40px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              state.lampScene === 'ALL_OFF'
                ? 'bg-slate-200 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Matikan Semua
          </button>
        </div>

        <button
          type="button"
          onClick={actions.toggleAutoLighting}
          className={`min-h-[40px] md:min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            state.autoLighting
              ? 'bg-emerald-500 text-slate-950'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
        >
          <Sun className="w-3.5 h-3.5" />
          <span>Auto-Lighting (&lt;300 Lux): {state.autoLighting ? 'Aktif' : 'Nonaktif'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* 9 Tube Lamps 3x3 Matrix + Row Quick Toggles */}
        <div className="md:col-span-7 p-3 rounded-xl bg-slate-800/80 border border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="font-semibold">9 Unit Lampu Tube Lamp (Grid Plafon 3×3)</span>
            <span className="font-mono-tabular text-amber-300">{activeCount}/9 Menyala</span>
          </div>

          <div className="space-y-1.5">
            {([0, 1, 2] as const).map((rowIdx) => {
              const start = rowIdx * 3;
              const rowAllOn =
                state.lamps[start] && state.lamps[start + 1] && state.lamps[start + 2];
              return (
                <div key={rowIdx} className="grid grid-cols-4 gap-1.5 items-center">
                  <button
                    type="button"
                    onClick={() => actions.toggleLampRow(rowIdx)}
                    className={`min-h-[40px] md:min-h-[34px] px-2 rounded-lg text-[11px] font-medium text-left truncate transition-colors cursor-pointer ${
                      rowAllOn
                        ? 'bg-slate-700 text-amber-300'
                        : 'bg-slate-900/70 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {rowLabels[rowIdx]}
                  </button>
                  {[0, 1, 2].map((colIdx) => {
                    const lampIdx = start + colIdx;
                    const isOn = state.lamps[lampIdx];
                    return (
                      <button
                        key={lampIdx}
                        type="button"
                        onClick={() => actions.toggleLamp(lampIdx)}
                        className={`min-h-[44px] md:min-h-[34px] rounded-lg text-xs font-mono-tabular font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          isOn
                            ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                            : 'bg-slate-900/80 text-slate-500 border border-white/5 hover:text-slate-300'
                        }`}
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        <span>TL {lampIdx + 1}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* Blinds, Projector & Door Controls */}
        <div className="md:col-span-5 p-3 rounded-xl bg-slate-800/80 border border-white/10 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-slate-200">
                Tirai Jendela (4 Roller Blinds)
              </span>
              <span className="font-mono-tabular text-sky-300">
                Bukaan {state.blindOpenPercent}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={state.blindOpenPercent}
              onChange={(e) => actions.setBlinds(Number(e.target.value))}
              aria-label="Persentase bukaan tirai jendela"
              className="iot-slider w-full"
            />
            <div className="flex justify-between text-[11px] text-slate-400 mt-1">
              <span>Tertutup (Gelap)</span>
              <span>Terbuka Penuh</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={actions.toggleProjector}
              className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                state.projectorPower === 'ON'
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-900/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Projector className="w-4 h-4" />
              <span>Proyektor {state.projectorPower}</span>
            </button>

            <button
              type="button"
              onClick={actions.toggleDoor}
              className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                state.doorOpen
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <DoorOpen className="w-4 h-4" />
              <span>Pintu {state.doorOpen ? 'Terbuka' : 'Tertutup'}</span>
            </button>
          </div>

          <div className="text-xs text-slate-400 font-mono-tabular flex items-center justify-between pt-1 border-t border-white/10">
            <span>Sensor Cahaya (BH1750)</span>
            <span className="text-amber-300 font-semibold">{Math.round(state.lux)} Lux</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SensorsPanel({
  state,
  actions,
  history,
  alarmMuted,
}: Pick<PanelProps, 'state' | 'actions' | 'history' | 'alarmMuted'>) {
  const anyAlert = state.smokeSensors.some((s) => s.status === 'ALERT');

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
      {/* Chart.js History */}
      <div className="md:col-span-7 p-3 rounded-xl bg-slate-800/80 border border-white/10">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-200">
            Grafik Riwayat Suhu &amp; Pencahayaan (Real-Time)
          </span>
          <span className="text-[11px] font-mono-tabular text-slate-400">
            {state.temperature.toFixed(1)}°C · {Math.round(state.lux)} Lux
          </span>
        </div>
        <TelemetryChart history={history} />
      </div>

      {/* Smoke & Peripheral Status */}
      <div className="md:col-span-5 p-3 rounded-xl bg-slate-800/80 border border-white/10 flex flex-col justify-between gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-200">
            4 Sensor Asap (MQ-2) &amp; Jaringan
          </span>
          <button
            type="button"
            onClick={actions.toggleAlarmMute}
            className="min-h-[34px] px-2.5 rounded-lg bg-slate-900 text-xs text-slate-300 hover:bg-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            {alarmMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{alarmMuted ? 'Alarm Bisu' : 'Audio Aktif'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {state.smokeSensors.map((s) => {
            const alert = s.status === 'ALERT';
            return (
              <div
                key={s.id}
                className={`p-2 rounded-lg border text-xs ${
                  alert
                    ? 'bg-red-950/70 border-red-500/60 text-red-200'
                    : 'bg-slate-900/70 border-white/5 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between font-medium">
                  <span className="truncate">{s.label}</span>
                  {alert ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                </div>
                <div className="mt-1 font-mono-tabular text-[11px] flex justify-between">
                  <span>{s.status}</span>
                  <span>{s.ppm} ppm</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Wifi className={`w-3.5 h-3.5 ${state.apOnline ? 'text-emerald-400' : 'text-slate-500'}`} />
            <span>AP Plafon: {state.apOnline ? 'ONLINE' : 'OFFLINE'} · CCTV &amp; 4 Speaker</span>
          </div>

          {anyAlert ? (
            <button
              type="button"
              onClick={actions.clearSmokeAlerts}
              className="min-h-[36px] px-3 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Reset Alarm
            </button>
          ) : (
            <button
              type="button"
              onClick={() => actions.triggerSmokeAlert(1)}
              className="min-h-[36px] px-3 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Uji Alarm Asap
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function MqttSimPanel({
  state,
  actions,
  mqttConfig,
  mqttLogs,
}: Pick<PanelProps, 'state' | 'actions' | 'mqttConfig' | 'mqttLogs'>) {
  const [brokerInput, setBrokerInput] = useState(mqttConfig.brokerUrl);
  const [showFirmware, setShowFirmware] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyFirmware = async () => {
    try {
      await navigator.clipboard.writeText(ESP32_FIRMWARE_CODE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
      {/* Virtual Simulation Sandbox */}
      <div className="md:col-span-5 p-3 rounded-xl bg-slate-800/80 border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span>Sandbox Simulasi Virtual</span>
          </span>
          <span className="text-[11px] text-slate-400">Uji Otomatisasi</span>
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Suhu Udara Luar</span>
            <span className="font-mono-tabular text-sky-300">{state.outdoorTemp.toFixed(1)}°C</span>
          </div>
          <input
            type="range"
            min={20}
            max={40}
            step={0.5}
            value={state.outdoorTemp}
            onChange={(e) => actions.setOutdoorTemp(Number(e.target.value))}
            className="iot-slider w-full"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Cahaya Matahari Luar</span>
            <span className="font-mono-tabular text-amber-300">{Math.round(state.outdoorLux)} Lux</span>
          </div>
          <input
            type="range"
            min={0}
            max={1200}
            step={20}
            value={state.outdoorLux}
            onChange={(e) => actions.setOutdoorLux(Number(e.target.value))}
            className="iot-slider w-full"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300">Okupansi Mahasiswa</span>
            <span className="font-mono-tabular text-slate-200">{state.occupantsCount}/24 Orang</span>
          </div>
          <input
            type="range"
            min={0}
            max={24}
            step={1}
            value={state.occupantsCount}
            onChange={(e) => actions.setOccupantsCount(Number(e.target.value))}
            className="iot-slider w-full"
          />
        </div>
      </div>

      {/* MQTT WSS Connection + Live Topic Inspector + ESP32 Firmware */}
      <div className="md:col-span-7 p-3 rounded-xl bg-slate-800/80 border border-white/10 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Radio className={`w-3.5 h-3.5 ${mqttConfig.connected ? 'text-emerald-400' : 'text-slate-400'}`} />
            <span>Koneksi Broker MQTT (WSS) · Retain Enabled</span>
          </div>

          <button
            type="button"
            onClick={() => setShowFirmware((v) => !v)}
            className="min-h-[32px] px-2.5 rounded-lg bg-slate-900 text-sky-300 hover:bg-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>{showFirmware ? 'Lihat Log MQTT' : 'Kode ESP32 C++'}</span>
          </button>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={brokerInput}
            onChange={(e) => setBrokerInput(e.target.value)}
            placeholder="wss://broker.emqx.io:8084/mqtt"
            className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-900 border border-white/10 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-sky-400"
          />
          {mqttConfig.connected ? (
            <button
              type="button"
              onClick={actions.disconnectMqtt}
              className="min-h-[38px] px-3.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Putuskan
            </button>
          ) : (
            <button
              type="button"
              onClick={() => actions.connectMqtt(brokerInput)}
              disabled={mqttConfig.connecting}
              className="min-h-[38px] px-3.5 rounded-lg bg-sky-500 text-slate-950 hover:bg-sky-400 disabled:opacity-50 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {mqttConfig.connecting ? 'Menghubungkan...' : 'Hubungkan'}
            </button>
          )}
        </div>

        {mqttConfig.error && (
          <div className="text-[11px] text-red-300">{mqttConfig.error}</div>
        )}

        {showFirmware ? (
          <div className="relative">
            <button
              type="button"
              onClick={handleCopyFirmware}
              className="absolute top-2 right-2 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 flex items-center gap-1 cursor-pointer border border-white/10"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Tersalin' : 'Salin Kode'}</span>
            </button>
            <pre className="h-32 overflow-auto hud-scroll rounded-lg bg-slate-950 p-2.5 text-[11px] font-mono-tabular text-slate-300 border border-white/5">
              {ESP32_FIRMWARE_CODE}
            </pre>
          </div>
        ) : (
          <div className="h-28 overflow-auto hud-scroll rounded-lg bg-slate-950 p-2 space-y-1 border border-white/5">
            {mqttLogs.length === 0 ? (
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5 h-full justify-center">
                <Wind className="w-3.5 h-3.5" />
                <span>Log topik kelas/ruang_01/... akan muncul saat kontrol diubah</span>
              </div>
            ) : (
              mqttLogs.map((log) => (
                <div
                  key={log.id}
                  className="text-[11px] font-mono-tabular leading-tight flex items-start gap-2"
                >
                  <span className="text-slate-500 shrink-0">{log.timestamp}</span>
                  <span
                    className={`shrink-0 font-semibold ${
                      log.direction === 'PUB'
                        ? 'text-sky-400'
                        : log.direction === 'SUB'
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                    }`}
                  >
                    {log.direction}
                  </span>
                  <span className="text-slate-300 break-all">
                    {log.topic} {log.payload}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const TEAM_MEMBERS = [
  'Muh. Anugrah Nasir',
  'Muh. Dzaki Ibrahim',
  'Orhyzae Alifah Tamsur',
  'Andit Aziz Saputra',
  'L.M Juliansyah Rezha A.',
];

export function InfoPanel() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
      {/* Identitas Ruang Kelas & Proyek */}
      <div className="md:col-span-6 p-3.5 rounded-xl bg-slate-800/80 border border-white/10 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-400">
            <Info className="w-4 h-4 shrink-0" />
            <span>Informasi Aplikasi &amp; Ruang Kelas</span>
          </div>
          <h2 className="font-display text-base md:text-lg font-bold text-slate-50 leading-snug">
            Ruang Kelas TEKNOLOGI NAVIGASI UDARA XV
          </h2>
          <p className="text-xs text-slate-300 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>TNU XV · Politeknik Penerbangan Makassar</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-white/10 text-xs">
          <div className="p-2.5 rounded-lg bg-slate-900/75 border border-white/5">
            <div className="text-[11px] text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3 text-sky-400" />
              <span>Dibuat</span>
            </div>
            <div className="font-semibold text-slate-100 mt-1">
              2 Desember 2026
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-900/75 border border-white/5">
            <div className="text-[11px] text-slate-400 flex items-center gap-1">
              <Users className="w-3 h-3 text-sky-400" />
              <span>Tim Pengembang</span>
            </div>
            <div className="font-semibold text-slate-100 mt-1">
              Kelompok 3
            </div>
          </div>

          <div className="col-span-2 p-2.5 rounded-lg bg-slate-900/75 border border-white/5">
            <div className="text-[11px] text-slate-400 flex items-center gap-1">
              <GraduationCap className="w-3.5 h-3.5 text-sky-400" />
              <span>Dosen Pembimbing</span>
            </div>
            <div className="font-semibold text-slate-100 mt-1">
              Ucok, S.Kom., MT
            </div>
          </div>
        </div>
      </div>

      {/* Daftar Anggota Kelompok 3 */}
      <div className="md:col-span-6 p-3.5 rounded-xl bg-slate-800/80 border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-sky-400" />
            <span>Anggota Tim Pengembang · Kelompok 3</span>
          </span>
          <span className="text-[11px] font-mono-tabular text-slate-400">
            5 Orang
          </span>
        </div>

        <ol className="space-y-1.5">
          {TEAM_MEMBERS.map((name, idx) => (
            <li
              key={name}
              className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-white/5 text-xs text-slate-100"
            >
              <span className="w-5 h-5 rounded-md bg-sky-500/15 text-sky-300 font-mono-tabular font-semibold text-[11px] flex items-center justify-center shrink-0">
                {idx + 1}
              </span>
              <span className="font-medium">{name}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

