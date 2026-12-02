import mqtt, { MqttClient } from 'mqtt';
import type { AcUnitState, LampScene, PowerState } from '../types/classroom';

export const MQTT_TOPICS = {
  AC_SET: (id: 1 | 2) => `kelas/ruang_01/ac/${id}/set`,
  AC_STATE: (id: 1 | 2) => `kelas/ruang_01/ac/${id}/state`,
  LAMP_SET: (id: number) => `kelas/ruang_01/lamp/${id}/set`,
  LAMP_ALL_SET: 'kelas/ruang_01/lamp/all/set',
  LAMP_STATE: (id: number) => `kelas/ruang_01/lamp/${id}/state`,
  ENV_TEMP: 'kelas/ruang_01/env/temperature/telemetry',
  ENV_LIGHT: 'kelas/ruang_01/env/light/telemetry',
  ENV_AUTO_SET: 'kelas/ruang_01/env/automation/set',
  PROJECTOR_SET: 'kelas/ruang_01/projector/1/set',
  PROJECTOR_STATE: 'kelas/ruang_01/projector/1/state',
  SMOKE_TELEMETRY: (id: 1 | 2 | 3 | 4) => `kelas/ruang_01/smoke/${id}/telemetry`,
  WILDCARD: 'kelas/ruang_01/#',
};

export interface MqttHandlers {
  onConnect: () => void;
  onDisconnect: () => void;
  onError: (msg: string) => void;
  onMessage: (topic: string, payload: string, retained: boolean) => void;
}

class ClassroomMqttService {
  private client: MqttClient | null = null;
  private handlers: MqttHandlers | null = null;

  connect(brokerUrl: string, clientId: string, handlers: MqttHandlers) {
    this.disconnect();
    this.handlers = handlers;

    try {
      this.client = mqtt.connect(brokerUrl, {
        clientId,
        clean: true,
        connectTimeout: 6000,
        reconnectPeriod: 0,
      });

      this.client.on('connect', () => {
        this.client?.subscribe(MQTT_TOPICS.WILDCARD, { qos: 0 }, (err) => {
          if (err) {
            this.handlers?.onError(`Subscribe gagal: ${err.message}`);
          }
        });
        this.handlers?.onConnect();
      });

      this.client.on('message', (topic, message, packet) => {
        this.handlers?.onMessage(
          topic,
          message.toString(),
          Boolean(packet?.retain),
        );
      });

      this.client.on('error', (err) => {
        this.handlers?.onError(err?.message || 'Koneksi MQTT gagal');
      });

      this.client.on('close', () => {
        this.handlers?.onDisconnect();
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'URL broker MQTT tidak valid';
      this.handlers?.onError(msg);
    }
  }

  disconnect() {
    if (this.client) {
      try {
        this.client.removeAllListeners();
        this.client.end(true);
      } catch {
        // ignore cleanup errors
      }
      this.client = null;
    }
  }

  isConnected(): boolean {
    return Boolean(this.client?.connected);
  }

  publish(
    topic: string,
    payloadObj: Record<string, unknown>,
    retain = true,
  ): string {
    const json = JSON.stringify(payloadObj);
    if (this.client?.connected) {
      this.client.publish(topic, json, { qos: 0, retain });
    }
    return json;
  }

  publishAcSet(ac: AcUnitState): { topic: string; payload: string } {
    const topic = MQTT_TOPICS.AC_SET(ac.id);
    const payload = this.publish(
      topic,
      {
        power: ac.power,
        temp: ac.temp,
        mode: ac.mode,
        fan: ac.fan,
      },
      true,
    );
    return { topic, payload };
  }

  publishLampSingle(
    index: number,
    on: boolean,
  ): { topic: string; payload: string } {
    const topic = MQTT_TOPICS.LAMP_SET(index + 1);
    const payload = this.publish(topic, { power: on ? 'ON' : 'OFF' }, true);
    return { topic, payload };
  }

  publishLampScene(
    scene: LampScene,
    power: PowerState,
  ): { topic: string; payload: string } {
    const topic = MQTT_TOPICS.LAMP_ALL_SET;
    const payload = this.publish(topic, { power, scene }, true);
    return { topic, payload };
  }

  publishProjector(power: PowerState): { topic: string; payload: string } {
    const topic = MQTT_TOPICS.PROJECTOR_SET;
    const payload = this.publish(topic, { power }, true);
    return { topic, payload };
  }

  publishAutomation(
    autoClimate: boolean,
    autoLighting: boolean,
  ): { topic: string; payload: string } {
    const topic = MQTT_TOPICS.ENV_AUTO_SET;
    const payload = this.publish(
      topic,
      {
        auto_ac_active: autoClimate,
        auto_lamp_active: autoLighting,
      },
      true,
    );
    return { topic, payload };
  }
}

export const mqttService = new ClassroomMqttService();
