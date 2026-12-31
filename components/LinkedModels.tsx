import {
  createContext,
  useContext,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

const ActiveModel = createContext("");
const SetActiveModel = createContext<(id: string) => void>(() => {});

export const useActiveModel = () => useContext(ActiveModel);
export const useHighlight = () => useContext(SetActiveModel);

// Keep a transient hover out of the data, table and dialog render paths.
// Rows subscribe only at their outer <tr>. Their cells remain unchanged.
export function LinkedModels({
  ids,
  selected,
  children,
}: {
  ids: string[];
  selected: string[];
  children: ReactNode;
}) {
  const [hover, highlight] = useState("");
  if (hover && !ids.includes(hover)) highlight("");
  const active = hover || (selected.length === 1 ? selected[0] : "");
  return (
    <SetActiveModel.Provider value={highlight}>
      <ActiveModel.Provider value={active}>{children}</ActiveModel.Provider>
    </SetActiveModel.Provider>
  );
}

export function LinkedRow({
  model,
  ...props
}: ComponentProps<"tr"> & { model: string }) {
  const active = useActiveModel();
  const highlight = useHighlight();
  return (
    <tr
      {...props}
      data-active={active === model}
      // Scrolling under a stationary cursor fires pointerenter. Wait for
      // an actual move before overriding a keyboard focus or selection.
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" && active !== model) highlight(model);
      }}
      onPointerLeave={() => {
        if (active === model) highlight("");
      }}
      onFocus={(event) => {
        if (event.target.matches(":focus-visible")) highlight(model);
      }}
      onBlur={() => highlight("")}
    />
  );
}
