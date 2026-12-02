import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AirVent,
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronUp,
  Flame,
  Info,
  Lightbulb,
  Radio,
  Thermometer,
} from 'lucide-react';
import {
  ClimatePanel,
  InfoPanel,
  LightingPanel,
  MqttSimPanel,
  SensorsPanel,
  type ClassroomActions,
} from './components/ControlPanels';
import { MobileBottomSheet } from './components/MobileBottomSheet';
import { ObjectInspectorCard } from './components/ObjectInspectorCard';
import { smokeAudioAlarm } from './services/audioAlarm';
import { MQTT_TOPICS, mqttService } from './services/mqttService';
import {
  ClassroomSceneEngine,
  type SceneDeviceAction,
} from './three/ClassroomSceneEngine';
import {
  INITIAL_CLASSROOM_STATE,
  type AcFanSpeed,
  type AcMode,
  type CameraPreset,
  type ClassroomState,
  type ControlTab,
  type LampScene,
  type MqttConfig,
  type MqttLogEntry,
  type TelemetryPoint,
} from './types/classroom';

function formatClock(date = new Date()): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function App() {
  const [state, setState] = useState<ClassroomState>(INITIAL_CLASSROOM_STATE);
  const [activeTab, setActiveTab] = useState<ControlTab>('climate');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [alarmMuted, setAlarmMuted] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const [inspectedAction, setInspectedAction] = useState<SceneDeviceAction | null>(null);

  const [history, setHistory] = useState<TelemetryPoint[]>(() => {
    const now = Date.now();
    return Array.from({ length: 12 }, (_, idx) => {
      const t = new Date(now - (11 - idx) * 3000);
      return {
        time: formatClock(t),
        temp: 24.8 - idx * 0.04,
        humidity: 58 - (idx % 3),
        lux: 455 + ((idx * 7) % 18),
      };
    });
  });

  const [mqttConfig, setMqttConfig] = useState<MqttConfig>({
    brokerUrl: 'wss://broker.emqx.io:8084/mqtt',
    clientId: `twin_ruang01_${Math.random().toString(16).slice(2, 8)}`,
    connected: false,
    connecting: false,
    error: null,
  });

  const [mqttLogs, setMqttLogs] = useState<MqttLogEntry[]>([]);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ClassroomSceneEngine | null>(null);
  const stateRef = useRef<ClassroomState>(state);
  stateRef.current = state;

  const appendMqttLog = useCallback(
    (
      direction: 'PUB' | 'SUB' | 'SYS',
      topic: string,
      payload: string,
      retained = false,
    ) => {
      setMqttLogs((prev) => [
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          timestamp: formatClock(),
          direction,
          topic,
          payload,
          retained,
        },
        ...prev.slice(0, 39),
      ]);
    },
    [],
  );

  // Actions Dispatcher
  const actions: ClassroomActions = useMemo(
    () => ({
      toggleAcPower: (id) => {
        setState((prev) => {
          const acUnits = prev.acUnits.map((ac) =>
            ac.id === id
              ? { ...ac, power: ac.power === 'ON' ? ('OFF' as const) : ('ON' as const) }
              : ac,
          ) as ClassroomState['acUnits'];
          const updated = acUnits.find((a) => a.id === id)!;
          const { topic, payload } = mqttService.publishAcSet(updated);
          appendMqttLog('PUB', topic, payload, true);
          return { ...prev, acUnits, selectedDeviceLabel: `${updated.name} (${updated.power})` };
        });
      },

      stepAcTemp: (id, delta) => {
        setState((prev) => {
          const acUnits = prev.acUnits.map((ac) => {
            if (ac.id !== id) return ac;
            const nextTemp = Math.max(16, Math.min(30, ac.temp + delta));
            return { ...ac, temp: nextTemp };
          }) as ClassroomState['acUnits'];
          const updated = acUnits.find((a) => a.id === id)!;
          const { topic, payload } = mqttService.publishAcSet(updated);
          appendMqttLog('PUB', topic, payload, true);
          return { ...prev, acUnits };
        });
      },

      setAcMode: (id, mode: AcMode) => {
        setState((prev) => {
          const acUnits = prev.acUnits.map((ac) =>
            ac.id === id ? { ...ac, mode } : ac,
          ) as ClassroomState['acUnits'];
          const updated = acUnits.find((a) => a.id === id)!;
          const { topic, payload } = mqttService.publishAcSet(updated);
          appendMqttLog('PUB', topic, payload, true);
          return { ...prev, acUnits };
        });
      },

      setAcFan: (id, fan: AcFanSpeed) => {
        setState((prev) => {
          const acUnits = prev.acUnits.map((ac) =>
            ac.id === id ? { ...ac, fan } : ac,
          ) as ClassroomState['acUnits'];
          const updated = acUnits.find((a) => a.id === id)!;
          const { topic, payload } = mqttService.publishAcSet(updated);
          appendMqttLog('PUB', topic, payload, true);
          return { ...prev, acUnits };
        });
      },

      toggleAutoClimate: () => {
        setState((prev) => {
          const next = !prev.autoClimate;
          const { topic, payload } = mqttService.publishAutomation(next, prev.autoLighting);
          appendMqttLog('PUB', topic, payload, true);
          return { ...prev, autoClimate: next };
        });
      },

      toggleHeatmap: () => {
        setState((prev) => ({ ...prev, heatmapVisible: !prev.heatmapVisible }));
      },

      toggleLamp: (index) => {
        setState((prev) => {
          const lamps = [...prev.lamps];
          lamps[index] = !lamps[index];
          const { topic, payload } = mqttService.publishLampSingle(index, lamps[index]);
          appendMqttLog('PUB', topic, payload, true);
          return {
            ...prev,
            lamps,
            lampScene: 'CUSTOM',
            selectedDeviceLabel: `Lampu TL ${index + 1} (${lamps[index] ? 'ON' : 'OFF'})`,
          };
        });
      },

      toggleLampRow: (rowIdx) => {
        setState((prev) => {
          const start = rowIdx * 3;
          const rowAllOn =
            prev.lamps[start] && prev.lamps[start + 1] && prev.lamps[start + 2];
          const target = !rowAllOn;
          const lamps = [...prev.lamps];
          for (let i = start; i < start + 3; i++) {
            lamps[i] = target;
            const { topic, payload } = mqttService.publishLampSingle(i, target);
            appendMqttLog('PUB', topic, payload, true);
          }
          return { ...prev, lamps, lampScene: 'CUSTOM' };
        });
      },

      applyLampScene: (scene) => {
        setState((prev) => {
          let lamps: boolean[];
          let projectorPower = prev.projectorPower;
          if (scene === 'ALL_ON') {
            lamps = Array(9).fill(true);
          } else if (scene === 'PRESENTATION') {
            lamps = [false, false, false, true, true, true, true, true, true];
            projectorPower = 'ON';
          } else {
            lamps = Array(9).fill(false);
          }
          const { topic, payload } = mqttService.publishLampScene(
            scene,
            scene === 'ALL_OFF' ? 'OFF' : 'ON',
          );
          appendMqttLog('PUB', topic, payload, true);
          return { ...prev, lamps, lampScene: scene, projectorPower };
        });
      },

      toggleAutoLighting: () => {
        setState((prev) => {
          const next = !prev.autoLighting;
          const { topic, payload } = mqttService.publishAutomation(prev.autoClimate, next);
          appendMqttLog('PUB', topic, payload, true);
          return { ...prev, autoLighting: next };
        });
      },

      toggleProjector: () => {
        setState((prev) => {
          const projectorPower = prev.projectorPower === 'ON' ? ('OFF' as const) : ('ON' as const);
          const { topic, payload } = mqttService.publishProjector(projectorPower);
          appendMqttLog('PUB', topic, payload, true);
          return {
            ...prev,
            projectorPower,
            selectedDeviceLabel: `Proyektor Acer (${projectorPower})`,
          };
        });
      },

      toggleDoor: () => {
        setState((prev) => ({
          ...prev,
          doorOpen: !prev.doorOpen,
          selectedDeviceLabel: `Pintu Utama (${!prev.doorOpen ? 'Terbuka' : 'Tertutup'})`,
        }));
      },

      setBlinds: (percent) => {
        setState((prev) => ({ ...prev, blindOpenPercent: percent }));
      },

      setOutdoorTemp: (val) => setState((prev) => ({ ...prev, outdoorTemp: val })),
      setOutdoorLux: (val) => setState((prev) => ({ ...prev, outdoorLux: val })),
      setOccupantsCount: (val) => setState((prev) => ({ ...prev, occupantsCount: val })),

      triggerSmokeAlert: (sensorId = 1) => {
        setState((prev) => {
          const smokeSensors = prev.smokeSensors.map((s) =>
            s.id === sensorId ? { ...s, status: 'ALERT' as const, ppm: 365 } : s,
          ) as ClassroomState['smokeSensors'];
          const payload = mqttService.publish(
            MQTT_TOPICS.SMOKE_TELEMETRY(sensorId),
            { status: 'ALERT', ppm: 365 },
            true,
          );
          appendMqttLog('PUB', MQTT_TOPICS.SMOKE_TELEMETRY(sensorId), payload, true);
          return { ...prev, smokeSensors };
        });
      },

      clearSmokeAlerts: () => {
        smokeAudioAlarm.stop();
        setState((prev) => {
          const smokeSensors = prev.smokeSensors.map((s) => ({
            ...s,
            status: 'NORMAL' as const,
            ppm: 16 + s.id,
          })) as ClassroomState['smokeSensors'];
          return { ...prev, smokeSensors };
        });
      },

      toggleAlarmMute: () => {
        setAlarmMuted((prev) => {
          const next = !prev;
          smokeAudioAlarm.setMuted(next);
          return next;
        });
      },

      connectMqtt: (brokerUrl) => {
        setMqttConfig((prev) => ({
          ...prev,
          brokerUrl,
          connecting: true,
          error: null,
        }));
        mqttService.connect(brokerUrl, mqttConfig.clientId, {
          onConnect: () => {
            setMqttConfig((prev) => ({
              ...prev,
              connected: true,
              connecting: false,
              error: null,
            }));
            appendMqttLog('SYS', brokerUrl, 'Terhubung ke broker MQTT (WSS)');
          },
          onDisconnect: () => {
            setMqttConfig((prev) => ({
              ...prev,
              connected: false,
              connecting: false,
            }));
          },
          onError: (msg) => {
            setMqttConfig((prev) => ({
              ...prev,
              connected: false,
              connecting: false,
              error: msg,
            }));
          },
          onMessage: (topic, payloadStr, retained) => {
            appendMqttLog('SUB', topic, payloadStr, retained);
            try {
              const data = JSON.parse(payloadStr) as Record<string, unknown>;
              if (topic === MQTT_TOPICS.ENV_TEMP || topic === MQTT_TOPICS.ENV_LIGHT) {
                setState((prev) => ({
                  ...prev,
                  temperature:
                    typeof data.temp_celsius === 'number'
                      ? data.temp_celsius
                      : prev.temperature,
                  humidity:
                    typeof data.humidity_percent === 'number'
                      ? data.humidity_percent
                      : prev.humidity,
                  lux: typeof data.lux === 'number' ? data.lux : prev.lux,
                }));
              }
            } catch {
              // ignore non-JSON payloads
            }
          },
        });
      },

      disconnectMqtt: () => {
        mqttService.disconnect();
        setMqttConfig((prev) => ({
          ...prev,
          connected: false,
          connecting: false,
        }));
        appendMqttLog('SYS', 'MQTT', 'Koneksi broker diputus');
      },
    }),
    [appendMqttLog, mqttConfig.clientId],
  );

  // Handle direct 3D object clicks/taps
  const handleSceneDeviceAction = useCallback(
    (action: SceneDeviceAction) => {
      setInspectedAction(action);
      if (action.type === 'ac') {
        actions.toggleAcPower(action.id);
      } else if (action.type === 'lamp') {
        actions.toggleLamp(action.index);
      } else if (action.type === 'projector') {
        actions.toggleProjector();
      } else if (action.type === 'door') {
        actions.toggleDoor();
      } else if (action.type === 'blinds') {
        setState((prev) => ({
          ...prev,
          blindOpenPercent: prev.blindOpenPercent > 50 ? 15 : 85,
        }));
      }
    },
    [actions],
  );

  // Mount Three.js engine once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new ClassroomSceneEngine(mountEl, stateRef.current, {
      onDeviceAction: handleSceneDeviceAction,
      onContextLost: () => setWebglLost(true),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
      mqttService.disconnect();
      smokeAudioAlarm.stop();
    };
  }, [handleSceneDeviceAction]);

  // Sync React state -> Three.js engine
  useEffect(() => {
    engineRef.current?.updateState(state);
  }, [state]);

  // Keyboard shortcut 'H' to toggle desktop bottom dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        setDockCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Smoke Audio Alarm sync
  useEffect(() => {
    const anyAlert = state.smokeSensors.some((s) => s.status === 'ALERT');
    if (anyAlert && !alarmMuted) {
      smokeAudioAlarm.start();
    } else {
      smokeAudioAlarm.stop();
    }
  }, [state.smokeSensors, alarmMuted]);

  // Real-time thermodynamic + Lux physics + Auto-Climate / Auto-Lighting simulation loop (1s)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((prev) => {
        // 1. Target equilibrium temperature based on AC, outdoor temp, and occupants
        const activeAcs = prev.acUnits.filter((a) => a.power === 'ON');
        let targetTemp = prev.outdoorTemp - 1.5 + prev.occupantsCount * 0.14;
        if (prev.doorOpen) {
          targetTemp += (prev.outdoorTemp - targetTemp) * 0.28;
        }
        if (activeAcs.length > 0) {
          const avgSetTemp =
            activeAcs.reduce((acc, a) => acc + a.temp, 0) / activeAcs.length;
          const coolingCapacity = activeAcs.length === 2 ? 0.84 : 0.62;
          targetTemp =
            avgSetTemp * coolingCapacity + targetTemp * (1 - coolingCapacity);
        }

        const nextTemp = Number(
          (prev.temperature + (targetTemp - prev.temperature) * 0.14).toFixed(1),
        );
        const nextHumidity = Math.round(
          Math.max(
            42,
            Math.min(
              76,
              56 + (nextTemp - 24) * 1.4 - activeAcs.length * 2.5,
            ),
          ),
        );

        // 2. Lux calculation: natural daylight through 4 windows/blinds + 9 Tube Lamps
        const activeLampsCount = prev.lamps.filter(Boolean).length;
        const daylightLux =
          prev.outdoorLux * (0.08 + (prev.blindOpenPercent / 100) * 0.42);
        const artificialLux = activeLampsCount * 38;
        const nextLux = Math.round(daylightLux + artificialLux);

        // 3. Automation rules (PRD 5.1 & 5.2)
        let acUnits = prev.acUnits;
        if (prev.autoClimate) {
          if (nextTemp > 27.0) {
            acUnits = prev.acUnits.map((a) => ({
              ...a,
              power: 'ON' as const,
              temp: 22,
              mode: 'COOL' as const,
            })) as ClassroomState['acUnits'];
          } else if (nextTemp < 21.0) {
            acUnits = prev.acUnits.map((a) => ({
              ...a,
              power: 'ON' as const,
              temp: Math.max(a.temp, 25),
              fan: 'LOW' as const,
            })) as ClassroomState['acUnits'];
          }
        }

        let lamps = prev.lamps;
        let lampScene = prev.lampScene;
        if (prev.autoLighting && nextLux < 300 && activeLampsCount < 9) {
          // Step-on lamps when natural light drops below 300 Lux
          const idxOff = lamps.findIndex((on) => !on);
          if (idxOff !== -1) {
            lamps = [...lamps];
            // Turn on row-wise (3 at a time)
            const rowStart = Math.floor(idxOff / 3) * 3;
            lamps[rowStart] = true;
            lamps[rowStart + 1] = true;
            lamps[rowStart + 2] = true;
            lampScene = lamps.every(Boolean) ? 'ALL_ON' : 'CUSTOM';
          }
        }

        return {
          ...prev,
          temperature: nextTemp,
          humidity: nextHumidity,
          lux: nextLux,
          acUnits,
          lamps,
          lampScene,
        };
      });

      setHistory((prevHist) => {
        const s = stateRef.current;
        const point: TelemetryPoint = {
          time: formatClock(),
          temp: s.temperature,
          humidity: s.humidity,
          lux: s.lux,
        };
        return [...prevHist.slice(-23), point];
      });
    }, 1500);

    return () => window.clearInterval(timer);
  }, []);

  const selectCameraPreset = (preset: CameraPreset) => {
    setState((prev) => ({ ...prev, cameraPreset: preset }));
    engineRef.current?.focusCameraPreset(preset);
  };

  const anySmokeAlert = state.smokeSensors.some((s) => s.status === 'ALERT');
  const activeLampCount = state.lamps.filter(Boolean).length;

  const cameraButtons: { id: CameraPreset; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'front', label: 'Depan' },
    { id: 'ceiling', label: 'Plafon' },
    { id: 'student', label: 'Mahasiswa' },
  ];

  const cycleMobileCamera = () => {
    const order: CameraPreset[] = ['overview', 'front', 'ceiling', 'student'];
    const idx = order.indexOf(state.cameraPreset);
    selectCameraPreset(order[(idx + 1) % order.length]);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 select-none">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {webglLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950 text-slate-200 p-6 text-center">
          <div className="max-w-sm space-y-2">
            <h2 className="text-lg font-display font-semibold">
              Konteks WebGL Terhenti
            </h2>
            <p className="text-sm text-slate-400">
              Muat ulang halaman untuk mengaktifkan kembali tampilan 3D ruang kelas.
            </p>
          </div>
        </div>
      )}

      {/* TOP BAR - Mobile Compact Strip (<= 52px) & Desktop Header */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 p-2 md:p-4 flex justify-center">
        <div className="pointer-events-auto w-full max-w-6xl bg-slate-900/92 border border-white/10 rounded-xl px-3 py-2 md:px-4 md:py-2.5 flex items-center justify-between gap-3 md:gap-6">
          {/* Brand Title */}
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="font-display font-semibold text-sm md:text-base text-slate-50 whitespace-nowrap shrink-0">
              Ruang Kelas TNU XV
            </h1>
            <span className="hidden lg:inline text-xs text-slate-400 whitespace-nowrap">
              Politeknik Penerbangan Makassar · 24 Kursi (6×4)
            </span>
          </div>

          {/* Live Sensor Telemetry (Tabular Numerals, Zero-Pill Metadata) */}
          <div className="flex items-center gap-2.5 md:gap-4 text-xs font-mono-tabular whitespace-nowrap">
            <span className="text-sky-300 font-semibold">
              {state.temperature.toFixed(1)}°C
            </span>
            <span className="text-slate-500 hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-300 hidden sm:inline">
              {Math.round(state.humidity)}% RH
            </span>
            <span className="text-slate-500" aria-hidden="true">
              ·
            </span>
            <span className="text-amber-300 font-semibold">
              {Math.round(state.lux)} Lux
            </span>
            <span className="text-slate-500" aria-hidden="true">
              ·
            </span>
            <span
              className={`font-semibold flex items-center gap-1 ${
                anySmokeAlert ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {anySmokeAlert && <AlertTriangle className="w-3.5 h-3.5" />}
              <span>{anySmokeAlert ? 'ASAP!' : 'AMAN'}</span>
            </span>
          </div>

          {/* Desktop Camera Presets & Heatmap Toggle */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-0.5 bg-slate-800 rounded-lg">
              {cameraButtons.map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => selectCameraPreset(cam.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    state.cameraPreset === cam.id
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={actions.toggleHeatmap}
              title="Thermal Heatmap Overlay"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                state.heatmapVisible
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Heatmap</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('info');
                setDockCollapsed(false);
              }}
              title="Informasi Ruang Kelas & Tim Pengembang"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'info' && !dockCollapsed
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Info className="w-3.5 h-3.5" />
              <span>Info</span>
            </button>
          </div>

          {/* Mobile Camera Cycler */}
          <button
            type="button"
            onClick={cycleMobileCamera}
            aria-label="Ganti sudut kamera"
            className="md:hidden min-h-[36px] px-2.5 rounded-lg bg-slate-800 text-xs text-slate-200 flex items-center gap-1 shrink-0"
          >
            <Camera className="w-3.5 h-3.5 text-sky-400" />
            <span className="capitalize">{state.cameraPreset}</span>
          </button>
        </div>
      </header>

      {/* Thermal Heatmap Legend (when enabled) */}
      {state.heatmapVisible && (
        <div className="pointer-events-none fixed top-16 right-3 md:right-6 z-20 bg-slate-900/92 border border-white/10 rounded-lg px-3 py-2 text-[11px] text-slate-200">
          <div className="font-semibold mb-1">Peta Suhu Termal</div>
          <div className="w-32 h-2 rounded bg-gradient-to-r from-sky-500 via-emerald-400 to-red-500" />
          <div className="flex justify-between font-mono-tabular text-[10px] text-slate-400 mt-1">
            <span>16°C</span>
            <span>26°C</span>
            <span>36°C</span>
          </div>
        </div>
      )}

      {/* Object Detail & Reference Photo Inspector (when any 3D object is clicked) */}
      {inspectedAction && (
        <ObjectInspectorCard
          action={inspectedAction}
          state={state}
          actions={actions}
          onClose={() => setInspectedAction(null)}
        />
      )}

      {/* DESKTOP COLLAPSIBLE BOTTOM CONTROL DOCK */}
      <div className="hidden md:flex fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex-col items-center w-[94vw] max-w-[960px] pointer-events-none">
        {/* Collapse/Expand Toggle Attached to Top of Dock */}
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 px-3.5 py-1 rounded-t-lg rounded-b-md bg-slate-900/95 border border-white/12 text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-sky-400" />
              <span>Buka Kontrol (H)</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-sky-400" />
              <span>Sembunyikan Panel (H)</span>
            </>
          )}
        </button>

        <div
          className={`pointer-events-auto w-full bg-slate-900/94 border border-white/12 rounded-2xl overflow-hidden transition-all duration-200 ${
            dockCollapsed
              ? 'translate-y-[120%] opacity-0 pointer-events-none max-h-0 border-0'
              : 'translate-y-0 opacity-100 max-h-[380px]'
          }`}
        >
          {/* Dock Tab Bar */}
          <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 bg-slate-950/40">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'climate', label: 'AC & Iklim', icon: AirVent },
                  { id: 'lighting', label: `Pencahayaan (${activeLampCount}/9)`, icon: Lightbulb },
                  { id: 'sensors', label: 'Sensor & Grafik', icon: Thermometer },
                  { id: 'mqtt', label: 'Simulasi & MQTT', icon: Radio },
                  { id: 'info', label: 'Informasi', icon: Info },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] text-slate-400 whitespace-nowrap">
              {mqttConfig.connected ? 'MQTT WSS Terhubung' : 'Mode Simulasi Virtual'} · Klik objek 3D untuk kontrol langsung
            </div>
          </div>

          {/* Tab Content */}
          <div className="p-3.5 max-h-[310px] overflow-y-auto hud-scroll">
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
        </div>
      </div>

      {/* MOBILE WEB CONTROLLER (Handphone Bottom-Sheet Drawer) */}
      <MobileBottomSheet
        state={state}
        actions={actions}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        history={history}
        mqttConfig={mqttConfig}
        mqttLogs={mqttLogs}
        alarmMuted={alarmMuted}
      />
    </div>
  );
}
