export const POSITIONS = [
  { id: 0, title: "President" },
  { id: 1, title: "1st Counselor" },
  { id: 2, title: "2nd Counselor" },
] as const;
export function positionTitle(id: number) {
  return POSITIONS.find((p) => p.id === id)!.title;
}
