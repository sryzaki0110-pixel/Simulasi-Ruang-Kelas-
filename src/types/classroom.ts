export type AcMode = 'COOL' | 'DRY' | 'FAN';
export type AcFanSpeed = 'AUTO' | 'LOW' | 'MED' | 'HIGH';
export type PowerState = 'ON' | 'OFF';
export type LampScene = 'ALL_ON' | 'PRESENTATION' | 'ALL_OFF' | 'CUSTOM';
export type SmokeStatus = 'NORMAL' | 'ALERT';
export type CameraPreset = 'overview' | 'front' | 'ceiling' | 'student';
export type ControlTab = 'climate' | 'lighting' | 'sensors' | 'mqtt' | 'info';

export interface AcUnitState {
  id: 1 | 2;
  name: string;
  power: PowerState;
  temp: number; // 16 - 30 °C
  mode: AcMode;
  fan: AcFanSpeed;
}

export interface SmokeSensorState {
  id: 1 | 2 | 3 | 4;
  label: string;
  status: SmokeStatus;
  ppm: number;
}

export interface TelemetryPoint {
  time: string;
  temp: number;
  humidity: number;
  lux: number;
}

export interface MqttLogEntry {
  id: string;
  timestamp: string;
  direction: 'PUB' | 'SUB' | 'SYS';
  topic: string;
  payload: string;
  retained?: boolean;
}

export interface MqttConfig {
  brokerUrl: string;
  clientId: string;
  connected: boolean;
  connecting: boolean;
  error: string | null;
}

export interface ClassroomState {
  // Actuators
  acUnits: [AcUnitState, AcUnitState];
  lamps: boolean[]; // 9 Tube Lamps: 0-2 Front, 3-5 Mid, 6-8 Back
  lampScene: LampScene;
  projectorPower: PowerState;
  doorOpen: boolean;
  blindOpenPercent: number; // 0 (closed) - 100 (fully open)

  // Environmental sensors (real-time simulated or from MQTT)
  temperature: number; // °C
  humidity: number; // %
  lux: number; // Lux
  smokeSensors: [
    SmokeSensorState,
    SmokeSensorState,
    SmokeSensorState,
    SmokeSensorState,
  ];
  apOnline: boolean;

  // Automation modes
  autoClimate: boolean; // Auto ON > 27°C, Eco < 21°C
  autoLighting: boolean; // Auto step-on < 300 Lux

  // Virtual Simulation Sandbox inputs
  outdoorTemp: number; // 20 - 40 °C
  outdoorLux: number; // 0 - 1200 Lux
  occupantsCount: number; // 0 - 24 students

  // 3D Visualization options
  heatmapVisible: boolean;
  cameraPreset: CameraPreset;
  selectedDeviceLabel: string | null;
}

export const INITIAL_CLASSROOM_STATE: ClassroomState = {
  acUnits: [
    {
      id: 1,
      name: 'AC 1 (Depan Kanan)',
      power: 'ON',
      temp: 22,
      mode: 'COOL',
      fan: 'AUTO',
    },
    {
      id: 2,
      name: 'AC 2 (Belakang Kanan)',
      power: 'ON',
      temp: 23,
      mode: 'COOL',
      fan: 'AUTO',
    },
  ],
  lamps: [true, true, true, true, true, true, true, true, true],
  lampScene: 'ALL_ON',
  projectorPower: 'ON',
  doorOpen: false,
  blindOpenPercent: 35,
  temperature: 24.4,
  humidity: 57,
  lux: 465,
  smokeSensors: [
    { id: 1, label: 'Asap 1 (Depan Kiri)', status: 'NORMAL', ppm: 18 },
    { id: 2, label: 'Asap 2 (Depan Kanan)', status: 'NORMAL', ppm: 16 },
    { id: 3, label: 'Asap 3 (Belakang Kiri)', status: 'NORMAL', ppm: 19 },
    { id: 4, label: 'Asap 4 (Belakang Kanan)', status: 'NORMAL', ppm: 17 },
  ],
  apOnline: true,
  autoClimate: false,
  autoLighting: false,
  outdoorTemp: 31.5,
  outdoorLux: 680,
  occupantsCount: 18,
  heatmapVisible: false,
  cameraPreset: 'overview',
  selectedDeviceLabel: null,
};
