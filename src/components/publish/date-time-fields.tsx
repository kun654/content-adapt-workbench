"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

function splitDateTimeLocal(value: string | undefined): { date: string; time: string } {
  if (!value) return { date: "", time: "" };
  const [date = "", time = ""] = value.split("T");
  return { date, time: time.slice(0, 5) };
}

export function DateTimeFields({
  name,
  label,
  idPrefix,
  defaultValue,
  defaultDate,
  defaultTime = "09:00",
  invalid,
  hint,
}: {
  name: string;
  label: string;
  idPrefix: string;
  defaultValue?: string;
  defaultDate?: string;
  defaultTime?: string;
  invalid?: boolean;
  hint?: string;
}) {
  const initial = splitDateTimeLocal(defaultValue);
  const [date, setDate] = useState(initial.date || defaultDate || "");
  const [time, setTime] = useState(initial.time || defaultTime);
  const combined = date && time ? `${date}T${time}` : "";

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="text-sm font-medium">{label}</legend>
      <input type="hidden" name={name} value={combined} />
      <div className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor={`${idPrefix}-date`} className="text-xs text-muted-foreground">
            日期
          </label>
          <Input
            id={`${idPrefix}-date`}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            aria-invalid={invalid || undefined}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor={`${idPrefix}-time`} className="text-xs text-muted-foreground">
            时间
          </label>
          <Input
            id={`${idPrefix}-time`}
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-invalid={invalid || undefined}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground" data-testid={`${name}-preview`}>
        {combined ? `已选：${date} ${time}` : "请选择日期和时间"}
        {hint ? ` · ${hint}` : ""}
      </p>
    </fieldset>
  );
}
