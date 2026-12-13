"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { RadioGroup, Radio } from "@ui-sdk/react/radio";
import {
  Drawer,
  DrawerTrigger,
  DrawerBackdrop,
  DrawerContent,
  DrawerTitle,
  DrawerHandle,
  DrawerClose,
} from "@ui-sdk/react/drawer";
import { PopoverClose } from "@ui-sdk/react/popover";
import { Clock3 } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  PopoverTitle,
} from "./popover";
import { Button } from "./button";

const mobileQuery = "(width < 40rem)";
function subscribe(listener: () => void) {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}
const pad = (n: number) => String(n).padStart(2, "0");
const hours = Array.from({ length: 12 }, (_, i) => pad(i + 1));
const minutes = Array.from({ length: 12 }, (_, i) => pad(i * 5));

function Column({
  name,
  options,
  value,
  onPick,
}: {
  name: string;
  options: string[];
  value: string;
  onPick: (value: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const row = el?.querySelector<HTMLElement>("[data-checked]");
    if (el && row)
      el.scrollTop = row.offsetTop - (el.clientHeight - row.offsetHeight) / 2;
  }, [value]);
  return (
    <RadioGroup
      ref={ref}
      className="relative block h-[min(55dvh,15rem)] flex-1 [scrollbar-width:none] overflow-y-auto overscroll-contain px-1.5 sm:h-[min(50dvh,12.5rem)]"
      aria-label={name}
      value={value}
      onValueChange={(v) => {
        if (v !== null) onPick(v);
      }}
    >
      {options.map((x) => (
        <Radio
          key={x}
          value={x}
          className="text-foreground hover:bg-muted focus-visible:ring-ring data-checked:bg-primary data-checked:text-primary-foreground flex h-12 w-full cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-base tabular-nums shadow-none focus-visible:ring-2 focus-visible:ring-inset sm:h-10"
        >
          {x}
        </Radio>
      ))}
    </RadioGroup>
  );
}

export function TimePicker({
  id,
  label,
  value,
  onValueChange,
  invalid,
  field,
}: {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  invalid: boolean;
  field: "start" | "end";
}) {
  const mobile = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(mobileQuery).matches,
    () => false,
  );
  const [hour, minute] = (
    value || (field === "start" ? "09:00" : "10:00")
  ).split(":");
  const h = Number(hour),
    period = h < 12 ? "AM" : "PM",
    shownHour = pad(h % 12 || 12);
  const display = shownHour + ":" + minute + " " + period;
  const Trigger = mobile ? DrawerTrigger : PopoverTrigger;
  const Title = mobile ? DrawerTitle : PopoverTitle;
  const Close = mobile ? DrawerClose : PopoverClose;
  const trigger = (
    <Trigger
      id={id}
      aria-label={label}
      aria-description={value ? display : "Pick a time"}
      aria-invalid={invalid || undefined}
      type="button"
      className="border-input bg-card hover:bg-muted focus-visible:ring-ring aria-invalid:border-destructive aria-expanded:ring-ring flex h-11 w-full min-w-0 items-center justify-between gap-1 rounded-md border px-1 text-sm whitespace-nowrap tabular-nums focus-visible:ring-2 aria-expanded:ring-2 @[18rem]:px-2"
    >
      {value ? display : "Pick time"}
      <Clock3
        className="text-muted-foreground hidden size-4 shrink-0 min-[360px]:block"
        aria-hidden
      />
    </Trigger>
  );
  function pick(nextHour: number, nextMinute = minute) {
    onValueChange(
      pad(nextHour) + ":" + pad(Math.floor(Number(nextMinute) / 5) * 5),
    );
  }
  const panel = (
    <>
      <div className="flex items-center justify-between font-medium">
        <Title>{field === "start" ? "Start" : "End"} time</Title>
        <span className="text-primary tabular-nums">{display}</span>
      </div>
      <div className="flex divide-x border-y py-1.5">
        <Column
          name="Hour"
          options={hours}
          value={shownHour}
          onPick={(x) => pick((Number(x) % 12) + (period === "PM" ? 12 : 0))}
        />
        <Column
          name="Minute"
          options={minutes}
          value={minute}
          onPick={(x) => pick(h, x)}
        />
        <Column
          name="Period"
          options={["AM", "PM"]}
          value={period}
          onPick={(x) => pick((h % 12) + (x === "PM" ? 12 : 0))}
        />
      </div>
      <Close
        render={<Button type="button" size="lg" />}
        onClick={() => {
          if (!value) pick(h);
        }}
      >
        Done
      </Close>
    </>
  );
  return mobile ? (
    <Drawer side="bottom">
      {trigger}
      <DrawerBackdrop className="fixed inset-0 z-50 bg-black/40" />
      <DrawerContent className="bg-popover text-popover-foreground fixed inset-x-0 bottom-0 z-50 flex max-h-dvh flex-col gap-3 overflow-y-auto rounded-t-2xl px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lg">
        <DrawerHandle
          aria-label="Resize"
          className="bg-input mx-auto h-1.5 w-10 rounded-full"
        />
        {panel}
      </DrawerContent>
    </Drawer>
  ) : (
    <Popover>
      {trigger}
      <PopoverContent
        align={field === "start" ? "start" : "end"}
        collisionPadding={12}
        className="z-50"
      >
        {panel}
      </PopoverContent>
    </Popover>
  );
}
