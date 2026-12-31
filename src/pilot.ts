export type WorkspaceProfile = {
  name: string;
  short: string;
  qualification: string;
  pathway: "al-2028";
  zone: "Asia/Colombo";
  planner: boolean;
};
export const profileFor = (username: string): WorkspaceProfile | undefined =>
  username === "nadula"
    ? {
        name: "Nadula",
        short: "Nadu",
        qualification: "A/L 2028",
        pathway: "al-2028",
        zone: "Asia/Colombo",
        planner: true,
      }
    : undefined;
export const palette = {
  Maths: "#F2B05E",
  Chemistry: "#D186C5",
  Physics: "#6898F8",
  Other: "#4CA888",
};
export function recall(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Preferences are optional. */
  }
}
