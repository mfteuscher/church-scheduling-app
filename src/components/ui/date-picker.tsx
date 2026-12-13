"use client";

import { useState, type CSSProperties } from "react";
import { format, parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { TIME_ZONE } from "@/lib/time";

export function DatePicker({
  id,
  label,
  value,
  onValueChange,
  min,
  today,
  unavailable,
}: {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  min: string;
  today: string;
  unavailable?: string[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        render={
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full min-w-0 justify-between"
          />
        }
      >
        {value ? format(parseISO(value), "MMM d, yyyy") : "Pick a date"}
        <CalendarIcon data-icon="inline-end" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        size="calendar"
        align="start"
        collisionPadding={12}
        initialFocus='[role="gridcell"][tabindex="0"]'
      >
        <PopoverTitle className="sr-only">{label} calendar</PopoverTitle>
        <Calendar
          mode="single"
          aria-label={`${label} dates`}
          value={value || null}
          defaultMonth={(value || min).slice(0, 7)}
          min={min}
          today={today}
          timeZone={TIME_ZONE}
          unavailable={unavailable}
          style={{ "--cell-size": "2.25rem" } as CSSProperties}
          onValueChange={(next) => {
            if (typeof next !== "string") return;
            onValueChange(next);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
