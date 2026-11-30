import { rgba } from "./palette";
import { FLOOR_TEMP, RAMP_MAX, TEMPERATURE_RAMP } from "./temperatureRamp";

// Same ramp the terrain is drawn with
const GRADIENT = `linear-gradient(90deg, ${TEMPERATURE_RAMP.map(
  ([temp, color, alpha]) => `${rgba(color, alpha)} ${(((temp - FLOOR_TEMP) / (RAMP_MAX - FLOOR_TEMP)) * 100).toFixed(1)}%`,
).join(", ")})`;

const ThermalLegend = () => {
  return (
    <div aria-label="Floor temperature scale" role="group" className="flex items-center gap-2.5 text-[13px] text-gray-300">
      <span className="mr-1">Floor temperature</span>
      <span className="font-mono text-[11px] text-slate-300">{FLOOR_TEMP} °C</span>
      <span aria-hidden="true" className="h-1.5 w-32 rounded-full" style={{ background: GRADIENT }} />
      <span className="font-mono text-[11px] text-slate-300">{RAMP_MAX} °C</span>
    </div>
  );
};

export default ThermalLegend;
