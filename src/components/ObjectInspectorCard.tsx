import { Minus, Plus, Power, X } from 'lucide-react';
import type { ClassroomActions } from './ControlPanels';
import { getObjectDetailInfo } from '../data/objectCatalog';
import type { SceneDeviceAction } from '../three/ClassroomSceneEngine';
import type { ClassroomState } from '../types/classroom';

interface ObjectInspectorCardProps {
  action: SceneDeviceAction;
  state: ClassroomState;
  actions: ClassroomActions;
  onClose: () => void;
}

export function ObjectInspectorCard({
  action,
  state,
  actions,
  onClose,
}: ObjectInspectorCardProps) {
  const info = getObjectDetailInfo(action, state);

  const toneClasses =
    info.statusTone === 'active'
      ? 'bg-sky-500/20 text-sky-300 border-sky-400/30'
      : info.statusTone === 'warn'
        ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
        : info.statusTone === 'off'
          ? 'bg-slate-800 text-slate-400 border-white/10'
          : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30';

  return (
    <aside
      aria-label={`Detail ${info.title}`}
      className="fixed top-14 left-2 right-2 md:top-18 md:left-4 md:right-auto md:w-[348px] z-40 bg-slate-900/95 border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[68vh] md:max-h-[76vh]"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-white/10 flex items-start justify-between gap-2 bg-slate-950/50 shrink-0">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-sky-400 truncate">
            {info.category}
          </div>
          <h3 className="font-display text-sm font-bold text-slate-50 leading-snug">
            {info.title}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup detail objek"
          className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="p-3.5 space-y-3 overflow-y-auto hud-scroll">
        {/* Reference Photo */}
        <div className="rounded-xl overflow-hidden bg-slate-950 border border-white/10">
          <img
            src={info.imageUrl}
            alt={info.title}
            className="w-full h-44 object-contain bg-slate-950"
          />
          {info.secondaryImageUrl && (
            <div className="border-t border-white/10 p-2 bg-slate-900/80 flex items-center gap-2.5">
              <img
                src={info.secondaryImageUrl}
                alt={info.secondaryCaption ?? info.title}
                className="w-16 h-12 rounded-md object-cover bg-slate-950 shrink-0 border border-white/10"
              />
              <span className="text-[11px] text-slate-300 leading-tight">
                {info.secondaryCaption}
              </span>
            </div>
          )}
        </div>

        {/* Status Bar */}
        <div
          className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono-tabular font-semibold flex items-center justify-between ${toneClasses}`}
        >
          <span>Status</span>
          <span>{info.statusText}</span>
        </div>

        {/* Description */}
        <p className="text-xs text-slate-300 leading-relaxed">{info.description}</p>

        {/* Technical Specs */}
        <div className="space-y-1 pt-2 border-t border-white/10">
          {info.specs.map((sp) => (
            <div
              key={sp.label}
              className="flex items-center justify-between gap-3 text-[11px] py-0.5"
            >
              <span className="text-slate-400 shrink-0">{sp.label}</span>
              <span className="text-slate-100 font-medium text-right truncate">
                {sp.value}
              </span>
            </div>
          ))}
        </div>

        {/* Contextual Direct Controls inside Inspector */}
        {action.type === 'ac' && (
          <div className="pt-2 border-t border-white/10 flex items-center gap-2">
            <button
              type="button"
              onClick={() => actions.toggleAcPower(action.id)}
              className="flex-1 min-h-[40px] px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" />
              <span>Toggle AC {action.id}</span>
            </button>
            <button
              type="button"
              onClick={() => actions.stepAcTemp(action.id, -1)}
              aria-label="Turunkan suhu"
              className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => actions.stepAcTemp(action.id, 1)}
              aria-label="Naikkan suhu"
              className="min-h-[40px] min-w-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        )}

        {action.type === 'lamp' && (
          <div className="pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => actions.toggleLamp(action.index)}
              className="w-full min-h-[40px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              {state.lamps[action.index]
                ? `Matikan Lampu TL ${action.index + 1}`
                : `Nyalakan Lampu TL ${action.index + 1}`}
            </button>
          </div>
        )}

        {action.type === 'switches' && (
          <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => actions.applyLampScene('ALL_ON')}
              className="min-h-[40px] px-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              Nyalakan Semua
            </button>
            <button
              type="button"
              onClick={() => actions.applyLampScene('ALL_OFF')}
              className="min-h-[40px] px-2 rounded-lg bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Matikan Semua
            </button>
          </div>
        )}

        {action.type === 'projector' && (
          <div className="pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={actions.toggleProjector}
              className="w-full min-h-[40px] px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              {state.projectorPower === 'ON' ? 'Matikan Proyektor' : 'Nyalakan Proyektor'}
            </button>
          </div>
        )}

        {action.type === 'door' && (
          <div className="pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={actions.toggleDoor}
              className="w-full min-h-[40px] px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              {state.doorOpen ? 'Tutup Pintu' : 'Buka Pintu'}
            </button>
          </div>
        )}

        {action.type === 'blinds' && (
          <div className="pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() =>
                actions.setBlinds(state.blindOpenPercent > 50 ? 15 : 85)
              }
              className="w-full min-h-[40px] px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold cursor-pointer"
            >
              {state.blindOpenPercent > 50 ? 'Tutup Tirai (15%)' : 'Buka Tirai (85%)'}
            </button>
          </div>
        )}

        {action.type === 'smoke' && (
          <div className="pt-2 border-t border-white/10">
            {state.smokeSensors.some((s) => s.status === 'ALERT') ? (
              <button
                type="button"
                onClick={actions.clearSmokeAlerts}
                className="w-full min-h-[40px] px-3 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Reset Alarm Asap
              </button>
            ) : (
              <button
                type="button"
                onClick={() => actions.triggerSmokeAlert(action.id)}
                className="w-full min-h-[40px] px-3 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-semibold cursor-pointer"
              >
                Uji Alarm Asap Unit {action.id}
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
